# Arquitectura del catálogo OWASP

[Volver a la guía del proyecto](../README.md) · [Instalación](instalacion.md) · [Operación](operacion.md)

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
        Local[("localStorage: borrador y lenguaje preferido")]
        Paginas -->|"Búsqueda y enlaces por categoría"| Catalogo
        Catalogo -->|"Evaluar riesgo"| Paginas
        Catalogo <--> Local
    end
    subgraph Servidor["Fastify"]
        Proteccion["Protección: Host, Origin y cabeceras"]
        Estaticos["Archivos compilados"]
        API["API y validación con Zod"]
        Proteccion --> Estaticos
        Proteccion --> API
    end
    Dist --> Estaticos
    Cliente -->|"HTTP y JSON"| Proteccion
    API -->|"Consultas y transacciones"| DB[("PostgreSQL 17")]
```

- [La compilación](../scripts/compilar.ts) genera las páginas y empaqueta el TypeScript del navegador. La calculadora procesa la evaluación localmente. Las páginas de referencia se pueden consultar desde el disco.
- El listado descarga el catálogo completo de `/api/catalogo.json` y en el navegador busca, filtra, ordena y pagina. El detalle y el formulario consultan cada ficha a la API.
- [Fastify](../api/aplicacion.ts) sirve los archivos compilados y la API bajo el mismo origen. El formulario y el servidor comparten el [contrato de validación](../api/contrato.ts). Cada alta o edición guarda la ficha, sus ejemplos y las referencias en una transacción.
- [La protección](../api/proteccion.ts) solo admite peticiones dirigidas a `127.0.0.1` o `localhost`, rechaza escrituras enviadas desde otro origen y añade las cabeceras de seguridad.
- La [exportación](../api/exportar.ts) utiliza una transacción de solo lectura con aislamiento repetible para obtener una vista coherente de todas las categorías y fichas.

## 2. Despliegue local y persistencia

```mermaid
flowchart TB
    Navegador["Navegador local"] -->|"127.0.0.1 · 3101"| App
    Navegador -->|"127.0.0.1 · 3100"| Dev["API de desarrollo opcional"]
    subgraph Compose["Docker Compose"]
        Init["inicializar · esquema, permisos y carga"]
        App["app · Node.js 24 y Fastify"]
        PG[("postgres · puerto interno 5432")]
        Volumen[("Volumen catalogo")]
        Init -->|"Usuario administrador catalogo"| PG
        Init -.->|"Salida correcta"| App
        App -->|"Usuario limitado catalogo_app"| PG
        PG --> Volumen
    end
    Dev -->|"127.0.0.1 · 55432"| PG
    PG -->|pg_dump| Copia["Respaldo privado"]
    Copia -->|pg_restore| Otra[("Otra base en el mismo servidor")]
```

Los puertos indicados son los predeterminados. [Compose](../compose.yaml) espera a que PostgreSQL esté disponible. El inicializador prepara el esquema y las categorías, crea o actualiza el usuario de la aplicación, carga los dos pilotos si la tabla está vacía e importa las fichas nuevas del consolidado. El contenedor puede terminar en `Exited (0)` mientras la aplicación sigue disponible.

El [Dockerfile](../Dockerfile) construye tres imágenes: la base de datos, el inicializador y la aplicación. El inicializador y la aplicación se ejecutan sin privilegios, sin capacidades de Linux, con el sistema de archivos de solo lectura y con límites de memoria y procesos.

**Permisos en la base.** `catalogo_app` puede leer las tablas, crear y editar fichas, y reemplazar sus ejemplos y referencias. No puede cambiar el esquema ni las categorías, ni borrar fichas. Los [permisos](../api/permisos.ts) se aplican en cada arranque.

**Límite de exposición.** La aplicación permite consultar y editar sin autenticación. Los puertos publicados se limitan al equipo local. Quien pueda acceder a la API desde el equipo puede modificar el catálogo. El volumen persiste al recrear los contenedores y necesita copias de seguridad independientes.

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
        text_array recomendaciones
        integer_array cwe
        text_array etiquetas
        text_array estandares
        text severidad
        text estado
        text deteccion
        text ejemplo_vulnerable
        text verificacion
        integer_array categorias_secundarias
        integer version
    }
    hallazgo_importado {
        integer categoria_original PK, FK
        text nombre_original PK
        integer hallazgo_id FK, UK
        jsonb contenido_importado
    }
    ejemplo {
        integer hallazgo_id PK, FK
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

El diagrama refleja las relaciones del [esquema SQL](../api/esquema.sql). `text_array` e `integer_array` representan listas (`text[]` e `integer[]`). La API exige al menos un ejemplo por ficha, de Java, C#, PHP o TypeScript, al menos una referencia general y una por cada ejemplo. La clave compuesta de `ejemplo` impide repetir un lenguaje dentro del mismo hallazgo. Una referencia general tiene `lenguaje` nulo. Las demás se vinculan al ejemplo mediante el par `hallazgo_id` y `lenguaje`. La columna `posicion` conserva el orden de las URL.

Cada hallazgo tiene una categoría principal y puede tener categorías secundarias. Estas se guardan como una lista de identificadores, sin clave foránea; [la API las valida](../api/hallazgos.ts) al guardar. El índice de nombres normalizados se aplica al catálogo completo. La vista `ficha` reúne el registro, los ejemplos y las referencias. Un cambio de categoría o título desde el formulario conserva la identificación original de la investigación.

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
