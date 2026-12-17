/**
 * Semilla de grupos y promotoras (#156; BASE_DE_DATOS.md sección 3.1).
 *
 * Durante el piloto, el mantenedor da de alta grupos y promotoras con un archivo JSON. El archivo
 * real vive FUERA del repositorio (git lo ignora); en el repo solo está el ejemplo con datos
 * inventados (`seed.ejemplo.json`).
 *
 * Reglas que este archivo hace cumplir:
 *  - Solo direcciones públicas G.... Nunca genera, pide ni guarda llaves.
 *  - Si el archivo trae algo que parece una llave secreta (S + 55 caracteres base32), se detiene
 *    SIN escribir nada.
 *  - Se puede correr varias veces sin duplicar filas (ON CONFLICT DO NOTHING).
 *  - Contra Production exige --production; si no, se rehúsa.
 */
import { randomUUID } from 'node:crypto';
import { esDireccionPublica, type DbClient } from './connection';

export interface GrupoSemilla {
  prefijo: string;
  nombre: string;
  municipio: string;
  cuenta_comunitaria?: string;
}

export interface PromotoraSemilla {
  direccion: string;
  grupo: string;
}

export interface Semilla {
  grupos: GrupoSemilla[];
  promotoras: PromotoraSemilla[];
}

export class SeedError extends Error {
  readonly code: string;
  constructor(mensaje: string, code: string) {
    super(mensaje);
    this.code = code;
  }
}

/** Una llave secreta de Stellar empieza con S y sigue con 55 caracteres base32. */
const PARECE_LLAVE_SECRETA = /\bS[A-Z2-7]{55}\b/;

const PREFIJO_FOLIO = /^[A-Z][A-Z0-9]{1,9}$/;
const CODIGO_MUNICIPIO = /^\d{3,5}$/;

/** Lee y valida el archivo de semilla. Lanza SeedError antes de escribir nada en la base. */
export function leerSemilla(texto: string): Semilla {
  if (PARECE_LLAVE_SECRETA.test(texto)) {
    throw new SeedError(
      'El archivo parece contener una llave secreta (algo que empieza con S). Quita esa línea: aquí solo van direcciones públicas que empiezan con G.',
      'SECRETO_EN_ARCHIVO'
    );
  }
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw new SeedError('El archivo de semilla no es un JSON válido.', 'JSON_INVALIDO');
  }
  if (typeof datos !== 'object' || datos === null) {
    throw new SeedError('El archivo de semilla debe ser un objeto con "grupos" y "promotoras".', 'FORMA_INVALIDA');
  }
  const raiz = datos as Record<string, unknown>;
  if (!Array.isArray(raiz.grupos) || !Array.isArray(raiz.promotoras)) {
    throw new SeedError('El archivo de semilla debe tener las listas "grupos" y "promotoras".', 'FORMA_INVALIDA');
  }
  const grupos = raiz.grupos.map((crudo, indice) => {
    if (typeof crudo !== 'object' || crudo === null) {
      throw new SeedError(`El grupo ${indice} no es un objeto.`, 'GRUPO_INVALIDO');
    }
    const grupo = crudo as Record<string, unknown>;
    const prefijo = typeof grupo.prefijo === 'string' ? grupo.prefijo.trim().toUpperCase() : '';
    if (!PREFIJO_FOLIO.test(prefijo)) {
      throw new SeedError(
        `El prefijo de folio del grupo ${indice} no es válido: usa de 2 a 10 letras y números, empezando con letra.`,
        'PREFIJO_INVALIDO'
      );
    }
    if (typeof grupo.nombre !== 'string' || grupo.nombre.trim().length < 2) {
      throw new SeedError(`El grupo ${prefijo} necesita el nombre del grupo u organización.`, 'GRUPO_INVALIDO');
    }
    if (typeof grupo.municipio !== 'string' || !CODIGO_MUNICIPIO.test(grupo.municipio.trim())) {
      throw new SeedError(`El grupo ${prefijo} necesita el código de municipio del INEGI (3 a 5 dígitos).`, 'MUNICIPIO_INVALIDO');
    }
    if (grupo.cuenta_comunitaria !== undefined && !esDireccionPublica(grupo.cuenta_comunitaria)) {
      throw new SeedError(
        `La cuenta comunitaria del grupo ${prefijo} no es una dirección pública válida: debe empezar con G y medir 56 caracteres.`,
        'DIRECCION_INVALIDA'
      );
    }
    return {
      prefijo,
      nombre: (grupo.nombre as string).trim(),
      municipio: (grupo.municipio as string).trim(),
      cuenta_comunitaria: grupo.cuenta_comunitaria as string | undefined,
    } satisfies GrupoSemilla;
  });
  const prefijos = new Set(grupos.map((grupo) => grupo.prefijo));
  const promotoras = raiz.promotoras.map((crudo, indice) => {
    if (typeof crudo !== 'object' || crudo === null) {
      throw new SeedError(`La promotora ${indice} no es un objeto.`, 'PROMOTORA_INVALIDA');
    }
    const promotora = crudo as Record<string, unknown>;
    if (!esDireccionPublica(promotora.direccion)) {
      throw new SeedError(
        `La promotora ${indice} no tiene una dirección pública válida: debe empezar con G y medir 56 caracteres.`,
        'DIRECCION_INVALIDA'
      );
    }
    const grupo = typeof promotora.grupo === 'string' ? promotora.grupo.trim().toUpperCase() : '';
    if (!prefijos.has(grupo)) {
      throw new SeedError(`La promotora ${indice} menciona el grupo "${grupo}", que no está en la lista de grupos.`, 'GRUPO_INEXISTENTE');
    }
    return { direccion: promotora.direccion.trim(), grupo } satisfies PromotoraSemilla;
  });
  return { grupos, promotoras };
}

