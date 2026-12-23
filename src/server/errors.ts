/**
 * Formato de error del servidor (docs/arquitectura/SERVIDOR.md, sección 4).
 *
 * `error` es una frase corta en español que se puede mostrar tal cual a una
 * persona. `code` va en inglés y mayúsculas, para que la app decida qué hacer.
 * Nunca se manda la pila, el mensaje del proveedor ni datos de la petición.
 */
import type { Response } from "express";

export interface ErrorBody {
  error: string;
  code?: string;
}

export function sendError(res: Response, status: number, error: string, code?: string): Response {
  const body: ErrorBody = code ? { error, code } : { error };
  return res.status(status).json(body);
}
