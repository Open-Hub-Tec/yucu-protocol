-- Tabla lotes (#156): lo que no cabe en la cadena (descripción y ruta de la foto).
-- Lo que ya está en lot_passport (municipio, categoría, variedad, rango de volumen) se lee de la red
-- por LotRegistryPort; si algún día se copia aquí, la copia se marca y se corrige con lo que diga la red.
-- foto_sha256 guarda el photoHashHex registrado en la cadena: el servidor compara con él al recibir una foto.
CREATE TABLE IF NOT EXISTS lotes (
  codigo text PRIMARY KEY,
  productora text NOT NULL REFERENCES cuentas (direccion),
  grupo_id uuid NOT NULL REFERENCES grupos (id),
  descripcion text NOT NULL DEFAULT '',
  foto_ruta text,
  foto_sha256 text
    CHECK (foto_sha256 IS NULL OR foto_sha256 ~ '^[0-9a-f]{64}$'),
  estado_cadena text NOT NULL DEFAULT 'pendiente'
    CHECK (estado_cadena IN ('pendiente', 'registrado', 'fallido')),
  tx_hash text,
  creado_en timestamptz NOT NULL DEFAULT now()
);
