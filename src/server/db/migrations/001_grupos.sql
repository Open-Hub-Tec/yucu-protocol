-- Tabla grupos (#156, BASE_DE_DATOS.md sección 3.1).
-- La da de alta el mantenedor con el script de semilla; una pantalla de administración queda para después.
-- `nombre` es el nombre del grupo u organización, NUNCA de una persona: es la única tabla que puede
-- tener una columna llamada "nombre".
CREATE TABLE IF NOT EXISTS grupos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio_prefijo text NOT NULL UNIQUE,
  nombre text NOT NULL,
  municipio_codigo text NOT NULL,
  cuenta_comunitaria text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT grupos_cuenta_comunitaria_formato
    CHECK (cuenta_comunitaria IS NULL OR cuenta_comunitaria ~ '^G[A-Z2-7]{55}$')
);
