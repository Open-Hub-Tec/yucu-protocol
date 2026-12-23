-- Tabla cuentas (#156 prepara la tabla; las escribe #94). La semilla de promotoras también la usa.
-- Las personas son direcciones G...: aquí no vive ningún nombre, teléfono ni CURP (BASE_DE_DATOS.md sección 2).
CREATE TABLE IF NOT EXISTS cuentas (
  direccion text PRIMARY KEY
    CHECK (direccion ~ '^G[A-Z2-7]{55}$'),
  rol text NOT NULL
    CHECK (rol IN ('artesana', 'promotora', 'comprador')),
  grupo_id uuid REFERENCES grupos (id),
  alta_por text
    CHECK (alta_por IS NULL OR alta_por ~ '^G[A-Z2-7]{55}$'),
  alta_en timestamptz NOT NULL DEFAULT now(),
  activa boolean NOT NULL DEFAULT true
);

-- Obligatorio tener grupo para artesana y promotora: el grupo respalda su alta.
-- En un bloque DO para que volver a aplicar la migración no falle por una restricción que ya existe.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cuentas_grupo_segun_rol'
  ) THEN
    ALTER TABLE cuentas
      ADD CONSTRAINT cuentas_grupo_segun_rol CHECK (
        (rol IN ('artesana', 'promotora') AND grupo_id IS NOT NULL)
        OR (rol = 'comprador' AND grupo_id IS NULL)
      );
  END IF;
END
$$;
