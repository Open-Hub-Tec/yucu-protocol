/**
 * Punto de entrada del puerto de sesión (#157). Hoy es de demostración; cuando el servidor tenga
 * sus llaves (SEP10_SERVER_SECRET, SESSION_JWT_SECRET), se cambia a `HttpSession` aquí y ninguna
 * pantalla tiene que cambiar.
 */
import { chain } from '../chain';
import type { SessionPort } from './ports';
import { SimulatedSession } from './SimulatedSession';

export * from './ports';
export { HttpSession } from './HttpSession';
export { SimulatedSession } from './SimulatedSession';

export const session: SessionPort = new SimulatedSession(chain.wallets);
