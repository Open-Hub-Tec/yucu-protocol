/**
 * Almacén de retos de inicio de sesión SEP-10 (#157).
 *
 * Cada reto se usa una sola vez. `consume` marca el reto como usado y devuelve
 * su dirección en una sola operación: es el equivalente de
 * `UPDATE retos_sesion … RETURNING direccion` de docs/arquitectura/BASE_DE_DATOS.md.
 * Si no existe, ya se usó o venció, devuelve `null`.
 *
 * La versión en memoria sirve para las pruebas y para trabajar mientras no
 * existe la base de datos (#156). En Vercel cada petición puede caer en otra
 * copia del servidor, así que ahí hace falta la versión PostgreSQL.
 */

export interface ChallengeRecord {
  /** Hash de la transacción del reto, en hexadecimal. */
  id: string;
  /** Dirección pública (G…) de la cuenta que debe firmar el reto. */
  address: string;
  expiresAt: Date;
}

export interface ChallengeStore {
  save(challenge: ChallengeRecord): Promise<void>;
  consume(id: string, now: Date): Promise<{ address: string } | null>;
}

interface StoredChallenge {
  address: string;
  expiresAt: number;
  used: boolean;
}

/**
 * Versión en memoria. Solo para pruebas y desarrollo: no sirve con varias
 * copias del servidor.
 */
export class MemoryChallengeStore implements ChallengeStore {
  private readonly challenges = new Map<string, StoredChallenge>();

  /** Reloj para borrar vencidos al guardar. En pruebas se inyecta uno falso. */
  constructor(private readonly clock: () => Date = () => new Date()) {}

  async save(challenge: ChallengeRecord): Promise<void> {
    this.removeExpired(this.clock().getTime());
    this.challenges.set(challenge.id, {
      address: challenge.address,
      expiresAt: challenge.expiresAt.getTime(),
      used: false,
    });
  }

  async consume(id: string, now: Date): Promise<{ address: string } | null> {
    // Leer y marcar sin `await` en medio: dos llamadas a la vez no pueden ganar las dos.
    const result = this.take(id, now.getTime());
    this.removeExpired(now.getTime());
    return result;
  }

  /** Cuántos retos hay guardados (usados o no). Para pruebas. */
  get size(): number {
    return this.challenges.size;
  }

  private take(id: string, now: number): { address: string } | null {
    const challenge = this.challenges.get(id);
    if (!challenge || challenge.used || challenge.expiresAt <= now) return null;
    challenge.used = true;
    return { address: challenge.address };
  }

  private removeExpired(now: number): void {
    for (const [id, challenge] of this.challenges) {
      if (challenge.expiresAt <= now) this.challenges.delete(id);
    }
  }
}

let memoryStoreWarned = false;

/** Avisa una sola vez, sin datos, que el servidor usa el almacén en memoria. */
export function warnMemoryChallengeStore(): void {
  if (memoryStoreWarned) return;
  memoryStoreWarned = true;
  console.warn(
    "[auth] Los retos de inicio de sesión se guardan en memoria (MemoryChallengeStore). " +
      "Sirve solo para pruebas y desarrollo; en Vercel hace falta la versión PostgreSQL (tabla retos_sesion).",
  );
}
