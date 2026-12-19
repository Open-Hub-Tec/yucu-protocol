/**
 * Pruebas del puerto del catálogo (#156). La UI (BuyerShowcaseScreen/App) solo habla con este puerto.
 *
 * Reglas probadas: crear un producto y leerlo devuelve el mismo producto; los precios viajan en
 * centavos; los datos de demostración salen con source 'simulated', con grupos claramente ficticios
 * (nunca nombres de personas); borrado del perfil; y el rechazo de borradores inválidos.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SimulatedCatalog } from '../core/catalog/SimulatedCatalog';
import { INITIAL_PRODUCTS } from '../data/mockData';

const DIRECCION_DEMO = `G${'A'.repeat(55)}`;

const borrador = {
  productora: DIRECCION_DEMO,
  grupoPrefijo: 'DEMO',
  loteCodigo: 'DEMO-2026-001',
  titulo: 'Tenate de demostración',
  descripcion: 'Tejido de palma inventado para la prueba.',
  precioCentavos: 38000,
  moneda: 'MXN' as const,
  disponibles: 3,
  fotoSha256: 'a'.repeat(64),
};

describe('Puerto del catálogo (#156)', () => {
  test('crear un producto y leerlo desde el puerto devuelve el mismo producto', async () => {
    const catalogo = new SimulatedCatalog();
    const creado = await catalogo.create(borrador);
    const leido = (await catalogo.list()).find((producto) => producto.id === creado.id);
    assert.ok(leido, 'el producto creado debe aparecer en la lista');
    assert.equal(leido.titulo, borrador.titulo);
    assert.equal(leido.descripcion, borrador.descripcion);
    assert.equal(leido.precioCentavos, borrador.precioCentavos);
    assert.equal(leido.moneda, borrador.moneda);
    assert.equal(leido.disponibles, borrador.disponibles);
    assert.equal(leido.loteCodigo, borrador.loteCodigo);
    assert.equal(JSON.stringify(leido), JSON.stringify({ ...creado }));
  });

  test('los datos de demostración salen marcados source: simulated', async () => {
    const catalogo = new SimulatedCatalog();
    assert.equal(catalogo.source, 'simulated');
    assert.ok((await catalogo.list()).length > 0);
  });

  test('la demo usa grupos claramente ficticios, nunca nombres de personas', () => {
    for (const producto of INITIAL_PRODUCTS) {
      assert.doesNotMatch(producto.artisanName, /Doña|Don /);
      assert.match(
        producto.artisanName,
        /^(Grupo Demo|Taller Demo|Cooperativa Demo)/,
        `El grupo demo "${producto.artisanName}" debe verse claramente inventado`
      );
    }
  });

  test('borrar el perfil vacía su catálogo', async () => {
    const catalogo = new SimulatedCatalog();
    await catalogo.create(borrador);
    const resultado = await catalogo.deleteProfile(DIRECCION_DEMO);
    assert.equal((await catalogo.list()).length, 0);
    assert.ok(resultado.productosBorrados >= 1);
  });

  test('rechaza precios fuera de centavos y productoras sin dirección G...', async () => {
    const catalogo = new SimulatedCatalog();
    await assert.rejects(
      () => catalogo.create({ ...borrador, precioCentavos: 380.5 }),
      /centavos/
    );
    await assert.rejects(
      () => catalogo.create({ ...borrador, productora: 'NOESDIRECCION' }),
      /dirección pública/
    );
    await assert.rejects(() => catalogo.create({ ...borrador, titulo: '  ' }), /nombre/);
  });
});
