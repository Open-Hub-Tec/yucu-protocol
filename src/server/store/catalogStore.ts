/**
 * Almacén del catálogo, los perfiles y las fotos (#156; SERVIDOR.md sección 5, BASE_DE_DATOS.md sección 3.1).
 *
 * Nada importante vive en una variable suelta del servidor: las rutas hablan con esta interfaz.
 * Hay dos versiones: MemoryCatalogStore (pruebas y arranques sin DATABASE_URL; sus datos son de
 * demostración y las respuestas se marcan source: 'simulated') y PostgresCatalogStore, que usa las
 * tablas grupos, cuentas, perfiles, lotes y productos.
 *
 * La artesana se muestra con el nombre de su grupo (visibilidad 'cooperativa'): aquí no existe
 * ninguna columna ni campo para su nombre. Los precios van en centavos; la comisión no se guarda:
 * sale de src/config/protocolFees.ts.
 */
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { abrirPool, esDireccionPublica, type DbPool } from '../db/connection';
import { borrarFoto, guardarFoto } from './photos';

export type Moneda = 'MXN' | 'USDC';

/** Lo que muestra la tienda pública: el grupo, nunca el nombre de una persona. */
export interface CatalogoProducto {
  id: string;
  loteCodigo: string;
  descripcion: string;
  precioCentavos: number;
  moneda: Moneda;
  disponibles: number;
  fotoRuta: string | null;
  grupoNombre: string;
  grupoPrefijo: string;
  municipioCodigo: string;
}

export interface ProductoNuevo {
  productora: string;
  grupoPrefijo: string;
  loteCodigo: string;
  descripcion: string;
  precioCentavos: number;
  moneda: Moneda;
  disponibles: number;
  fotoSha256: string | null;
}

export interface ResultadoBorrado {
  productosBorrados: number;
  fotosBorradas: number;
}

export class CatalogStoreError extends Error {
  readonly code: string;
  constructor(mensaje: string, code: string) {
    super(mensaje);
    this.code = code;
  }
}

export interface CatalogStore {
  readonly modo: 'postgres' | 'memoria';
  listar(): Promise<CatalogoProducto[]>;
  crearProducto(input: ProductoNuevo): Promise<CatalogoProducto>;
  hashFotoEsperado(loteCodigo: string): Promise<string | null>;
  guardarFotoLote(loteCodigo: string, bytes: Buffer, sha256Hex: string): Promise<string>;
  borrarPerfil(direccion: string): Promise<ResultadoBorrado>;
}

function validarNuevo(input: ProductoNuevo): void {
  if (!esDireccionPublica(input.productora)) {
    throw new CatalogStoreError(
      'La productora debe ser una dirección pública que empieza con G.',
      'DIRECCION_INVALIDA'
    );
  }
  if (!/^[A-Z0-9-]{3,24}$/.test(input.loteCodigo)) {
    throw new CatalogStoreError('El código del lote no es válido.', 'LOTE_INVALIDO');
  }
  if (typeof input.descripcion !== 'string' || input.descripcion.trim().length < 2) {
    throw new CatalogStoreError('Falta la descripción del producto.', 'DESCRIPCION_INVALIDA');
  }
  if (!Number.isSafeInteger(input.precioCentavos) || input.precioCentavos <= 0) {
    throw new CatalogStoreError(
      'El precio debe ir en centavos y ser mayor que cero.',
      'PRECIO_INVALIDO'
    );
  }
  if (!Number.isSafeInteger(input.disponibles) || input.disponibles < 0) {
    throw new CatalogStoreError('La cantidad disponible debe ser un número entero.', 'DISPONIBLES_INVALIDOS');
  }
}

interface GrupoInterno {
  id: string;
  prefijo: string;
  nombre: string;
  municipio: string;
}

/** Versión en memoria: para las pruebas y para arrancar sin base de datos. Sus datos son demo. */
export class MemoryCatalogStore implements CatalogStore {
  readonly modo = 'memoria' as const;
  private grupos: GrupoInterno[] = [
    { id: 'demo-grupo-1', prefijo: 'DEMO', nombre: 'Grupo de Prueba 1', municipio: '20043' },
  ];
  private lotes: {
    codigo: string;
    productora: string;
    grupoId: string;
    descripcion: string;
    fotoRuta: string | null;
    fotoSha256: string | null;
  }[] = [];
  private productos: { id: string; loteCodigo: string; precioCentavos: number; moneda: Moneda; disponibles: number }[] = [];

  constructor(private readonly directorioFotos = path.join(process.cwd(), 'fotos-lotes')) {}

  private grupoPorPrefijo(prefijo: string): GrupoInterno {
    const grupo = this.grupos.find((candidato) => candidato.prefijo === prefijo);
    if (!grupo) {
      throw new CatalogStoreError('Ese grupo no está dado de alta.', 'GRUPO_INEXISTENTE');
    }
    return grupo;
  }

