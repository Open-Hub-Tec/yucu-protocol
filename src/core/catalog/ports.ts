/**
 * Puerto del catálogo (#156). La UI solo habla con este puerto (AGENTS.md, regla 4): nunca llama
 * al servidor, a la base de datos ni a un proveedor directo.
 *
 * Implementaciones:
 *  - SimulatedCatalog: datos de demostración, source 'simulated', con <DemoBadge /> en pantalla.
 *  - Real: leerá /api/catalog del servidor cuando exista la sesión (#157) y la base de datos.
 */
import type { ChainSource } from '../chain/ports';

export type MonedaCatalogo = 'MXN' | 'USDC';

/** Producto tal como lo muestra la tienda. La artesana aparece con su grupo, no con su nombre. */
export interface CatalogProduct {
  id: string;
  titulo: string;
  descripcion: string;
  /** Precio en centavos: nunca pesos con punto decimal. La comisión sale de protocolFees.ts. */
  precioCentavos: number;
  moneda: MonedaCatalogo;
  disponibles: number;
  /** Foto del producto ya sin metadatos; null mientras no haya. */
  fotoUrl: string | null;
  /** Nombre del grupo u organización; nunca el de una persona. */
  grupoNombre: string;
  municipioCodigo: string | null;
  loteCodigo: string | null;
}

/** Datos para crear un producto del catálogo. */
export interface CatalogDraft {
  /** Dirección pública de la productora (G...), nunca su nombre. */
  productora: string;
  grupoPrefijo: string;
  loteCodigo: string;
  titulo: string;
  descripcion: string;
  precioCentavos: number;
  moneda: MonedaCatalogo;
  disponibles: number;
  /** SHA-256 en hexadecimal de la foto que se registró en la cadena, si ya existe. */
  fotoSha256?: string;
}

export interface CatalogPort {
  /** De dónde vienen los datos; 'simulated' significa demostración y se muestra <DemoBadge />. */
  readonly source: ChainSource;
  /** Catálogo público tal como lo ve quien compra. */
  list(): Promise<CatalogProduct[]>;
  /** Crea un producto. Solo con sesión real (#157); la simulación lo agrega a su lista demo. */
  create(draft: CatalogDraft): Promise<CatalogProduct>;
  /** La artesana pide borrar su perfil: se borran perfil, productos y fotos. */
  deleteProfile(productora: string): Promise<{ productosBorrados: number }>;
}
