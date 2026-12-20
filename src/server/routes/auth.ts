import { Router, Request, Response } from "express";
import { StrKey, WebAuth } from "@stellar/stellar-sdk";
import { authConfigFromEnv, sessionIssuer, type AuthConfig } from "../auth/config";
import { signSession } from "../auth/jwt";
import { sendError } from "../errors";
import { MemoryChallengeStore, type ChallengeStore } from "../store/challengeStore";

/**
 * Inicio de sesión sin contraseñas (#157, ADR-006 D8), según SEP-10:
 *
 *   GET  /api/auth?account=G…   → { transaction, network_passphrase }  reto firmado por la plataforma
 *   POST /api/auth { transaction } → { token, expires_at }              reto firmado por la persona
 *
 * La persona firma el reto en su teléfono (o con su tarjeta) con el PIN de siempre. El servidor solo
 * conoce su dirección pública: nunca pide ni acepta contraseña, teléfono ni llave secreta.
 * Cada reto vence en pocos minutos y sirve una sola vez (ChallengeStore).
 */
export interface AuthRoutesDeps {
  store: ChallengeStore;
  /** Se lee en cada petición: si falta una variable, la ruta responde 503 y el servidor sigue. */
  getConfig: () => AuthConfig | null;
  now?: () => number;
  /** Para avisos. Nunca recibe el reto, la sesión ni ninguna llave. */
  log?: (message: string) => void;
}

/** Datos que estas rutas nunca aceptan, aunque vengan junto a otros válidos. */
const FORBIDDEN_FIELDS = /pass|pwd|phone|tel|celular|secret|seed|mnemonic|private|pin|clave|contrase/i;
/** Una llave secreta de Stellar: S + 55 caracteres base32. */
const SECRET_KEY = /\bS[A-Z2-7]{55}\b/;

/** Revisa que la petición traiga solo los campos permitidos y ninguna llave secreta. */
function checkFields(fields: Record<string, unknown>, allowed: readonly string[]): { error: string; code: string } | null {
  for (const [key, value] of Object.entries(fields)) {
    if (FORBIDDEN_FIELDS.test(key) || (typeof value === "string" && SECRET_KEY.test(value))) {
      return { error: "Aquí no se pide contraseña, teléfono ni llave. Nunca los comparta.", code: "FORBIDDEN_FIELD" };
    }
    if (!allowed.includes(key)) {
      return { error: "La petición no es válida.", code: "UNKNOWN_FIELD" };
    }
  }
  return null;
}

export function createAuthRoutes(deps: AuthRoutesDeps): Router {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (() => {});
  const routes = Router();

  // 1. Pedir el reto.
  routes.get("/", async (req: Request, res: Response) => {
    const config = deps.getConfig();
    if (!config) {
      sendError(res, 503, "El inicio de sesión no está disponible por ahora.", "AUTH_NOT_CONFIGURED");
      return;
    }
    const bad = checkFields(req.query, ["account", "home_domain"]);
    if (bad) {
      sendError(res, 400, bad.error, bad.code);
      return;
    }
    const account = req.query.account;
    if (typeof account !== "string" || !StrKey.isValidEd25519PublicKey(account)) {
      sendError(res, 400, "La cuenta no es válida.", "INVALID_ACCOUNT");
      return;
    }
    const homeDomain = req.query.home_domain;
    if (homeDomain !== undefined && homeDomain !== config.homeDomain) {
      sendError(res, 400, "La petición no es válida.", "INVALID_HOME_DOMAIN");
      return;
    }

    try {
      const transaction = WebAuth.buildChallengeTx(
        config.serverKeypair,
        account,
        config.homeDomain,
        config.challengeTtlSeconds,
        config.networkPassphrase,
        config.webAuthDomain,
      );
      // El ID del reto es el hash de la transacción: no cambia cuando la persona le agrega su firma.
      const { tx } = WebAuth.readChallengeTx(
        transaction,
        config.serverKeypair.publicKey(),
        config.networkPassphrase,
        config.homeDomain,
        config.webAuthDomain,
      );
      await deps.store.put(Buffer.from(tx.hash()).toString("hex"), account, now() + config.challengeTtlSeconds * 1000);
      res.json({ transaction, network_passphrase: config.networkPassphrase });
    } catch {
      log("auth: no se pudo preparar un reto");
      sendError(res, 500, "No pudimos preparar la entrada. Intente otra vez.", "CHALLENGE_FAILED");
    }
  });

  // 2. Mandar el reto firmado y recibir la sesión.
  routes.post("/", async (req: Request, res: Response) => {
    const config = deps.getConfig();
    if (!config) {
      sendError(res, 503, "El inicio de sesión no está disponible por ahora.", "AUTH_NOT_CONFIGURED");
      return;
    }
    const body: unknown = req.body;
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      sendError(res, 400, "La petición no es válida.", "INVALID_REQUEST");
      return;
    }
    const bad = checkFields(body as Record<string, unknown>, ["transaction"]);
    if (bad) {
      sendError(res, 400, bad.error, bad.code);
      return;
    }
    const transaction = (body as Record<string, unknown>).transaction;
    if (typeof transaction !== "string" || transaction.length === 0 || transaction.length > 8192) {
      sendError(res, 400, "La petición no es válida.", "INVALID_REQUEST");
      return;
    }

    // Primero se revisan las firmas: un intento mal firmado no gasta el reto de la persona.
    let challengeId: string;
    let account: string;
    try {
      const read = WebAuth.readChallengeTx(
        transaction,
        config.serverKeypair.publicKey(),
        config.networkPassphrase,
        config.homeDomain,
        config.webAuthDomain,
      );
      account = read.clientAccountID;
      // Cuentas de teléfono o tarjeta: la llave maestra es la que firma. Las cuentas con otros
      // firmantes o umbrales (verifyChallengeTxThreshold) quedan fuera de esta issue.
      WebAuth.verifyChallengeTxSigners(
        transaction,
        config.serverKeypair.publicKey(),
        config.networkPassphrase,
        [account],
        config.homeDomain,
        config.webAuthDomain,
      );
      challengeId = Buffer.from(read.tx.hash()).toString("hex");
    } catch {
      sendError(res, 401, "No pudimos comprobar su firma. Intente entrar otra vez.", "INVALID_CHALLENGE");
      return;
    }

    // Una sola operación: si dos peticiones llegan con el mismo reto, solo una recibe sesión.
    const owner = await deps.store.consume(challengeId);
    if (owner === null || owner !== account) {
      sendError(res, 401, "Este reto ya se usó o ya venció. Intente entrar otra vez.", "CHALLENGE_USED_OR_EXPIRED");
      return;
    }

    const iat = Math.floor(now() / 1000);
    const exp = iat + config.sessionTtlSeconds;
    const token = signSession({ iss: sessionIssuer(config), sub: account, iat, exp }, config.jwtSecret);
    res.json({ token, expires_at: exp * 1000 });
  });

  return routes;
}

/** Rutas que monta server.ts. Mientras #156 no traiga PostgreSQL, los retos viven en memoria. */
export function createDefaultAuthRoutes(log: (message: string) => void = console.warn): Router {
  log(
    "Aviso: los retos de inicio de sesión se guardan en memoria (MemoryChallengeStore). " +
      "Solo sirve para pruebas y desarrollo; en Vercel hace falta la versión PostgreSQL (#156).",
  );
  return createAuthRoutes({ store: new MemoryChallengeStore(), getConfig: () => authConfigFromEnv(), log });
}
