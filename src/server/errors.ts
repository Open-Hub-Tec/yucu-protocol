import type { Response } from "express";

/**
 * Formato único de error del servidor (docs/arquitectura/SERVIDOR.md, sección 4).
 * `error` es una frase corta en español que se puede mostrar tal cual; `code` es para la app.
 * Nunca se manda la pila, el mensaje del proveedor ni datos de la petición.
 */
export function sendError(res: Response, status: number, error: string, code?: string): void {
  res.status(status).json(code ? { error, code } : { error });
}
