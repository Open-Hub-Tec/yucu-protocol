/**
 * Fotos de productos (#156, BASE_DE_DATOS.md sección 5).
 *
 * Las fotos van en un almacén de archivos, no dentro de PostgreSQL. El teléfono quita los metadatos
 * y calcula el SHA-256 sobre los bytes completos (#120); el servidor recalcula el hash y compara
 * con el `foto_sha256` del lote. También rechaza una foto que todavía traiga datos de GPS.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export class PhotoError extends Error {
  readonly code: string;
  constructor(mensaje: string, code: string) {
    super(mensaje);
    this.code = code;
  }
}

/** SHA-256 en hexadecimal (minúsculas) de los bytes completos de la foto. */
export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Detecta el bloque EXIF y revisa si apunta a un IFD de GPS. Se busca la etiqueta 0x8825
 * (GPSInfo) en el IFD 0 del TIFF; si existe con un desplazamiento distinto de cero, la foto
 * todavía tiene GPS y se rechaza.
 */
export function tieneGpsExif(bytes: Buffer): boolean {
  const inicioExif = bytes.indexOf(Buffer.from('Exif\0\0', 'latin1'));
  if (inicioExif < 0) return false;
  const tiff = bytes.subarray(inicioExif + 6);
  if (tiff.length < 8) return false;
  const littleEndian = tiff[0] === 0x49 && tiff[1] === 0x49;
  const bigEndian = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!littleEndian && !bigEndian) return false;
  const leerU16 = (desde: number) =>
    littleEndian ? tiff.readUInt16LE(desde) : tiff.readUInt16BE(desde);
  const leerU32 = (desde: number) =>
    littleEndian ? tiff.readUInt32LE(desde) : tiff.readUInt32BE(desde);
  const cantidad = leerU16(4);
  for (let entrada = 0; entrada < cantidad && entrada < 128; entrada += 1) {
    // El IFD 0 empieza tras el encabezado TIFF de 8 bytes: 2 de conteo y luego entradas de 12.
    const base = 10 + entrada * 12;
    if (base + 12 > tiff.length) break;
    const etiqueta = leerU16(base);
    if (etiqueta === 0x8825) {
      return leerU32(base + 8) !== 0;
    }
  }
  return false;
}

/** Guarda la foto del lote y devuelve su ruta relativa dentro del almacén. */
export function guardarFoto(directorio: string, loteCodigo: string, bytes: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const nombreSeguro = loteCodigo.replace(/[^A-Za-z0-9-]/g, '_');
    const rutaRelativa = path.join('lotes', `${nombreSeguro}.jpg`);
    const rutaCompleta = path.join(directorio, rutaRelativa);
    fs.mkdir(path.dirname(rutaCompleta), { recursive: true }, (errorMkdir) => {
      if (errorMkdir) return reject(errorMkdir);
      fs.writeFile(rutaCompleta, bytes, (error) => {
        if (error) return reject(error);
        resolve(rutaRelativa);
      });
    });
  });
}

/** Borra la foto del lote del almacén. Se usa cuando la artesana borra su perfil. */
export function borrarFoto(directorio: string, rutaRelativa: string): Promise<void> {
  return new Promise((resolve) => {
    fs.rm(path.join(directorio, rutaRelativa), { force: true }, () => resolve());
  });
}
