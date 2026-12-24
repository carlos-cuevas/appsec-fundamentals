# Arquitectura del catálogo OWASP

[Volver a la guía del proyecto](../README.md) · [Instalación y operación](operacion.md)

La aplicación combina ocho páginas generadas en la compilación con un catálogo editable. PostgreSQL conserva el estado actual de las fichas. La investigación en JSON sirve para preparar altas y revisiones.

## 1. Componentes y consultas

```mermaid
flowchart TB
    subgraph Build["Compilación"]
        Plantillas["HTML, CSS y TypeScript"] --> Compilar["Handlebars y esbuild"]
        Datos["Listas OWASP y factores"] --> Compilar
        Compilar --> Dist["Archivos de dist"]
    end
    subgraph Cliente["Navegador"]
        Paginas["Portada, Top 10, metodología y calculadora"]
        Catalogo["Listado, detalle y formulario"]
        Paginas -->|Enlace por categoría| Catalogo
    end
    Dist --> Paginas
    Dist --> Catalogo
    Catalogo -->|HTTP y JSON| API["Fastify y validación con Zod"]
    API -->|Consultas y transacciones| DB[("PostgreSQL 17")]
    API -->|Descarga completa| Archivo["Catálogo JSON"]
```

- [La compilación](../scripts/compilar.ts) genera las páginas y empaqueta el TypeScript del navegador. La calculadora procesa la evaluación localmente. Las páginas de referencia se pueden consultar desde el disco.
- Los cuatro Top 10 enlazan al listado mediante lista, año y código. El navegador resuelve el identificador de categoría con la API. El listado filtra los resúmenes en memoria y solicita el detalle al abrir una ficha.
- [Fastify](../api/aplicacion.ts) sirve los archivos compilados y la API bajo el mismo origen. El formulario y el servidor comparten el [contrato de validación](../api/contrato.ts). Cada alta o edición guarda la ficha, sus ejemplos y las referencias en una transacción.
- La [exportación](../api/exportar.ts) utiliza una transacción de solo lectura con aislamiento repetible para obtener una vista coherente de todas las categorías y fichas.

## 2. Despliegue local y persistencia

```mermaid
flowchart TB
    Navegador["Navegador local"] -->|"127.0.0.1 · 3101"| App
    Navegador -->|"127.0.0.1 · 3100"| Dev["API de desarrollo opcional"]
    subgraph Compose["Docker Compose"]
        App["app · Node.js 24 y Fastify"]
        Init["inicializar · carga inicial"]
        PG[("postgres · puerto interno 5432")]
        Volumen[("Volumen datos")]
        Init -->|Prepara e importa| PG
        Init -.->|Salida correcta| App
        App -->|SQL| PG
        PG --> Volumen
    end
    Dev -->|"127.0.0.1 · 55432"| PG
    PG -->|pg_dump| Copia["Respaldo privado"]
    Copia -->|pg_restore| Otra[("Otra base en el mismo servidor")]
```

Los puertos indicados son los predeterminados. [Compose](../compose.yaml) espera a que PostgreSQL esté disponible. El inicializador prepara el esquema y las categorías, carga los dos pilotos si la tabla está vacía e importa las fichas nuevas del consolidado. El contenedor puede terminar en `Exited (0)` mientras la aplicación sigue disponible.

El [Dockerfile](../Dockerfile) separa la compilación, las dependencias de producción y las dos imágenes ejecutables. El servidor recibe los archivos compilados y los módulos de la API. La investigación se copia en el inicializador. Ambos servicios Node se ejecutan sin privilegios y con el sistema de archivos de solo lectura.

**Límite de exposición.** La aplicación permite consultar y editar sin autenticación ni autorización. Los puertos publicados se limitan al equipo local. Quien pueda acceder a la API puede modificar el catálogo. El volumen persiste al recrear los contenedores y necesita copias de seguridad independientes.

## 3. Modelo relacional

