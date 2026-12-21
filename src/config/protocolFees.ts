/**
 * Porcentajes del protocolo. Fuente única para UI, motores y documentación.
 * Deben coincidir con las constantes de los contratos Soroban:
 *   - contracts/perpetual_royalties/src/lib.rs  (ARTISAN_ROYALTY_BPS = 1000, TEQUIO_COMUNIL_BPS = 200)
 * El Tequio solo existe en reventas (ADR-004 D10): el escrow de compra directa
 * no descuenta nada del pago de la artesana.
 * Si cambias un valor aquí, cámbialo también en los contratos y en el README.
 */
export const PROTOCOL_FEES = {
  /** Regalía a la artesana original en cada reventa que pasa por el contrato. */
  artisanResaleRoyaltyPct: 10,
  /** Fondo comunitario Tequio en cada reventa. */
  resaleTequioPct: 2,
  /** La artesana nunca paga comisión en la compra protegida (ADR-004 D11). */
  producerFeePct: 0,
  /** Comisión de plataforma: todavía no se cobra en el prototipo (ADR-004 D11). */
  platformFeePct: 0,
  /** Comisión de Trustless Work sobre el precio (en top, ADR-004 D11). */
  trustlessWorkFeePct: 0.3,
} as const;

/**
 * Configuración del escrow de Trustless Work V1 multi-release (testnet).
 * Los porcentajes de comisión son sobre el precio de la artesana (en top).
 */
export const ESCROW_CONFIG = {
  /** Período de disputa en días desde que se marca "shipped". */
  disputePeriodDays: 15,
  /** Comisión de Trustless Work sobre el precio. */
  trustlessWorkFeePct: PROTOCOL_FEES.trustlessWorkFeePct,
  /** Comisión de plataforma sobre el precio. */
  platformFeePct: PROTOCOL_FEES.platformFeePct,
} as const;

/**
 * Plantillas de hitos. Los porcentajes deben sumar 100.
 */
export interface MilestoneTemplate {
  read: readonly string;
  label: readonly string;
  /** Porcentajes de los hitos, sumando 100. */
  splits: readonly number[];
}

export const ESCROW_TEMPLATES: readonly MilestoneTemplate[] = [
  {
    read: 'pay-on-receipt',
    label: 'Pago a la recepción (100%)',
    splits: [100],
  },
  {
    read: 'upfront',
    label: 'Anticipo (30/70)',
    splits: [30, 70],
  },
] as const;

export function getEscrowTemplate(read: string): MilestoneTemplate | undefined {
  return ESCROW_TEMPLATES.find((t) => t.read === read);
}
