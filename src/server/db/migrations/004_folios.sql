-- Tabla folios (#156 prepara la tabla; el consecutivo lo toma #92 con una sola sentencia).
-- La semilla crea una fila por grupo con siguiente = 1.
CREATE TABLE IF NOT EXISTS folios (
  grupo_id uuid PRIMARY KEY REFERENCES grupos (id) ON DELETE CASCADE,
  siguiente integer NOT NULL DEFAULT 1
    CHECK (siguiente >= 1)
);
