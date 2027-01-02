-- Tabla perfiles (#156): cómo se muestra la artesana en la tienda.
-- La artesana se muestra con el nombre de su grupo (visibilidad = 'cooperativa'). No existe columna
-- para su nombre hasta que el abogado revise el aviso de privacidad (BASE_DE_DATOS.md sección 7).
CREATE TABLE IF NOT EXISTS perfiles (
  direccion text PRIMARY KEY REFERENCES cuentas (direccion) ON DELETE CASCADE,
  visibilidad text NOT NULL DEFAULT 'cooperativa'
    CHECK (visibilidad = 'cooperativa'),
  visible boolean NOT NULL DEFAULT true,
  consentimiento_en timestamptz,
  revocado_en timestamptz
);
