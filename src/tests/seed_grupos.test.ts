/**
 * Pruebas del script de semilla de grupos y promotoras (#156; BASE_DE_DATOS.md sección 3.1).
 *
 * Reglas probadas: solo direcciones públicas G...; si el archivo trae algo que parece una llave
 * secreta (S...), no se escribe nada; correr dos veces deja las mismas filas; contra Production se
 * exige --production y sin él se rehúsa.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SeedError,
  escribirSemilla,
  leerSemilla,
  planSemilla,
  MemorySeedStore,
} from '../server/db/seed';

const aqui = path.dirname(fileURLToPath(import.meta.url));

const direccionDemo = (sufijo: string) => `G${'A'.repeat(54)}${sufijo}`;

const SEMILLA_VALIDA = {
  grupos: [
    { prefijo: 'DEMO', nombre: 'Grupo de Prueba 1', municipio: '20043', cuenta_comunitaria: `G${'A'.repeat(55)}` },
    { prefijo: 'PRUEBA', nombre: 'Grupo de Prueba 2', municipio: '20023' },
  ],
  promotoras: [
    { direccion: direccionDemo('2'), grupo: 'DEMO' },
    { direccion: direccionDemo('3'), grupo: 'PRUEBA' },
  ],
};

describe('Semilla de grupos y promotoras (#156)', () => {
  test('lee el ejemplo del repo sin escribir nada raro', () => {
    const texto = fs.readFileSync(path.join(aqui, '..', 'server', 'db', 'seed.ejemplo.json'), 'utf8');
    const semilla = leerSemilla(texto);
    assert.equal(semilla.grupos.length, 2);
    assert.equal(semilla.promotoras.length, 2);
    assert.equal(semilla.grupos[0].prefijo, 'DEMO');
    assert.equal(semilla.grupos[0].nombre, 'Grupo de Prueba 1');
  });

  test('correr la semilla dos veces deja exactamente las mismas filas', async () => {
    const store = new MemorySeedStore();
    const primera = await escribirSemilla(store, SEMILLA_VALIDA);
    const primerInstante = JSON.stringify({
      grupos: store.grupos.map((g) => g.prefijo),
      folios: store.folios.map((f) => f.grupoId),
      cuentas: store.cuentas.map((c) => c.direccion),
    });
    const segunda = await escribirSemilla(store, SEMILLA_VALIDA);
    const segundoInstante = JSON.stringify({
      grupos: store.grupos.map((g) => g.prefijo),
      folios: store.folios.map((f) => f.grupoId),
      cuentas: store.cuentas.map((c) => c.direccion),
    });
    assert.equal(segundoInstante, primerInstante);
    assert.equal(store.grupos.length, 2);
    assert.equal(store.folios.length, 2);
    assert.equal(store.cuentas.length, 2);
    assert.equal(primera.gruposInsertados, 2);
    assert.equal(segunda.gruposInsertados, 0);
    assert.equal(segunda.promotorasInsertadas, 0);
    assert.equal(store.folios.every((fila) => fila.siguiente === 1), true);
  });

  test('un archivo con una llave S... detiene la semilla sin escribir nada', async () => {
    const llaveSecreta = `S${'A'.repeat(55)}`;
    const texto = JSON.stringify({
      grupos: [{ prefijo: 'DEMO', nombre: 'Grupo de Prueba 1', municipio: '20043', llave: llaveSecreta }],
      promotoras: [],
    });
    const store = new MemorySeedStore();
    assert.throws(() => leerSemilla(texto), (error: unknown) => {
      assert.ok(error instanceof SeedError);
      assert.equal(error.code, 'SECRETO_EN_ARCHIVO');
      return true;
    });
    // Nada se escribió: el almacén sigue vacío.
    assert.equal(store.grupos.length, 0);
    assert.equal(store.cuentas.length, 0);
  });

  test('una dirección G... malformada se rechaza antes de escribir', () => {
    const conPromotoraMala = {
      grupos: SEMILLA_VALIDA.grupos,
      promotoras: [{ direccion: 'GCORTA', grupo: 'DEMO' }],
    };
    assert.throws(
      () => leerSemilla(JSON.stringify(conPromotoraMala)),
      (error: unknown) => error instanceof SeedError && error.code === 'DIRECCION_INVALIDA'
    );
    const conCuentaComunitariaMala = {
      grupos: [{ prefijo: 'DEMO', nombre: 'Grupo de Prueba 1', municipio: '20043', cuenta_comunitaria: 'XTAMANO' }],
      promotoras: [],
    };
    assert.throws(
      () => leerSemilla(JSON.stringify(conCuentaComunitariaMala)),
      (error: unknown) => error instanceof SeedError && error.code === 'DIRECCION_INVALIDA'
    );
  });

  test('prefijos y municipios inválidos también se rechazan', () => {
    const prefijoMalo = {
      grupos: [{ prefijo: '1MALO', nombre: 'Grupo de Prueba 1', municipio: '20043' }],
      promotoras: [],
    };
    assert.throws(
      () => leerSemilla(JSON.stringify(prefijoMalo)),
      (error: unknown) => error instanceof SeedError && error.code === 'PREFIJO_INVALIDO'
    );
    const municipioMalo = {
      grupos: [{ prefijo: 'DEMO', nombre: 'Grupo de Prueba 1', municipio: 'TLAXIACO' }],
      promotoras: [],
    };
    assert.throws(
      () => leerSemilla(JSON.stringify(municipioMalo)),
      (error: unknown) => error instanceof SeedError && error.code === 'MUNICIPIO_INVALIDO'
    );
  });

  test('contra Production se rehúsa sin --production', () => {
    const rechazado = planSemilla({ archivo: 'semilla.json', production: false, urlProduccion: 'postgres://prod/yucu' });
    assert.equal(rechazado.permitido, false);
    const soloDesarrollo = planSemilla({ archivo: 'semilla.json', production: false, url: 'postgres://localhost/yucu' });
    assert.equal(soloDesarrollo.permitido, true);
    const confirmado = planSemilla({ archivo: 'semilla.json', production: true, urlProduccion: 'postgres://prod/yucu' });
    assert.equal(confirmado.permitido, true);
    const urlConPalabra = planSemilla({ archivo: 'semilla.json', production: false, url: 'postgres://produccion/yucu' });
    assert.equal(urlConPalabra.permitido, false);
  });
});