```mermaid
erDiagram
    lista_owasp ||--o{ edicion : publica
    edicion ||--o{ categoria : agrupa
    categoria ||--o{ hallazgo : clasifica
    categoria ||--o{ hallazgo_importado : identifica_origen
    hallazgo ||--o| hallazgo_importado : conserva_origen
    hallazgo ||--o{ ejemplo : incluye
    hallazgo ||--o{ referencia : cita
    ejemplo |o--o{ referencia : documenta
    lista_owasp {
        text clave PK
        text nombre
    }
    edicion {
        integer id PK
        text lista FK
        smallint anio
        text fuente
    }
    categoria {
        integer id PK
        integer edicion_id FK
        smallint posicion
        text codigo
        text nombre
        text descripcion
    }
    hallazgo {
        integer id PK
        integer categoria_id FK
        text nombre
        text descripcion
        text impacto_tecnico
        text[] recomendaciones
        integer version
    }
    hallazgo_importado {
        integer categoria_original PK,FK
        text nombre_original PK
        integer hallazgo_id FK,UK
        jsonb contenido_importado
    }
    ejemplo {
        integer hallazgo_id PK,FK
        text lenguaje PK
        text tipo
        text contexto
        text contenido
    }
    referencia {
        integer hallazgo_id FK
        text lenguaje FK
        integer posicion
        text url
    }
```

El diagrama refleja las relaciones del [esquema SQL](../api/esquema.sql). La API exige cuatro ejemplos por ficha, uno por lenguaje, y al menos una referencia general y una por ejemplo. La clave compuesta de `ejemplo` impide repetir un lenguaje dentro del mismo hallazgo. Una referencia general tiene `lenguaje` nulo. Las demás se vinculan al ejemplo mediante el par `hallazgo_id` y `lenguaje`. La columna `posicion` conserva el orden de las URL.

Cada hallazgo pertenece a una sola categoría. El índice de nombres normalizados se aplica al catálogo completo. La vista `ficha` reúne el registro, los ejemplos y las referencias. Un cambio de categoría o título desde el formulario conserva la identificación original de la investigación.

## 4. Ediciones y actualizaciones

```mermaid
sequenceDiagram
    participant UI as Formulario
    participant API as API
    participant DB as PostgreSQL
    participant CLI as Actualizador
    UI->>API: Abrir ficha
    API->>DB: Consultar la vista ficha
    DB-->>API: Contenido y versión
    API-->>UI: Ficha editable
    UI->>API: Guardar con la versión recibida
    API->>DB: Actualizar si coinciden ID y versión
    alt Versión vigente y nombre disponible
        DB-->>API: Transacción confirmada
        API-->>UI: Ficha con nueva versión
    else Versión anterior o nombre duplicado
        DB-->>API: Transacción revertida
        API-->>UI: HTTP 409 y borrador conservado
    end
    CLI->>DB: Comparar origen guardado, ficha y revisión
    DB-->>CLI: Cambios posibles y conflictos
    opt Aplicación explícita de la revisión
        CLI->>DB: Repetir comparación bajo bloqueo
        CLI->>DB: Actualizar fichas compatibles y su origen
        DB-->>CLI: Confirmar lote y conservar conflictos
    end
```

[El importador](../api/investigacion.ts) registra las altas por categoría y nombre originales. El actualizador usa `contenido_importado` como última referencia aceptada. La vista previa no escribe. Al aplicar, se repite la comparación para proteger las ediciones posteriores a la vista previa.

| Situación | Resultado al aplicar |
|---|---|
| La ficha y la revisión coinciden | Se conserva la versión y se completa la referencia de origen si hace falta. |
| Solo cambió la investigación | Se actualizan ficha, ejemplos, referencias y origen. Se incrementa la versión. |
| Solo cambió la ficha en la aplicación | Se conserva la edición manual. |
| Ambas cambiaron de forma distinta, o falta el contenido de origen y hay diferencias | Se informa el conflicto sin reemplazar la ficha. |
| La investigación contiene una clave nueva | Se señala para revisar y cargar con el importador. |

Los pilotos y las altas manuales sin vínculo quedan fuera del actualizador. Consulta la [guía de mantenimiento](mantenimiento.md#actualizar-la-investigación) para ejecutar la revisión.