  async listar(): Promise<CatalogoProducto[]> {
    return this.productos.map((producto) => {
      const lote = this.lotes.find((candidato) => candidato.codigo === producto.loteCodigo);
      const grupo = this.grupos.find((candidato) => candidato.id === lote?.grupoId);
      return {
        id: producto.id,
        loteCodigo: producto.loteCodigo,
        descripcion: lote?.descripcion ?? '',
        precioCentavos: producto.precioCentavos,
        moneda: producto.moneda,
        disponibles: producto.disponibles,
        fotoRuta: lote?.fotoRuta ?? null,
        grupoNombre: grupo?.nombre ?? '',
        grupoPrefijo: grupo?.prefijo ?? '',
        municipioCodigo: grupo?.municipio ?? '',
      };
    });
  }

  async crearProducto(input: ProductoNuevo): Promise<CatalogoProducto> {
    validarNuevo(input);
    const grupo = this.grupoPorPrefijo(input.grupoPrefijo);
    let lote = this.lotes.find((candidato) => candidato.codigo === input.loteCodigo);
    if (!lote) {
      lote = {
        codigo: input.loteCodigo,
        productora: input.productora,
        grupoId: grupo.id,
        descripcion: input.descripcion ?? '',
        fotoRuta: null,
        fotoSha256: input.fotoSha256,
      };
      this.lotes.push(lote);
    }
    const producto = {
      id: randomUUID(),
      loteCodigo: input.loteCodigo,
      precioCentavos: input.precioCentavos,
      moneda: input.moneda,
      disponibles: input.disponibles,
    };
    this.productos.push(producto);
    return {
      id: producto.id,
      loteCodigo: producto.loteCodigo,
      descripcion: lote.descripcion,
      precioCentavos: producto.precioCentavos,
      moneda: producto.moneda,
      disponibles: producto.disponibles,
      fotoRuta: lote.fotoRuta,
      grupoNombre: grupo.nombre,
      grupoPrefijo: grupo.prefijo,
      municipioCodigo: grupo.municipio,
    };
  }

  async hashFotoEsperado(loteCodigo: string): Promise<string | null> {
    return this.lotes.find((candidato) => candidato.codigo === loteCodigo)?.fotoSha256 ?? null;
  }

  async guardarFotoLote(loteCodigo: string, bytes: Buffer, sha256Hex: string): Promise<string> {
    const lote = this.lotes.find((candidato) => candidato.codigo === loteCodigo);
    if (!lote) {
      throw new CatalogStoreError('Ese lote no existe.', 'LOTE_INEXISTENTE');
    }
    if (!lote.fotoSha256) {
      throw new CatalogStoreError('El lote todavía no tiene el hash de su foto.', 'FOTO_SIN_HASH');
    }
    if (sha256Hex !== lote.fotoSha256) {
      throw new CatalogStoreError(
        'La foto no coincide con la que se registró. No se guardó nada.',
        'FOTO_NO_COINCIDE'
      );
    }
    lote.fotoRuta = await guardarFoto(this.directorioFotos, loteCodigo, bytes);
    return lote.fotoRuta;
  }

  async borrarPerfil(direccion: string): Promise<ResultadoBorrado> {
    const codigosLotes = this.lotes.filter((lote) => lote.productora === direccion).map((lote) => lote.codigo);
    let productosBorrados = 0;
    let fotosBorradas = 0;
    for (const codigo of codigosLotes) {
      const lote = this.lotes.find((candidato) => candidato.codigo === codigo);
      if (lote?.fotoRuta) {
        await borrarFoto(this.directorioFotos, lote.fotoRuta);
        fotosBorradas += 1;
      }
      productosBorrados += this.productos.filter((producto) => producto.loteCodigo === codigo).length;
      this.productos = this.productos.filter((producto) => producto.loteCodigo !== codigo);
      this.lotes = this.lotes.filter((candidato) => candidato.codigo !== codigo);
    }
    return { productosBorrados, fotosBorradas };
  }
}

/** Versión PostgreSQL del catálogo, con las tablas de las migraciones 001 a 006. */
export class PostgresCatalogStore implements CatalogStore {
  readonly modo = 'postgres' as const;

  constructor(
    private readonly pool: DbPool,
    private readonly directorioFotos = path.join(process.cwd(), 'fotos-lotes')
  ) {}

  async listar(): Promise<CatalogoProducto[]> {
    const filas = await this.pool.query(
      `SELECT p.id::text AS id, p.lote_codigo, l.descripcion, p.precio_centavos, p.moneda,
              p.disponibles, l.foto_ruta, g.nombre AS grupo_nombre, g.folio_prefijo, g.municipio_codigo
         FROM productos p
         JOIN lotes l ON l.codigo = p.lote_codigo
         JOIN grupos g ON g.id = l.grupo_id
        ORDER BY p.actualizado_en DESC`
    );
    return filas.rows.map((fila) => ({
      id: String(fila.id),
      loteCodigo: String(fila.lote_codigo),
      descripcion: String(fila.descripcion ?? ''),
      precioCentavos: Number(fila.precio_centavos),
      moneda: (fila.moneda === 'USDC' ? 'USDC' : 'MXN') as Moneda,
      disponibles: Number(fila.disponibles),
      fotoRuta: fila.foto_ruta === null || fila.foto_ruta === undefined ? null : String(fila.foto_ruta),
      grupoNombre: String(fila.grupo_nombre),
      grupoPrefijo: String(fila.folio_prefijo),
      municipioCodigo: String(fila.municipio_codigo),
    }));
  }

