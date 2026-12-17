// Estado compartido que usa el registro de lotes (#92). Ver docs/arquitectura/SERVIDOR.md, sección 5,
// y docs/arquitectura/BASE_DE_DATOS.md, secciones 3 y 4.
//
// En Vercel cada petición puede caer en una copia distinta del servidor: estos datos NO pueden vivir en
// una variable suelta. Van detrás de estas interfaces, con una versión en memoria (pruebas y desarrollo)
// y, cuando se fusione #156, una versión en PostgreSQL con las tablas `grupos`, `cuentas`, `folios` y
// `contadores`.

/** Rol de una cuenta dada de alta (tabla `cuentas`). */
export type AccountRole = "artesana" | "promotora" | "comprador";

/** Grupo o cooperativa (tabla `grupos`). Nunca lleva el nombre de una persona. */
export interface Group {
  id: string;
  /** Prefijo de los folios del grupo, por ejemplo `MIEL` (columna `folio_prefijo`). */
  folioPrefix: string;
}

/** Cuenta dada de alta por un grupo (tabla `cuentas`). La escribe #94; la lee #92. */
export interface RegisteredAccount {
  /** Dirección pública `G…`. Nunca un nombre. */
  address: string;
  role: AccountRole;
  /** Obligatorio para `artesana` y `promotora`. */
  groupId: string | null;
  /** `false` deja de patrocinar y de cofirmar, sin borrar el historial. */
  active: boolean;
}

/** Cuentas y grupos. #94 escribe las cuentas con `addAccount`; #92 solo las consulta. */
export interface AccountStore {
  getAccount(address: string): Promise<RegisteredAccount | null>;
  getGroup(groupId: string): Promise<Group | null>;
  /** Alta de cuenta (#94). */
  addAccount(account: RegisteredAccount): Promise<void>;
  /** Alta de grupo (script de semilla del mantenedor durante el piloto). */
  addGroup(group: Group): Promise<void>;
}

/** Consecutivo de folios por grupo (tabla `folios`). */
export interface FolioStore {
  /**
   * Toma el siguiente número del grupo en UNA sola operación, para que dos registros al mismo tiempo
   * no reciban el mismo folio. En PostgreSQL:
   * `UPDATE folios SET siguiente = siguiente + 1 WHERE grupo_id = $1 RETURNING siguiente - 1`.
   */
  takeNextFolio(groupId: string): Promise<number>;
}

/** Contadores para los límites por cuenta y por día (tabla `contadores`). */
export interface CounterStore {
  /**
   * Suma 1 al contador y devuelve el valor nuevo, en UNA sola operación. En PostgreSQL:
   * `INSERT … ON CONFLICT (clave) DO UPDATE SET cuenta = contadores.cuenta + 1 RETURNING cuenta`.
   */
  increment(key: string, expiresAt: Date): Promise<number>;
}

export type RegistryStore = AccountStore & FolioStore & CounterStore;

/**
 * Versión en memoria. Solo para pruebas y para trabajar mientras no exista la base de datos (#156):
 * en Vercel cada copia del servidor tendría la suya. Node ejecuta cada método sin interrupciones
 * (no hay `await` entre leer y escribir), así que cada operación es atómica dentro de una copia.
 */
export class MemoryStore implements RegistryStore {
  private readonly accounts = new Map<string, RegisteredAccount>();
  private readonly groups = new Map<string, Group>();
  private readonly folios = new Map<string, number>();
  private readonly counters = new Map<string, { count: number; expiresAt: number }>();

  async getAccount(address: string): Promise<RegisteredAccount | null> {
    const account = this.accounts.get(address);
    return account ? { ...account } : null;
  }

  async getGroup(groupId: string): Promise<Group | null> {
    const group = this.groups.get(groupId);
    return group ? { ...group } : null;
  }

  async addAccount(account: RegisteredAccount): Promise<void> {
    this.accounts.set(account.address, { ...account });
  }

  async addGroup(group: Group): Promise<void> {
    this.groups.set(group.id, { ...group });
  }

  async takeNextFolio(groupId: string): Promise<number> {
    const next = this.folios.get(groupId) ?? 1;
    this.folios.set(groupId, next + 1);
    return next;
  }

  async increment(key: string, expiresAt: Date): Promise<number> {
    const now = Date.now();
    const entry = this.counters.get(key);
    if (!entry || entry.expiresAt <= now) {
      this.counters.set(key, { count: 1, expiresAt: expiresAt.getTime() });
      return 1;
    }
    entry.count += 1;
    return entry.count;
  }
}
