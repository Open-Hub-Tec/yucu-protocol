/**
 * Guardián de las migraciones (BASE_DE_DATOS.md, secciones 2 y 6).
 *
 * Una prueba lee todos los archivos de src/server/db/migrations/ y pasa su contenido por
 * `columnasProhibidas`. Así falla el build si alguien agrega una columna para nombre, teléfono,
 * CURP, RFC, audio o llaves, o guarda precios fuera de centavos.
 *
 * La única columna `nombre` permitida es la de `grupos`, y es el nombre del grupo, nunca de una persona.
 */

/** Columnas que ninguna tabla puede tener. La lista sale de BASE_DE_DATOS.md, sección 2. */
const COLUMNAS_PROHIBIDAS: { patron: RegExp; motivo: string }[] = [
  { patron: /^telefono(s)?$/, motivo: 'teléfono de una persona' },
  { patron: /^curp$/, motivo: 'CURP' },
  { patron: /^rfc$/, motivo: 'RFC' },
  { patron: /^clabe$/, motivo: 'CLABE' },
  { patron: /^(correo|email|correo_electronico)$/, motivo: 'correo de una persona' },
  { patron: /^domicilio$/, motivo: 'domicilio de una persona' },
  { patron: /^(audio|audio_ruta|voz|grabacion)$/, motivo: 'audio (se transcribe y se descarta)' },
  { patron: /^(selfie|foto_persona|fotografia_persona)$/, motivo: 'foto de una persona' },
  { patron: /^(llave|llave_privada|clave_privada|private_key|secret|secret_key|seed|pin)$/, motivo: 'llave o secreto' },
  { patron: /^nombre(_completo|_de_persona)?$/, motivo: "nombre de persona; 'nombre' solo se acepta en grupos" },
  { patron: /^precio$/, motivo: 'precio suelto; los precios van en centavos (precio_centavos)' },
  { patron: /^direccion_envio$/, motivo: 'dirección de envío pendiente de decisión (BASE_DE_DATOS.md sección 7)' },
];

/** Tablas donde la columna `nombre` está permitida. Hoy, solo grupos. */
export const TABLAS_CON_NOMBRE_PERMITIDO = new Set(['grupos']);

export interface ColumnaProhibida {
  tabla: string;
  columna: string;
  motivo: string;
}

/** Extrae las tablas y columnas que declara un archivo de migración. */
export function tablasYColumnas(sql: string): { tabla: string; columnas: string[] }[] {
  const tablas: { tabla: string; columnas: string[] }[] = [];
  const createTable = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zñ_]+)\s*\(([\s\S]*?)\n\);/gi;
  let match: RegExpExecArray | null;
  while ((match = createTable.exec(sql)) !== null) {
    const tabla = match[1].toLowerCase();
    const columnas: string[] = [];
    // Solo las líneas que inician una columna: dos espacios y un nombre seguido de un tipo.
    for (const linea of match[2].split('\n')) {
      const col = /^\s{2}([a-z0-9ñ_]+)\s+(?:text|uuid|integer|boolean|timestamptz)/i.exec(linea);
      if (col) columnas.push(col[1].toLowerCase());
    }
    tablas.push({ tabla, columnas });
  }
  return tablas;
}

/** Devuelve las columnas que no deberían existir en el SQL de una migración. */
export function columnasProhibidas(sql: string): ColumnaProhibida[] {
  const hallazgos: ColumnaProhibida[] = [];
  for (const { tabla, columnas } of tablasYColumnas(sql)) {
    for (const columna of columnas) {
      for (const regla of COLUMNAS_PROHIBIDAS) {
        const esNombre = regla.patron.test(columna);
        if (!esNombre) continue;
        if (columna === 'nombre' && TABLAS_CON_NOMBRE_PERMITIDO.has(tabla)) continue;
        hallazgos.push({ tabla, columna, motivo: regla.motivo });
      }
    }
  }
  return hallazgos;
}
