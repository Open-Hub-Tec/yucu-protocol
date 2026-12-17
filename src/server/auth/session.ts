import type { NextFunction, Request, Response } from "express";
import type { AuthConfig } from "./config";
import { sessionIssuer } from "./config";
import { verifySession } from "./jwt";
import { sendError } from "../errors";

/** Lo que queda en `res.locals.session` después de `requireSession`: solo la dirección `G…`. */
export interface Session {
  address: string;
}

/**
 * Exige una sesión válida (`Authorization: Bearer <token>`). Sin sesión o vencida: 401.
 * Las rutas de escritura de #156 (catálogo, perfil) la usan antes de tocar datos.
 */
export function requireSession(getConfig: () => AuthConfig | null, now: () => number = Date.now) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const config = getConfig();
    if (!config) {
      sendError(res, 503, "El inicio de sesión no está disponible por ahora.", "AUTH_NOT_CONFIGURED");
      return;
    }
    const header = req.get("authorization") ?? "";
    const match = /^Bearer ([A-Za-z0-9_\-.]+)$/.exec(header);
    const claims = match ? verifySession(match[1], config.jwtSecret, sessionIssuer(config), Math.floor(now() / 1000)) : null;
    if (!claims) {
      sendError(res, 401, "Necesita entrar otra vez con su PIN.", "SESSION_REQUIRED");
      return;
    }
    const session: Session = { address: claims.sub };
    res.locals.session = session;
    next();
  };
}

/** La sesión que dejó `requireSession`, o `null` si la ruta no la exigió. */
export function sessionOf(res: Response): Session | null {
  const s: unknown = res.locals.session;
  return typeof s === "object" && s !== null && typeof (s as Session).address === "string" ? (s as Session) : null;
}

/**
 * Solo deja pasar si la dirección de la ruta (`req.params[param]`) es la de la sesión.
 * Con la sesión de otra cuenta: 403. Úsala después de `requireSession`.
 */
export function requireOwnAddress(param: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = sessionOf(res);
    if (!session) {
      sendError(res, 401, "Necesita entrar otra vez con su PIN.", "SESSION_REQUIRED");
      return;
    }
    if (req.params[param] !== session.address) {
      sendError(res, 403, "Solo puede cambiar sus propios datos.", "NOT_OWNER");
      return;
    }
    next();
  };
}
