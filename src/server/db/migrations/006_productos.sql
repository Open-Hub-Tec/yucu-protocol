-- Tabla productos (#156): lo que se vende en la tienda.
-- El precio va en centavos (integer) para no perder decimales; la comisión NO va aquí: sale de
-- src/config/protocolFees.ts (AGENTS.md, regla 7).
CREATE TABLE IF NOT EXISTS productos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lote_codigo text NOT NULL REFERENCES lotes (codigo) ON DELETE CASCADE,
  precio_centavos integer NOT NULL
    CHECK (precio_centavos >= 0),
  moneda text NOT NULL
    CHECK (moneda IN ('MXN', 'USDC')),
  disponibles integer NOT NULL DEFAULT 0
    CHECK (disponibles >= 0),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
