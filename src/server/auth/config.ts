import { Keypair, Networks } from "@stellar/stellar-sdk";

/**
 * Configuración del inicio de sesión SEP-10 (#157). Todo sale del `.env`; nada va en el código.
 *
 *  - SEP10_SERVER_SECRET: llave de la PLATAFORMA que firma el reto (no es de ninguna persona).
 *  - SESSION_JWT_SECRET: secreto con el que se firma la sesión; al menos 32 caracteres.
 *  - SEP10_HOME_DOMAIN: dominio que aparece en el reto. Si falta, el de APP_URL; si tampoco, `localhost`.
 */
export interface AuthConfig {
  serverKeypair: Keypair;
  jwtSecret: string;
  homeDomain: string;
  /** Dominio de /api/auth; en Yucu es el mismo que `homeDomain`. */
  webAuthDomain: string;
  networkPassphrase: string;
  /** Segundos que vale un reto. */
  challengeTtlSeconds: number;
  /** Segundos que vale una sesión. */
  sessionTtlSeconds: number;
}

export const CHALLENGE_TTL_SECONDS = 5 * 60;
export const SESSION_TTL_SECONDS = 30 * 60;

/** Lee la configuración del entorno. Devuelve `null` si falta algo: la ruta responde 503 y el servidor no se cae. */
export function authConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AuthConfig | null {
  const secret = env.SEP10_SERVER_SECRET?.trim();
  const jwtSecret = env.SESSION_JWT_SECRET?.trim();
  if (!secret || !jwtSecret || jwtSecret.length < 32) return null;

  let serverKeypair: Keypair;
  try {
    serverKeypair = Keypair.fromSecret(secret);
  } catch {
    return null; // nunca se imprime la variable, ni una parte
  }

  const homeDomain = env.SEP10_HOME_DOMAIN?.trim() || hostOf(env.APP_URL) || "localhost";
  return {
    serverKeypair,
    jwtSecret,
    homeDomain,
    webAuthDomain: homeDomain,
    networkPassphrase: Networks.TESTNET,
    challengeTtlSeconds: CHALLENGE_TTL_SECONDS,
    sessionTtlSeconds: SESSION_TTL_SECONDS,
  };
}

function hostOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host || null;
  } catch {
    return null;
  }
}

/** `iss` de las sesiones: la dirección de la ruta que las emite. */
export function sessionIssuer(config: AuthConfig): string {
  return `https://${config.webAuthDomain}/api/auth`;
}
