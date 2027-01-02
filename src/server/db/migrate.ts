/**
 * Herramienta de migraciones (#156, BASE_DE_DATOS.md sección 6).
 *
 * Archivos SQL numerados en src/server/db/migrations/. Nunca se edita una migración ya fusionada:
 * se agrega otra con el siguiente número. Cada migración aplicada queda registrada en la tabla
 * `migraciones`, así correr el comando de nuevo no repite nada.
 *
 * Uso del mantenedor: `npm run db:migrate` (lee DATABASE_URL del `.env`).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirPool, configuracionDesde, type DbQueryer } from './connection';

const directorioLocal = path.dirname(fileURLToPath(import.meta.url));
const DIRECTORIO_MIGRACIONES = path.join(directorioLocal, 'migrations');

export interface MigracionArchivo {
  archivo: string;
  sql: string;
}

/** Lista todos los archivos .sql numerados, en orden, junto con su contenido. */
export function migracionesDisponibles(directorio: string = DIRECTORIO_MIGRACIONES): MigracionArchivo[] {
  return fs
    .readdirSync(directorio)
    .filter((nombre) => /^\d{3}_[a-z_]+\.sql$/.test(nombre))
    .sort()
    .map((nombre) => ({ archivo: nombre, sql: fs.readFileSync(path.join(directorio, nombre), 'utf8') }));
}

/** Las migraciones que todavía no están en la tabla `migraciones`. */
export function filtrarPendientes(disponibles: MigracionArchivo[], yaAplicadas: Set<string>): MigracionArchivo[] {
  return disponibles.filter((m) => !yaAplicadas.has(m.archivo));
}

/**
 * Aplica las migraciones que falten, en orden y con una transacción por archivo. Lleva el registro
 * en `migraciones`, así el comando se puede correr otra vez sin repetir nada.
 */
export async function aplicarMigraciones(
  ejecutar: DbQueryer,
  disponibles: MigracionArchivo[]
): Promise<string[]> {
  await ejecutar.query(`CREATE TABLE IF NOT EXISTS migraciones (
  archivo text PRIMARY KEY,
  aplicada_en timestamptz NOT NULL DEFAULT now()
)`);
  const yaAplicadas = new Set(
    (await ejecutar.query('SELECT archivo FROM migraciones')).rows.map((fila) => String(fila.archivo))
  );
  const aplicadas: string[] = [];
  for (const { archivo, sql } of filtrarPendientes(disponibles, yaAplicadas)) {
    await ejecutar.query('BEGIN');
    try {
      await ejecutar.query(sql);
      await ejecutar.query('INSERT INTO migraciones (archivo) VALUES ($1) ON CONFLICT (archivo) DO NOTHING', [archivo]);
      await ejecutar.query('COMMIT');
      aplicadas.push(archivo);
    } catch (error) {
      await ejecutar.query('ROLLBACK');
      throw error;
    }
  }
  return aplicadas;
}

/** Entrada de línea de comandos: `npm run db:migrate`. */
async function main() {
  const config = configuracionDesde(process.env);
  const pool = await abrirPool(config);
  if (!pool) {
    console.log('Sin DATABASE_URL: nada que migrar. El servidor usa la versión en memoria.');
    return;
  }
  const client = await pool.connect();
  try {
    const aplicadas = await aplicarMigraciones(client, migracionesDisponibles());
    console.log(
      `Migraciones aplicadas: ${aplicadas.length === 0 ? 'ninguna nueva' : aplicadas.join(', ')}.`
    );
  } finally {
    client.release();
    await pool.end();
  }
}

// Solo corre como script directo (npm run db:migrate), no cuando las pruebas lo importan.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
