/**
 * Línea de comandos de la semilla: `npm run db:seed -- [--archivo semilla.json] [--production]`.
 *
 * Instrucciones completas para el mantenedor en docs/arquitectura/SERVIDOR.md (sección 10).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirPool, configuracionDesde } from './connection';
import { leerSemilla, escribirSemilla, planSemilla, PostgresSeedStore, SeedError } from './seed';

const ARCHIVO_POR_DEFECTO = path.join(process.cwd(), 'semilla.json');

interface Argumentos {
  archivo: string;
  production: boolean;
}

function leerArgumentos(argv: string[]): Argumentos {
  const argumentos: Argumentos = { archivo: ARCHIVO_POR_DEFECTO, production: false };
  for (let indice = 0; indice < argv.length; indice += 1) {
    const actual = argv[indice];
    if (actual === '--production') argumentos.production = true;
    if (actual === '--archivo' || actual === '--file') {
      const siguiente = argv[indice + 1];
      if (siguiente) argumentos.archivo = path.resolve(siguiente);
    }
  }
  return argumentos;
}

async function main(): Promise<number> {
  const argumentos = leerArgumentos(process.argv.slice(2));
  const config = configuracionDesde(process.env);
  const plan = planSemilla({
    archivo: argumentos.archivo,
    production: argumentos.production,
    url: config.url,
    urlProduccion: config.urlProduccion,
  });
  if (!plan.permitido) {
    console.error(`No se sembró nada. ${plan.motivo}`);
    return 1;
  }

  if (!fs.existsSync(argumentos.archivo)) {
    console.error(
      `No encontré el archivo ${argumentos.archivo}. Copia src/server/db/seed.ejemplo.json, cámbiale el nombre a semilla.json (git lo ignora) y lénalo con los grupos y promotoras reales.`
    );
    return 1;
  }
  let semilla;
  try {
    semilla = leerSemilla(fs.readFileSync(argumentos.archivo, 'utf8'));
  } catch (error) {
    if (error instanceof SeedError) {
      console.error(`No se sembró nada. ${error.message}`);
      return 1;
    }
    throw error;
  }

  const pool = await abrirPool(config);
  if (!pool) {
    console.error('Sin DATABASE_URL: no sé en qué base sembrar. Revísala en el archivo .env.');
    return 1;
  }
  const client = await pool.connect();
  try {
    const resultado = await escribirSemilla(new PostgresSeedStore(client), semilla);
    console.log(
      `Semilla lista (${plan.motivo}): ${resultado.gruposInsertados} grupos nuevos, ${resultado.foliosInsertados} folios nuevos y ${resultado.promotorasInsertadas} promotoras nuevas. Lo que ya existía se quedó como estaba.`
    );
  } finally {
    client.release();
    await pool.end();
  }
  return 0;
}

// Solo corre como script directo (npm run db:seed), no cuando las pruebas lo importan.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().then((codigo) => {
    process.exitCode = codigo;
  });
}
