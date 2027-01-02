/**
 * Versión de demostración del puerto del catálogo (#156).
 *
 * Arranca con los datos ficticios de src/data/mockData.ts (grupos inventados) y agrega lo que la
 * app cree durante la sesión. Todo sale con source 'simulated': la pantalla debe mostrar
 * <DemoBadge /> mientras no exista la versión con base de datos y sesión real (#157).
 */
import type { CatalogDraft, CatalogProduct, CatalogPort } from './ports';
import { INITIAL_PRODUCTS } from '../../data/mockData';

/** Dirección pública G... de Stellar: el nombre de la persona nunca llega al catálogo. */
const DIRECCION_PUBLICA = /^G[A-Z2-7]{55}$/;

export class SimulatedCatalog implements CatalogPort {
  readonly source = 'simulated' as const;
  private readonly productos: CatalogProduct[];

  constructor() {
    this.productos = INITIAL_PRODUCTS.map((producto) => ({
      id: producto.id,
      titulo: producto.title,
      descripcion: producto.description,
      // mockData guarda el precio en pesos; el puerto lo devuelve en centavos.
      precioCentavos: Math.round(producto.price * 100),
      moneda: 'MXN' as const,
      disponibles: 1,
      fotoUrl: producto.imageUrl,
      grupoNombre: producto.artisanName,
      municipioCodigo: null,
      loteCodigo: null,
    }));
  }

  async list(): Promise<CatalogProduct[]> {
    return [...this.productos];
  }

  async create(draft: CatalogDraft): Promise<CatalogProduct> {
    if (!DIRECCION_PUBLICA.test(draft.productora)) {
      throw new Error('La productora debe ser una dirección pública que empieza con G.');
    }
    if (!Number.isSafeInteger(draft.precioCentavos) || draft.precioCentavos <= 0) {
      throw new Error('El precio debe ir en centavos y ser mayor que cero.');
    }
    if (draft.titulo.trim().length < 2 || draft.descripcion.trim().length < 2) {
      throw new Error('Falta el nombre o la descripción del producto.');
    }
    const producto: CatalogProduct = {
      id: `demo-${this.productos.length + 1}`,
      titulo: draft.titulo,
      descripcion: draft.descripcion,
      precioCentavos: draft.precioCentavos,
      moneda: draft.moneda,
      disponibles: draft.disponibles,
      fotoUrl: null,
      grupoNombre: draft.grupoPrefijo,
      municipioCodigo: null,
      loteCodigo: draft.loteCodigo,
    };
    this.productos.push(producto);
    return { ...producto };
  }

  async deleteProfile(_productora: string): Promise<{ productosBorrados: number }> {
    const antes = this.productos.length;
    this.productos.length = 0;
    return { productosBorrados: antes };
  }
}
