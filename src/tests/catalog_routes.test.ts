/**
 * Pruebas de las rutas del catálogo y del perfil (#156; SERVIDOR.md secciones 2, 4 y 7).
 *
 * Se monta solo el router de src/server/routes/catalog.ts con el almacén en memoria y un directorio
 * de fotos temporal: no se llama a ninguna base ni a ningún servicio externo.
 *
 * Reglas probadas: la lectura es pública; escribir sin sesión se rechaza con 401; crear y leer
 * devuelve el mismo producto; una foto cuyo hash no coincide con foto_sha256 se rechaza, y también
 * una foto que todavía trae GPS; borrar el perfil borra productos y fotos.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { catalogRoutes } from '../server/routes/catalog';
import { MemoryCatalogStore } from '../server/store/catalogStore';
import { sha256Hex } from '../server/store/photos';

let server: http.Server;
let base = '';
let directorioFotos = '';

const SESION_DEMO = `demo-G${'A'.repeat(55)}`;

/** Bytes de foto sin EXIF: un JPEG mínimo de mentira, suficiente para hash y tamaño. */
const fotoValida = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  Buffer.alloc(64, 7),
]);

/** Arma un bloque EXIF TIFF con una sola entrada; con etiqueta GPS (0x8825) o sin ella. */
function exifConEtiqueta(etiqueta: number): Buffer {
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(0x2a, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8); // una entrada
  tiff.writeUInt16LE(etiqueta, 10);
  tiff.writeUInt16LE(4, 12); // tipo long
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt32LE(etiqueta === 0x8825 ? 100 : 0, 18);
  tiff.writeUInt32LE(0, 22); // sin siguiente IFD
  return Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.alloc(16, 9)]);
}

before(async () => {
  directorioFotos = fs.mkdtempSync(path.join(os.tmpdir(), 'yucu-fotos-'));
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/catalog', catalogRoutes(new MemoryCatalogStore(directorioFotos)));
  server = http.createServer(app).listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as { port: number };
  base = `http://127.0.0.1:${port}/api/catalog`;
});

after(() => {
  server.close();
  fs.rmSync(directorioFotos, { recursive: true, force: true });
});

const get = (ruta: string) => fetch(`${base}${ruta}`);

const postJson = (ruta: string, cuerpo: unknown, conSesion: boolean) =>
  fetch(`${base}${ruta}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(conSesion ? { 'x-sesion-demo': SESION_DEMO } : {}),
    },
    body: JSON.stringify(cuerpo),
  });

const postFoto = (ruta: string, bytes: Buffer, conSesion = true) =>
  fetch(`${base}${ruta}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      ...(conSesion ? { 'x-sesion-demo': SESION_DEMO } : {}),
    },
    body: new Uint8Array(bytes),
  });

const borrarPerfil = () =>
  fetch(`${base}/perfil`, { method: 'DELETE', headers: { 'x-sesion-demo': SESION_DEMO } });

describe('GET /api/catalog (#156)', () => {
  test('es público y marca la versión en memoria como simulada', async () => {
    const res = await get('/');
    assert.equal(res.status, 200);
    const cuerpo = await res.json();
    assert.equal(cuerpo.source, 'simulated');
    assert.equal(cuerpo.almacen, 'memoria');
    assert.ok(Array.isArray(cuerpo.productos));
  });
});

