/**
 * Punto de entrada del puerto del catálogo (#156), igual que src/core/chain/index.ts para Stellar.
 * Hoy la implementación es de demostración; cuando existan la base de datos y la sesión real (#157),
 * se elige aquí y ninguna pantalla tiene que cambiar.
 */
import { SimulatedCatalog } from './SimulatedCatalog';

export * from './ports';
export * from './SimulatedCatalog';

/** Catálogo que usa la UI. Hoy: datos de demostración (ver <DemoBadge />). */
export const catalogo: SimulatedCatalog = new SimulatedCatalog();
