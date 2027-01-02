/**
 * Pruebas del esquema de la base de datos (#156, BASE_DE_DATOS.md secciones 2, 3.1 y 6).
 *
 * Leen los archivos SQL de src/server/db/migrations/ y revisan con el mismo guardián que usará cada
 * issue futura: ninguna columna para nombres, teléfonos, CURP, RFC, audio ni llaves. La única
 * columna `nombre` permitida es la de grupos (nombre del grupo, nunca de una persona).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  columnasProhibidas,
  tablasYColumnas,
  TABLAS_CON_NOMBRE_PERMITIDO,
} from '../server/db/migrationsGuard';
import { migracionesDisponibles } from '../server/db/migrate';
import { modoBaseDatos } from '../server/db/connection';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const migraciones = migracionesDisponibles(path.join(aqui, '..', 'server', 'db', 'migrations'));

const sqlDe = (archivo: string) => migraciones.find((m) => m.archivo === archivo)?.sql ?? '';

describe('Migraciones de #156', () => {
  test('están numeradas y presentes', () => {
    assert.ok(migraciones.length >= 6);
    assert.deepEqual(
      migraciones.map((m) => m.archivo),
      [
        '001_grupos.sql',
        '002_cuentas.sql',
        '003_perfiles.sql',
        '004_folios.sql',
        '005_lotes.sql',
        '006_productos.sql',
      ]
    );
  });

  test('ninguna migración declara columnas prohibidas', () => {
    for (const { archivo, sql } of migraciones) {
      const hallazgos = columnasProhibidas(sql);
      assert.deepEqual(hallazgos, [], `${archivo} declaró columnas prohibidas: ${JSON.stringify(hallazgos)}`);
    }
  });

  test('la única columna nombre es la de grupos (nombre del grupo)', () => {
    assert.deepEqual([...TABLAS_CON_NOMBRE_PERMITIDO], ['grupos']);
    const grupos = tablasYColumnas(sqlDe('001_grupos.sql'));
    assert.ok(grupos[0].columnas.includes('nombre'));
    // En cualquier otra tabla, el guardián sí la marca.
    const hallazgos = columnasProhibidas(
      'CREATE TABLE si_fuera_personas (\n  nombre text\n);\n'
    );
    assert.ok(hallazgos.some((h) => h.columna === 'nombre' && h.tabla === 'si_fuera_personas'));
  });

  test('las personas son direcciones G..., con CHECK de formato', () => {
    const sql = migraciones.map((m) => m.sql).join('\n');
    assert.match(sql, /\^G\[A-Z2-7\]\{55\}\$/);
  });

  test('los precios van en centavos, sin columna de precio suelto', () => {
    const productos = tablasYColumnas(sqlDe('006_productos.sql'))[0];
    assert.ok(productos.columnas.includes('precio_centavos'));
    for (const { archivo, sql } of migraciones) {
      assert.ok(
        !tablasYColumnas(sql).some((tabla) => tabla.columnas.includes('precio')),
        `${archivo} declaró una columna precio suelta`
      );
    }
  });

  test('lotes guarda descripción, ruta de foto y hash de la foto', () => {
    const lotes = tablasYColumnas(sqlDe('005_lotes.sql'))[0];
    for (const columna of ['codigo', 'productora', 'grupo_id', 'descripcion', 'foto_ruta', 'foto_sha256']) {
      assert.ok(lotes.columnas.includes(columna), `lotes debería tener ${columna}`);
    }
  });

  test('perfiles solo conoce la visibilidad cooperativa (sin columna de nombre)', () => {
    const perfiles = tablasYColumnas(sqlDe('003_perfiles.sql'))[0];
    assert.ok(perfiles.columnas.includes('visibilidad'));
    assert.ok(perfiles.columnas.includes('consentimiento_en'));
    assert.ok(!perfiles.columnas.some((c) => c.startsWith('nombre')));
  });

  test('el guardián rechaza columnas de datos personales (regla negativa)', () => {
    const sql = `CREATE TABLE maloso (
  telefono text,
  curp text,
  rfc text,
  correo text,
  audio text,
  llave_privada text
);
`;
    const hallazgos = columnasProhibidas(sql);
    const columnas = hallazgos.map((h) => h.columna);
    for (const prohibida of ['telefono', 'curp', 'rfc', 'correo', 'audio', 'llave_privada']) {
      assert.ok(columnas.includes(prohibida), `debió marcar ${prohibida}`);
    }
  });

  test('sin cadena de conexión el servidor arranca en memoria (no se cae)', () => {
    assert.equal(modoBaseDatos({}), 'memoria');
    assert.equal(modoBaseDatos({ url: 'postgres://localhost/yucu' }), 'postgres');
  });

  test('el ejemplo de semilla del repo usa datos claramente ficticios', () => {
    const ejemplo = fs.readFileSync(path.join(aqui, '..', 'server', 'db', 'seed.ejemplo.json'), 'utf8');
    assert.match(ejemplo, /DEMO/);
    assert.match(ejemplo, /Grupo de Prueba 1/);
    assert.doesNotMatch(ejemplo, /\bS[A-Z2-7]{55}\b/);
    assert.doesNotMatch(ejemplo, /Doña|Don /);
  });
});
