/**
 * Retos SEP-10 de un solo uso (#157). Tabla `retos_sesion` de docs/arquitectura/BASE_DE_DATOS.md (3.2).
 *
 * Los retos no viven en una variable suelta del servidor: en Vercel cada petición puede caer en otra
 * copia y el reto se podría usar dos veces (SERVIDOR.md, sección 5). Por eso van detrás de esta
 * interfaz. La versión PostgreSQL llega con #156 y hace `consume` con una sola sentencia:
 *
 *   UPDATE retos_sesion SET usado_en = now()
 *    WHERE id = $1 AND usado_en IS NULL AND vence_en > now()
 *   RETURNING direccion;
 */
export interface ChallengeStore {
  /** Guarda un reto nuevo para la dirección `G…`. `expiresAt` en milisegundos. */
  put(id: string, address: string, expiresAt: number): Promise<void>;
  /**
   * Marca el reto como usado y devuelve su dirección, en UNA sola operación.
   * Devuelve `null` si no existe, ya se usó o ya venció. Si dos peticiones llegan al mismo tiempo,
   * solo una recibe la dirección.
   */
  consume(id: string): Promise<string | null>;
}

interface StoredChallenge {
  address: string;
  expiresAt: number;
  usedAt: number | null;
}

/**
 * Versión en memoria: SOLO para pruebas y desarrollo. En Node, `consume` no tiene `await` entre leer
 * y escribir, así que dentro de un mismo proceso es atómica. Entre copias del servidor no sirve.
 */
export class MemoryChallengeStore implements ChallengeStore {
  private readonly items = new Map<string, StoredChallenge>();

  constructor(private readonly now: () => number = Date.now) {}

  async put(id: string, address: string, expiresAt: number): Promise<void> {
    this.sweep();
    this.items.set(id, { address, expiresAt, usedAt: null });
  }

  async consume(id: string): Promise<string | null> {
    const item = this.items.get(id);
    const now = this.now();
    if (!item || item.usedAt !== null || item.expiresAt <= now) return null;
    item.usedAt = now;
    return item.address;
  }

  /** Borra los retos vencidos hace más de un día (BASE_DE_DATOS.md, sección 6: limpieza). */
  private sweep(): void {
    const limit = this.now() - 24 * 60 * 60 * 1000;
    for (const [id, item] of this.items) {
      if (item.expiresAt < limit) this.items.delete(id);
    }
  }
}
