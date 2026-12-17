import type { Response } from "express";

// Formato de error del servidor (docs/arquitectura/SERVIDOR.md, sección 4).
// `error`: frase corta en español que se puede mostrar tal cual. `code`: para que la app decida qué hacer.
// Nunca se manda la pila, el mensaje del proveedor ni datos de la petición.
export function sendError(res: Response, status: number, error: string, code?: string): Response {
  return res.status(status).json(code ? { error, code } : { error });
}
