/**
 * Rutas del catálogo y del perfil (#156; SERVIDOR.md secciones 2 y 3).
 *
 * Lectura pública; escritura solo con sesión. Hasta que exista la sesión real (#157), la sesión es
 * de DEMOSTRACIÓN y va marcada como tal: encabezado `x-sesion-demo: demo:<dirección G...>`.
 * Cuando #157 se fusione, este encabezado se sustituye por el JWT real sin cambiar las rutas.
 */
import express, { Router, type Request, type Response, type NextFunction } from 'express';
import {
  CatalogStoreError,
  type CatalogStore,
  type Moneda,
  type ProductoNuevo,
} from '../store/catalogStore';
import { PhotoError, sha256Hex, tieneGpsExif } from '../store/photos';
import { esDireccionPublica } from '../db/connection';

export interface SesionSimulada {
  direccion: string;
}

/**
 * Sesión de demostración: acepta solo direcciones públicas G... Nunca recibe llaves.
 * Queda marcada como simulada en las respuestas de escritura para que la app muestre <DemoBadge />.
 */
export function extraerSesion(req: Request): SesionSimulada | null {
  const encabezado = req.header('x-sesion-demo');
  if (typeof encabezado !== 'string') return null;
  const match = /^demo-(G[A-Z2-7]{55})$/.exec(encabezado.trim());
  if (!match || !esDireccionPublica(match[1])) return null;
  return { direccion: match[1] };
}

function sinSesion(res: Response): void {
  res.status(401).json({
    error: 'Necesitas iniciar sesión para hacer esto.',
    code: 'SIN_SESION',
  });
}

function errorDeAlmacen(res: Response, error: unknown): void {
  if (error instanceof CatalogStoreError || error instanceof PhotoError) {
    const codigo =
      error.code === 'LOTE_INEXISTENTE' || error.code === 'GRUPO_INEXISTENTE' ? 404 : 400;
    res.status(codigo).json({ error: error.message, code: error.code });
    return;
  }
  console.error('Fallo del almacén del catálogo:', error instanceof Error ? error.message : error);
  res.status(500).json({ error: 'No se pudo guardar en este momento. Intenta de nuevo.' });
}

/** Construye el router del catálogo con el almacén inyectado (PostgreSQL o memoria). */
export function catalogRoutes(store: CatalogStore): Router {
  const router = Router();

  // Lectura pública del catálogo. Con el almacén en memoria, los datos son de demostración.
  router.get('/', (_req: Request, res: Response) => {
    void store.listar().then((productos) => {
      res.json({
        almacen: store.modo,
        ...(store.modo === 'memoria' ? { source: 'simulated' } : {}),
        productos,
      });
    }).catch((error: unknown) => errorDeAlmacen(res, error));
  });

  // Escritura: solo con sesión (demostración hasta #157).
  router.post('/productos', (req: Request, res: Response) => {
    const sesion = extraerSesion(req);
    if (!sesion) return sinSesion(res);
    const cuerpo = (req.body ?? {}) as Record<string, unknown>;
    const moneda: Moneda = cuerpo.moneda === 'USDC' ? 'USDC' : 'MXN';
    const input: ProductoNuevo = {
      productora: sesion.direccion,
      grupoPrefijo: typeof cuerpo.grupoPrefijo === 'string' ? cuerpo.grupoPrefijo.trim().toUpperCase() : 'DEMO',
      loteCodigo: String(cuerpo.loteCodigo ?? '').trim().toUpperCase(),
      descripcion: String(cuerpo.descripcion ?? ''),
      precioCentavos: Number(cuerpo.precioCentavos),
      moneda,
      disponibles: Number(cuerpo.disponibles ?? 0),
      fotoSha256: typeof cuerpo.fotoSha256 === 'string' && /^[0-9a-f]{64}$/.test(cuerpo.fotoSha256)
        ? cuerpo.fotoSha256
        : null,
    };
    void store.crearProducto(input).then((producto) => {
      res.status(201).json({
        sesion: 'simulada',
        ...(store.modo === 'memoria' ? { source: 'simulated' } : {}),
        producto,
      });
    }).catch((error: unknown) => errorDeAlmacen(res, error));
  });

  // Foto del lote: bytes crudos, menor a 4.5 MB (límite de Vercel). El servidor recalcula el
  // SHA-256 y lo compara con el foto_sha256 registrado; también rechaza fotos con GPS.
  router.post(
    '/lotes/:codigo/foto',
    express.raw({ type: '*/*', limit: '4.6mb' }),
    (req: Request, res: Response) => {
      const sesion = extraerSesion(req);
      if (!sesion) return sinSesion(res);
      const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bytes.length === 0) {
        return res.status(400).json({
          error: 'Falta la foto del producto.',
          code: 'FALTA_FOTO',
        });
      }
      if (tieneGpsExif(bytes)) {
        return res.status(400).json({
          error: 'La foto todavía trae datos de ubicación. La app debe quitarlos antes de enviarla.',
          code: 'FOTO_CON_GPS',
        });
      }
      void store.guardarFotoLote(req.params.codigo, bytes, sha256Hex(bytes)).then((ruta) => {
        res.json({
          sesion: 'simulada',
          ...(store.modo === 'memoria' ? { source: 'simulated' } : {}),
          ruta,
        });
      }).catch((error: unknown) => errorDeAlmacen(res, error));
    }
  );

  // Borrado del perfil: elimina perfil, productos y fotos. Lo que ya está en la
  // cadena NO se puede borrar; por eso ahí no hay datos personales (ADR-006, D10).
  router.delete('/perfil', (req: Request, res: Response) => {
    const sesion = extraerSesion(req);
    if (!sesion) return sinSesion(res);
    void store.borrarPerfil(sesion.direccion).then((resultado) => {
      res.json({
        sesion: 'simulada',
        ...resultado,
        aviso:
          'Borramos su perfil, sus productos y sus fotos. Lo que ya está registrado en la cadena no se puede borrar, y por eso ahí no guardamos sus datos personales.',
      });
    }).catch((error: unknown) => errorDeAlmacen(res, error));
  });

  // Errores del cuerpo de la petición (por ejemplo, fotos mayores a 4.5 MB) con la forma de la sección 4.
  router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    const limite =
      typeof error === 'object' && error !== null && 'limit' in error && 'status' in error;
    if (limite) {
      res.status(413).json({
        error: 'La foto es demasiado grande. Toma la foto otra vez con menos calidad.',
        code: 'FOTO_DEMASIADO_GRANDE',
      });
      return;
    }
    next(error);
  });

  return router;
}
