/**
 * Puerto de sesión (#157, ADR-006 D8): entrar sin contraseña ni teléfono.
 *
 * La persona firma un reto con la llave de su teléfono (`chain.wallets.device`) o de su tarjeta QR
 * (`chain.wallets.card`), con el PIN de siempre. El servidor solo conoce su dirección `G…` y entrega
 * una sesión corta. La UI solo usa este puerto: nunca llama a /api/auth directamente.
 */
import type { ChainSource } from '../chain/ports';

/** Con qué firma la persona el reto. Es el mismo PIN que usa para todo lo demás. */
export type SessionSigner =
  | { kind: 'device'; pin: string }
  | { kind: 'card'; pin: string; cardData: string };

export interface SessionInfo {
  /** Dirección pública (G…) de quien entró. Nunca su nombre. */
  address: string;
  /** Sesión que se manda al servidor en `Authorization: Bearer`. */
  token: string;
  /** Momento (ms) en que vence. */
  expiresAt: number;
  /** 'simulated' = la sesión es de demostración y la UI muestra <DemoBadge />. */
  source: ChainSource;
}

export interface SessionPort {
  /** Pide el reto, lo firma en el dispositivo y lo manda. Falla con un PIN o una tarjeta inválidos. */
  signIn(signer: SessionSigner): Promise<SessionInfo>;
  /** La sesión actual, o `null` si no hay o ya venció. */
  current(): SessionInfo | null;
  /** Encabezados para las rutas que exigen sesión; vacío si no hay sesión. */
  authHeaders(): Record<string, string>;
  signOut(): void;
}
