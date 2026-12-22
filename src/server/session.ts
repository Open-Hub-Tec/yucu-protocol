/**
 * Sesión corta después de firmar el reto SEP-10 (#157).
 *
 * Es un JWT HS256 hecho con `node:crypto` (sin dependencias nuevas). Solo lleva
 * la dirección pública (`sub`, G…), `iat` y `exp`: ningún nombre, teléfono ni
 * otro dato. Vive 15 minutos; para seguir, la persona firma otro reto.
 *
 * `requireSession` protege una ruta (401 sin sesión o con sesión vencida) y
 * `requireSameAccount` impide escribir en lo de otra cuenta (403). Las rutas
 * de escritura del catálogo (#156) solo tienen que usarlos.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { StrKey } from "@stellar/stellar-sdk";
import { sendError } from "./errors";

/** Vida de la sesión: 15 minutos. */
export const SESSION_TTL_SECONDS = 15 * 60;
/** Largo mínimo del secreto del HMAC de la sesión. */
export const SESSION_SECRET_MIN_LENGTH = 32;
/** Tolerancia para un `iat` un poco adelantado (relojes distintos). */
const CLOCK_SKEW_SECONDS = 60;

export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

/** Resultado de revisar un token: la dirección si vale; si no, si solo venció. */
interface SessionCheck {
  address: string | null;
  expired: boolean;
}

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function hmac(input: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(input).digest();
}

function parseJsonPart(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Entrega la sesión de `address`. Solo lleva `sub`, `iat` y `exp`. */
export function issueSession(address: string, secret: string, now: Date = new Date()): IssuedSession {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error("La sesión solo se entrega a una cuenta G… válida.");
  }
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + SESSION_TTL_SECONDS;
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ sub: address, iat, exp }));
  const signature = hmac(`${header}.${payload}`, secret).toString("base64url");
  return { token: `${header}.${payload}.${signature}`, expiresAt: new Date(exp * 1000) };
}

function checkSession(token: string, secret: string, now: Date): SessionCheck {
  const invalid: SessionCheck = { address: null, expired: false };
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return invalid;
  const [headerPart, payloadPart, signaturePart] = parts;

  const header = parseJsonPart(headerPart);
  // Solo HS256: nunca "none" ni otro algoritmo que elija quien manda el token.
  if (!isRecord(header) || header.alg !== "HS256") return invalid;
  if (header.typ !== undefined && header.typ !== "JWT") return invalid;

  // Comparación en tiempo constante.
  const expected = hmac(`${headerPart}.${payloadPart}`, secret);
  const received = Buffer.from(signaturePart, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return invalid;

  const payload = parseJsonPart(payloadPart);
  if (!isRecord(payload)) return invalid;
  const { sub, iat, exp } = payload;
  if (typeof sub !== "string" || !StrKey.isValidEd25519PublicKey(sub)) return invalid;
  if (!Number.isInteger(iat) || !Number.isInteger(exp)) return invalid;
  const nowSeconds = Math.floor(now.getTime() / 1000);
  if ((iat as number) > nowSeconds + CLOCK_SKEW_SECONDS || (exp as number) <= (iat as number)) return invalid;
  if ((exp as number) <= nowSeconds) return { address: null, expired: true };
  return { address: sub, expired: false };
}

/**
 * Devuelve la dirección de la sesión, o `null` si el token está mal formado,
 * tiene otra firma, otro algoritmo o ya venció.
 */
export function verifySession(token: string, secret: string, now: Date = new Date()): string | null {
  return checkSession(token, secret, now).address;
}

/** Secreto de la sesión desde el entorno, o `null` si falta o es corto. */
export function sessionSecretFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  const secret = env.AUTH_SESSION_SECRET;
  return secret && secret.length >= SESSION_SECRET_MIN_LENGTH ? secret : null;
}

export interface RequireSessionOptions {
  /** Por defecto, `AUTH_SESSION_SECRET` del entorno. */
  getSecret?: () => string | null;
  now?: () => Date;
}

/**
 * Middleware que exige `Authorization: Bearer <token>`. Si vale, deja la
 * dirección en `res.locals.account`.
 */
export function createRequireSession(options: RequireSessionOptions = {}): RequestHandler {
  const getSecret = options.getSecret ?? (() => sessionSecretFromEnv());
  const now = options.now ?? (() => new Date());
  return (req: Request, res: Response, next: NextFunction) => {
    const secret = getSecret();
    if (!secret) {
      sendError(res, 503, "El inicio de sesión no está disponible por ahora.", "AUTH_UNAVAILABLE");
      return;
    }
    const match = /^Bearer ([^\s]+)$/.exec(req.get("authorization") ?? "");
    if (!match) {
      sendError(res, 401, "Primero entra con tu cuenta.", "SESSION_REQUIRED");
      return;
    }
    const result = checkSession(match[1], secret, now());
    if (result.address === null) {
      if (result.expired) {
        sendError(res, 401, "Tu sesión terminó. Vuelve a entrar.", "SESSION_EXPIRED");
      } else {
        sendError(res, 401, "Primero entra con tu cuenta.", "SESSION_REQUIRED");
      }
      return;
    }
    res.locals.account = result.address;
    next();
  };
}

/** `requireSession` con el secreto del entorno. */
export const requireSession: RequestHandler = createRequireSession();

/**
 * Después de `requireSession`: solo deja pasar si el dueño del recurso es la
 * cuenta de la sesión. Si no, 403. `getOwner` devuelve la dirección G… del
 * dueño (o `null` si no se sabe, y entonces tampoco pasa).
 */
export function requireSameAccount(
  getOwner: (req: Request, res: Response) => string | null | Promise<string | null>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve()
      .then(() => getOwner(req, res))
      .then((owner) => {
        const account: unknown = res.locals.account;
        if (typeof account !== "string" || !owner || owner !== account) {
          sendError(res, 403, "No puedes cambiar lo de otra cuenta.", "FORBIDDEN_ACCOUNT");
          return;
        }
        next();
      })
      .catch(next);
  };
}
