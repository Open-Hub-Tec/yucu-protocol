/**
 * Conexión a PostgreSQL (#156, SERVIDOR.md sección 6).
 *
 * La cadena de conexión vive en `.env` (ignorado por git): DATABASE_URL para desarrollo y
 * PRODUCTION_DATABASE_URL para Production. Si falta la variable, el servidor NO se cae: las rutas
 * usan la versión en memoria del almacén y lo avisan al arrancar (SERVIDOR.md sección 5).
 *
 * Nada de esto llega al navegador: el código del teléfono nunca importa src/server/.
 */

import type { Pool as PgPool, PoolClient as PgPoolClient } from 'pg';

export interface DbQueryer {
  query(sql: string, valores?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/** Cliente de una sola conexión, para transacciones del script de migraciones y de semilla. */
export interface DbClient extends DbQueryer {
  release(): void;
}

export interface DbPool extends DbQueryer {
  connect(): Promise<DbClient>;
  end(): Promise<void>;
}

/** Qué almacén usará el servidor para los datos fuera de la cadena. */
export type ModoBaseDatos = 'postgres' | 'memoria';

export interface ConfiguracionBaseDatos {
  url?: string;
  urlProduccion?: string;
}

/** Lee la configuración sin imprimir nunca la cadena de conexión ni sus secretos. */
export function configuracionDesde(env: NodeJS.ProcessEnv): ConfiguracionBaseDatos {
  return {
    url: env.DATABASE_URL,
    urlProduccion: env.PRODUCTION_DATABASE_URL,
  };
}

export function modoBaseDatos(config: ConfiguracionBaseDatos): ModoBaseDatos {
  return config.url || config.urlProduccion ? 'postgres' : 'memoria';
}

/** Dirección G... de Stellar: 56 caracteres, empieza con G y el resto es base32 (A-Z, 2-7). */
export const G_ADDRESS = /^G[A-Z2-7]{55}$/;

/** Validación de formato de una dirección pública. Nunca valida (ni acepta) llaves secretas S.... */
export function esDireccionPublica(valor: unknown): valor is string {
  return typeof valor === 'string' && G_ADDRESS.test(valor);
}

/**
 * Abre un pool solo si hay cadena de conexión. El import es dinámico para que las pruebas (que usan
 * la versión en memoria) no carguen el controlador de PostgreSQL.
 */
export async function abrirPool(config: ConfiguracionBaseDatos): Promise<DbPool | null> {
  const url = config.urlProduccion ?? config.url;
  if (!url) return null;
  const pg = await import('pg');
  const pool: PgPool = new pg.Pool({ connectionString: url });
  const envolver = (objetivo: PgPool | PgPoolClient): DbQueryer => ({
    query: async (sql: string, valores?: unknown[]) => ({
      rows: (await objetivo.query(sql, valores as unknown[] | undefined)).rows as Record<string, unknown>[],
    }),
  });
  return {
    query: envolver(pool).query,
    connect: async () => {
      const client: PgPoolClient = await pool.connect();
      return { ...envolver(client), release: () => client.release() };
    },
    end: () => pool.end(),
  };
}