/** Almacén donde la semilla escribe. La versión PostgreSQL usa ON CONFLICT DO NOTHING. */
export interface SeedStore {
  insertarGrupo(grupo: GrupoSemilla & { id: string }): Promise<boolean>;
  insertarFolio(grupo: GrupoSemilla & { id: string }): Promise<boolean>;
  insertarPromotora(promotora: PromotoraSemilla, grupo: GrupoSemilla & { id: string }): Promise<boolean>;
}

export interface ResultadoSemilla {
  gruposInsertados: number;
  foliosInsertados: number;
  promotorasInsertadas: number;
}

/** Escribe la semilla en el almacén. Correrlo otra vez no duplica filas. */
export async function escribirSemilla(store: SeedStore, semilla: Semilla): Promise<ResultadoSemilla> {
  const resultado: ResultadoSemilla = { gruposInsertados: 0, foliosInsertados: 0, promotorasInsertadas: 0 };
  const grupos = semilla.grupos.map((grupo) => ({ ...grupo, id: randomUUID() }));
  for (const grupo of grupos) {
    if (await store.insertarGrupo(grupo)) resultado.gruposInsertados += 1;
    if (await store.insertarFolio(grupo)) resultado.foliosInsertados += 1;
  }
  for (const promotora of semilla.promotoras) {
    const grupo = grupos.find((candidato) => candidato.prefijo === promotora.grupo);
    if (!grupo) continue;
    if (await store.insertarPromotora(promotora, grupo)) resultado.promotorasInsertadas += 1;
  }
  return resultado;
}

/** Versión en memoria de la semilla: la usan las pruebas para revisar qué quedaría en la base. */
export class MemorySeedStore implements SeedStore {
  readonly grupos: (GrupoSemilla & { id: string })[] = [];
  readonly folios: { grupoId: string; siguiente: number }[] = [];
  readonly cuentas: { direccion: string; rol: string; grupoId: string; activa: boolean }[] = [];

  private yaExiste<T>(lista: T[], igual: (fila: T) => boolean): boolean {
    return lista.some(igual);
  }

