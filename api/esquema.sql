CREATE TABLE IF NOT EXISTS lista_owasp (
  clave text PRIMARY KEY,
  nombre text NOT NULL
);

CREATE TABLE IF NOT EXISTS edicion (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lista text NOT NULL REFERENCES lista_owasp(clave),
  anio smallint NOT NULL,
  fuente text NOT NULL,
  UNIQUE (lista, anio)
);

CREATE TABLE IF NOT EXISTS categoria (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  edicion_id integer NOT NULL REFERENCES edicion(id),
  posicion smallint NOT NULL CHECK (posicion BETWEEN 1 AND 10),
  codigo text NOT NULL,
  nombre text NOT NULL,
  descripcion text NOT NULL,
  UNIQUE (edicion_id, codigo),
  UNIQUE (edicion_id, posicion)
);

CREATE TABLE IF NOT EXISTS hallazgo (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  categoria_id integer NOT NULL REFERENCES categoria(id),
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  descripcion text NOT NULL CHECK (btrim(descripcion) <> ''),
  impacto_tecnico text NOT NULL CHECK (btrim(impacto_tecnico) <> ''),
  recomendaciones text[] NOT NULL CHECK (cardinality(recomendaciones) > 0),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);

CREATE INDEX IF NOT EXISTS hallazgo_por_categoria ON hallazgo (categoria_id);

-- Un título identifica un hallazgo en todo el catálogo, incluso con altas simultáneas.
-- Se conserva la puntuación para distinguir términos como C y C#.
CREATE UNIQUE INDEX IF NOT EXISTS hallazgo_nombre_unico ON hallazgo (
  btrim(regexp_replace(translate(lower(normalize(nombre, NFC)), 'áéíóúü', 'aeiouu'), '[[:space:]]+', ' ', 'g'))
);

-- La identidad de origen sobrevive a cambios de título y categoría en el editor.
CREATE TABLE IF NOT EXISTS hallazgo_importado (
  categoria_original integer NOT NULL REFERENCES categoria(id),
  nombre_original text NOT NULL,
  hallazgo_id integer NOT NULL UNIQUE REFERENCES hallazgo(id) ON DELETE CASCADE,
  PRIMARY KEY (categoria_original, nombre_original)
);

-- En instalaciones anteriores solo se conoce el origen, no su contenido inicial.
ALTER TABLE hallazgo_importado ADD COLUMN IF NOT EXISTS contenido_importado jsonb;

CREATE TABLE IF NOT EXISTS ejemplo (
  hallazgo_id integer NOT NULL REFERENCES hallazgo(id) ON DELETE CASCADE,
  lenguaje text NOT NULL CHECK (lenguaje IN ('Java', 'C#', 'PHP', 'TypeScript')),
  tipo text NOT NULL CHECK (tipo IN ('codigo', 'pseudocodigo')),
  contexto text NOT NULL DEFAULT '',
  contenido text NOT NULL CHECK (btrim(contenido) <> ''),
  PRIMARY KEY (hallazgo_id, lenguaje)
);

-- Una referencia general tiene lenguaje nulo. Las demás pertenecen a un ejemplo concreto.
CREATE TABLE IF NOT EXISTS referencia (
  hallazgo_id integer NOT NULL REFERENCES hallazgo(id) ON DELETE CASCADE,
  lenguaje text,
  posicion integer NOT NULL CHECK (posicion > 0),
  url text NOT NULL CHECK (url ~* '^https?://[^[:space:]]+$'),
  FOREIGN KEY (hallazgo_id, lenguaje) REFERENCES ejemplo(hallazgo_id, lenguaje) ON DELETE CASCADE,
  UNIQUE NULLS NOT DISTINCT (hallazgo_id, lenguaje, posicion),
  UNIQUE NULLS NOT DISTINCT (hallazgo_id, lenguaje, url)
);

-- Datos para clasificar. Los CWE de las fichas anteriores se toman de sus
-- referencias una única vez, al crear la columna.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = current_schema() AND table_name = 'hallazgo' AND column_name = 'cwe') THEN
    ALTER TABLE hallazgo ADD COLUMN cwe integer[] NOT NULL DEFAULT '{}';
    UPDATE hallazgo h SET cwe = ARRAY(
      SELECT DISTINCT (regexp_match(url, 'cwe\.mitre\.org/data/definitions/([0-9]{1,9})', 'i'))[1]::integer AS numero
      FROM referencia
      WHERE hallazgo_id = h.id AND url ~* 'cwe\.mitre\.org/data/definitions/[0-9]'
      ORDER BY numero
    );
  END IF;
END $$;

ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS etiquetas text[] NOT NULL DEFAULT '{}';
ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS estandares text[] NOT NULL DEFAULT '{}';
ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS severidad text NOT NULL DEFAULT ''
  CHECK (severidad IN ('', 'baja', 'media', 'alta', 'critica'));
ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'publicada'
  CHECK (estado IN ('borrador', 'publicada'));
-- El estado "archivada" se retiró: esas fichas pasan a borrador.
UPDATE hallazgo SET estado = 'borrador' WHERE estado = 'archivada';
ALTER TABLE hallazgo DROP CONSTRAINT IF EXISTS hallazgo_estado_check;
ALTER TABLE hallazgo ADD CONSTRAINT hallazgo_estado_check CHECK (estado IN ('borrador', 'publicada'));

ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS deteccion text NOT NULL DEFAULT '';
ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS ejemplo_vulnerable text NOT NULL DEFAULT '';
ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS verificacion text NOT NULL DEFAULT '';
ALTER TABLE hallazgo ADD COLUMN IF NOT EXISTS categorias_secundarias integer[] NOT NULL DEFAULT '{}';

-- Una sola consulta devuelve la ficha y sus referencias en el orden de captura.
CREATE OR REPLACE VIEW ficha AS
SELECT h.id, h.categoria_id AS "categoriaId", h.nombre, h.descripcion,
       h.impacto_tecnico AS "impactoTecnico", h.recomendaciones, h.version,
       ARRAY(
         SELECT url FROM referencia
         WHERE hallazgo_id = h.id AND lenguaje IS NULL ORDER BY posicion
       ) AS referencias,
       (
         SELECT jsonb_object_agg(e.lenguaje, jsonb_build_object(
           'tipo', e.tipo, 'contexto', e.contexto, 'contenido', e.contenido,
           'referencias', ARRAY(
             SELECT url FROM referencia
             WHERE hallazgo_id = h.id AND lenguaje = e.lenguaje ORDER BY posicion
           )
         ))
         FROM ejemplo e WHERE e.hallazgo_id = h.id
       ) AS ejemplos,
       -- PostgreSQL solo permite agregar columnas al final de una vista existente.
       h.cwe, h.etiquetas, h.estandares, h.severidad, h.estado,
       h.deteccion, h.ejemplo_vulnerable AS "ejemploVulnerable", h.verificacion,
       h.categorias_secundarias AS "categoriasSecundarias"
FROM hallazgo h;
