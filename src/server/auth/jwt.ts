import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Sesión corta (#157): un JWT HS256 con la dirección `G…` y nada más (ADR-006, D8).
 * No se guarda en la base de datos: se comprueba con su firma (BASE_DE_DATOS.md, sección 2).
 */
export interface SessionClaims {
  /** Quién emitió la sesión (la URL de /api/auth). */
  iss: string;
  /** Dirección pública `G…` de la persona. */
  sub: string;
  /** Segundos desde 1970. */
  iat: number;
  exp: number;
}

const HEADER = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));

function base64url(text: string | Buffer): string {
  return Buffer.from(text).toString("base64url");
}

function hmac(data: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

export function signSession(claims: SessionClaims, secret: string): string {
  const body = `${HEADER}.${base64url(JSON.stringify(claims))}`;
  return `${body}.${hmac(body, secret).toString("base64url")}`;
}

/** Devuelve los datos de la sesión si la firma es válida y no ha vencido; si no, `null`. */
export function verifySession(token: string, secret: string, issuer: string, nowSeconds: number): SessionClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  if (header !== HEADER) return null; // solo HS256: no se acepta "alg": "none" ni otro algoritmo

  const expected = hmac(`${header}.${payload}`, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isClaims(claims)) return null;
  if (claims.iss !== issuer || claims.exp <= nowSeconds) return null;
  return claims;
}

function isClaims(value: unknown): value is SessionClaims {
  if (typeof value !== "object" || value === null) return false;
  const c = value as Record<string, unknown>;
  return typeof c.iss === "string" && typeof c.sub === "string" && typeof c.iat === "number" && typeof c.exp === "number";
}