  async insertarGrupo(grupo: GrupoSemilla & { id: string }): Promise<boolean> {
    if (this.yaExiste(this.grupos, (fila) => fila.prefijo === grupo.prefijo)) return false;
    this.grupos.push({ ...grupo });
    return true;
  }

  async insertarFolio(grupo: GrupoSemilla & { id: string }): Promise<boolean> {
    // El folio pertenece al grupo que YA existe (mismo prefijo), no al objeto nuevo de esta pasada.
    const grupoExistente = this.grupos.find((fila) => fila.prefijo === grupo.prefijo);
    if (!grupoExistente) return false;
    if (this.yaExiste(this.folios, (fila) => fila.grupoId === grupoExistente.id)) return false;
    this.folios.push({ grupoId: grupoExistente.id, siguiente: 1 });
    return true;
  }

  async insertarPromotora(promotora: PromotoraSemilla, grupo: GrupoSemilla & { id: string }): Promise<boolean> {
    if (this.yaExiste(this.cuentas, (fila) => fila.direccion === promotora.direccion)) return false;
    this.cuentas.push({ direccion: promotora.direccion, rol: 'promotora', grupoId: grupo.id, activa: true });
    return true;
  }
}

/** Versión PostgreSQL de la semilla: INSERT ... ON CONFLICT DO NOTHING en cada tabla. */
export class PostgresSeedStore implements SeedStore {
  constructor(private readonly client: DbClient) {}

  async insertarGrupo(grupo: GrupoSemilla & { id: string }): Promise<boolean> {
    const filas = await this.client.query(
      `INSERT INTO grupos (id, folio_prefijo, nombre, municipio_codigo, cuenta_comunitaria)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (folio_prefijo) DO NOTHING
       RETURNING id`,
      [grupo.id, grupo.prefijo, grupo.nombre, grupo.municipio, grupo.cuenta_comunitaria ?? null]
    );
    return filas.rows.length > 0;
  }

  async insertarFolio(grupo: GrupoSemilla & { id: string }): Promise<boolean> {
    const filas = await this.client.query(
      `INSERT INTO folios (grupo_id, siguiente)
       VALUES ($1, 1)
       ON CONFLICT (grupo_id) DO NOTHING
       RETURNING grupo_id`,
      [grupo.id]
    );
    return filas.rows.length > 0;
  }

  async insertarPromotora(promotora: PromotoraSemilla, grupo: GrupoSemilla & { id: string }): Promise<boolean> {
    const filas = await this.client.query(
      `INSERT INTO cuentas (direccion, rol, grupo_id, activa)
       VALUES ($1, 'promotora', (SELECT id FROM grupos WHERE folio_prefijo = $2), true)
       ON CONFLICT (direccion) DO NOTHING
       RETURNING direccion`,
      [promotora.direccion, grupo.prefijo]
    );
    return filas.rows.length > 0;
  }
}

export interface OpcionesSemilla {
  archivo: string;
  production: boolean;
  url?: string;
  urlProduccion?: string;
}

export interface PlanSemilla {
  permitido: boolean;
  motivo: string;
}

/**
 * Decide si la semilla puede correr. Contra Production (PRODUCTION_DATABASE_URL, o una cadena que
 * menciona "production") exige --production; si no, se rehúsa sin escribir nada.
 */
export function planSemilla(opciones: OpcionesSemilla): PlanSemilla {
  const esProduccion =
    Boolean(opciones.urlProduccion) ||
    /production|produccion|(^|[./])prod([./]|$|\b)/i.test(opciones.url ?? '');
  if (!esProduccion) return { permitido: true, motivo: 'desarrollo' };
  if (!opciones.production) {
    return {
      permitido: false,
      motivo:
        'La cadena de conexión parece ser de Production. Para sembrar ahí, agrega --production después de revisar el archivo.',
    };
  }
  return { permitido: true, motivo: 'producción confirmada con --production' };
}