  async crearProducto(input: ProductoNuevo): Promise<CatalogoProducto> {
    validarNuevo(input);
    const grupos = await this.pool.query(
      'SELECT id::text AS id, nombre, municipio_codigo FROM grupos WHERE folio_prefijo = $1',
      [input.grupoPrefijo]
    );
    const grupo = grupos.rows[0];
    if (!grupo) {
      throw new CatalogStoreError('Ese grupo no está dado de alta.', 'GRUPO_INEXISTENTE');
    }
    const cuentas = await this.pool.query('SELECT direccion FROM cuentas WHERE direccion = $1 AND activa', [
      input.productora,
    ]);
    if (cuentas.rows.length === 0) {
      throw new CatalogStoreError('Esa cuenta no está dada de alta.', 'CUENTA_INEXISTENTE');
    }
    await this.pool.query(
      `INSERT INTO lotes (codigo, productora, grupo_id, descripcion, foto_sha256, estado_cadena)
       VALUES ($1, $2, $3, $4, $5, 'pendiente')
       ON CONFLICT (codigo) DO NOTHING`,
      [input.loteCodigo, input.productora, grupo.id, input.descripcion ?? '', input.fotoSha256]
    );
    const creados = await this.pool.query(
      `INSERT INTO productos (lote_codigo, precio_centavos, moneda, disponibles)
       VALUES ($1, $2, $3, $4)
       RETURNING id::text AS id`,
      [input.loteCodigo, input.precioCentavos, input.moneda, input.disponibles]
    );
    const filaGrupo = grupo as Record<string, unknown>;
    return {
      id: String(creados.rows[0].id),
      loteCodigo: input.loteCodigo,
      descripcion: input.descripcion ?? '',
      precioCentavos: input.precioCentavos,
      moneda: input.moneda,
      disponibles: input.disponibles,
      fotoRuta: null,
      grupoNombre: String(filaGrupo.nombre),
      grupoPrefijo: input.grupoPrefijo,
      municipioCodigo: String(filaGrupo.municipio_codigo),
    };
  }

  async hashFotoEsperado(loteCodigo: string): Promise<string | null> {
    const filas = await this.pool.query('SELECT foto_sha256 FROM lotes WHERE codigo = $1', [loteCodigo]);
    const hash = filas.rows[0]?.foto_sha256;
    return hash === null || hash === undefined ? null : String(hash);
  }

  async guardarFotoLote(loteCodigo: string, bytes: Buffer, sha256Hex: string): Promise<string> {
    const esperado = await this.hashFotoEsperado(loteCodigo);
    if (esperado === null) {
      throw new CatalogStoreError('Ese lote no existe.', 'LOTE_INEXISTENTE');
    }
    if (sha256Hex !== esperado) {
      throw new CatalogStoreError(
        'La foto no coincide con la que se registró. No se guardó nada.',
        'FOTO_NO_COINCIDE'
      );
    }
    const rutaRelativa = await guardarFoto(this.directorioFotos, loteCodigo, bytes);
    await this.pool.query('UPDATE lotes SET foto_ruta = $2 WHERE codigo = $1', [loteCodigo, rutaRelativa]);
    return rutaRelativa;
  }

  async borrarPerfil(direccion: string): Promise<ResultadoBorrado> {
    const rutas = await this.pool.query(
      'SELECT foto_ruta FROM lotes WHERE productora = $1 AND foto_ruta IS NOT NULL',
      [direccion]
    );
    let fotosBorradas = 0;
    for (const fila of rutas.rows) {
      await borrarFoto(this.directorioFotos, String(fila.foto_ruta));
      fotosBorradas += 1;
    }
    const productos = await this.pool.query(
      `DELETE FROM productos WHERE lote_codigo IN (SELECT codigo FROM lotes WHERE productora = $1) RETURNING id`,
      [direccion]
    );
    await this.pool.query('DELETE FROM lotes WHERE productora = $1', [direccion]);
    await this.pool.query('DELETE FROM perfiles WHERE direccion = $1', [direccion]);
    await this.pool.query('UPDATE cuentas SET activa = false WHERE direccion = $1', [direccion]);
    return { productosBorrados: productos.rows.length, fotosBorradas };
  }
}

/**
 * Elige el almacén al arrancar el servidor: PostgreSQL si hay cadena de conexión, memoria si no.
 */
export async function createCatalogStore(
  config: { url?: string; urlProduccion?: string } = {
    url: process.env.DATABASE_URL,
    urlProduccion: process.env.PRODUCTION_DATABASE_URL,
  },
  directorioFotos = process.env.FOTOS_RUTA ?? path.join(process.cwd(), 'fotos-lotes')
): Promise<CatalogStore> {
  const pool = await abrirPool({ url: config.url, urlProduccion: config.urlProduccion });
  if (!pool) return new MemoryCatalogStore(directorioFotos);
  return new PostgresCatalogStore(pool, directorioFotos);
}