describe('POST /api/catalog/productos (#156)', () => {
  test('sin sesión se rechaza con 401', async () => {
    const res = await postJson('/productos', { loteCodigo: 'DEMO-1' }, false);
    assert.equal(res.status, 401);
    const cuerpo = await res.json();
    assert.equal(cuerpo.code, 'SIN_SESION');
    assert.equal(typeof cuerpo.error, 'string');
    // Nada se creó: el catálogo sigue vacío.
    const lista = await (await get('/')).json();
    assert.equal(lista.productos.length, 0);
  });

  test('con sesión crea el producto y leerlo devuelve lo mismo', async () => {
    const res = await postJson(
      '/productos',
      {
        grupoPrefijo: 'DEMO',
        loteCodigo: 'DEMO-2026-001',
        descripcion: 'Tejido de palma inventado para la prueba.',
        precioCentavos: 38000,
        moneda: 'MXN',
        disponibles: 3,
        fotoSha256: sha256Hex(fotoValida),
      },
      true
    );
    assert.equal(res.status, 201);
    const creado = (await res.json()).producto;
    assert.equal(creado.precioCentavos, 38000);
    assert.equal(creado.grupoNombre, 'Grupo de Prueba 1');
    const lista = await (await get('/')).json();
    const leido = lista.productos.find((producto: { id: string }) => producto.id === creado.id);
    assert.ok(leido, 'el producto creado debe leerse del catálogo');
    assert.equal(leido.loteCodigo, 'DEMO-2026-001');
    assert.equal(leido.descripcion, 'Tejido de palma inventado para la prueba.');
    assert.equal(leido.precioCentavos, 38000);
    assert.equal(leido.disponibles, 3);
    assert.equal(leido.fotoRuta, null);
  });

  test('un precio que no está en centavos se rechaza con 400', async () => {
    const res = await postJson(
      '/productos',
      { loteCodigo: 'DEMO-2026-002', descripcion: 'Otra pieza inventada.', precioCentavos: 0, disponibles: 1 },
      true
    );
    assert.equal(res.status, 400);
    const cuerpo = await res.json();
    assert.equal(cuerpo.code, 'PRECIO_INVALIDO');
  });
});

describe('POST /api/catalog/lotes/:codigo/foto (#156)', () => {
  test('rechaza la foto cuyo hash no coincide con foto_sha256', async () => {
    const otraFoto = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.alloc(32, 3)]);
    const res = await postFoto('/lotes/DEMO-2026-001/foto', otraFoto);
    assert.equal(res.status, 400);
    const cuerpo = await res.json();
    assert.equal(cuerpo.code, 'FOTO_NO_COINCIDE');
  });

  test('rechaza una foto que todavía trae datos de GPS', async () => {
    const conGps = exifConEtiqueta(0x8825);
    const res = await postFoto('/lotes/DEMO-2026-001/foto', conGps);
    assert.equal(res.status, 400);
    const cuerpo = await res.json();
    assert.equal(cuerpo.code, 'FOTO_CON_GPS');
  });

  test('sin sesión también se rechaza con 401', async () => {
    const res = await postFoto('/lotes/DEMO-2026-001/foto', fotoValida, false);
    assert.equal(res.status, 401);
  });

  test('la foto que coincide se guarda en el almacén de archivos', async () => {
    const res = await postFoto('/lotes/DEMO-2026-001/foto', fotoValida);
    assert.equal(res.status, 200);
    const cuerpo = await res.json();
    assert.equal(cuerpo.sesion, 'simulada');
    assert.ok(fs.existsSync(path.join(directorioFotos, cuerpo.ruta)));
  });

  test('el hash esperado es el registrado y el GPS se detecta solo cuando existe', async () => {
    const conGps = exifConEtiqueta(0x8825);
    const sinGps = exifConEtiqueta(0x010f);
    const { tieneGpsExif } = await import('../server/store/photos');
    assert.equal(tieneGpsExif(conGps), true);
    assert.equal(tieneGpsExif(sinGps), false);
    assert.equal(tieneGpsExif(fotoValida), false);
    assert.equal(sha256Hex(fotoValida), sha256Hex(Buffer.from(fotoValida)));
  });
});

describe('DELETE /api/catalog/perfil (#156)', () => {
  test('borra el perfil con sus productos y sus fotos', async () => {
    const res = await borrarPerfil();
    assert.equal(res.status, 200);
    const cuerpo = await res.json();
    assert.ok(cuerpo.productosBorrados >= 1);
    assert.ok(cuerpo.fotosBorradas >= 1);
    assert.match(cuerpo.aviso, /cadena no se puede borrar/i);
    const lista = await (await get('/')).json();
    assert.equal(lista.productos.length, 0);
    // El archivo de la foto ya no está en el almacén.
    const restantes = fs.readdirSync(path.join(directorioFotos, 'lotes'));
    assert.equal(restantes.length, 0);
  });

  test('sin sesión se rechaza con 401', async () => {
    const res = await fetch(`${base}/perfil`, { method: 'DELETE' });
    assert.equal(res.status, 401);
  });
});
