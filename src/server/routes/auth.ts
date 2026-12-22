/**
 * Inicio de sesión firmando un reto SEP-10, sin contraseñas (#157).
 *
 * GET  /api/auth?account=G…   → { transaction, network_passphrase }
 * POST /api/auth { transaction } → { token, expires_at }
 *
 * El servidor firma el reto con la llave de la PLATAFORMA (AUTH_SERVER_SECRET),
 * nunca con la de una persona. La persona lo firma en su teléfono y el
 * servidor comprueba las dos firmas ANTES de gastar el reto: así un intento
 * mal firmado no le gasta el reto a nadie. La única entrada aceptada es la
 * transacción firmada: nunca contraseña, teléfono, PIN ni llave secreta.
 *
 * El dominio sale de AUTH_HOME_DOMAIN y no del encabezado `Host`, que lo
 * controla quien llama. Si falta una variable, responde 503 sin tumbar el
 * servidor. Ver docs/arquitectura/SERVIDOR.md.
 */
import express, { Router, type NextFunction, type Request, type Response } from "express";
import { Keypair, Networks, StrKey, TransactionBuilder, WebAuth } from "@stellar/stellar-sdk";
import { sendError } from "../errors";
import { issueSession, sessionSecretFromEnv } from "../session";
import {
  MemoryChallengeStore,
  warnMemoryChallengeStore,
  type ChallengeStore,
} from "../store/challengeStore";

/** Vida del reto: 5 minutos (el valor por defecto de SEP-10). */
export const CHALLENGE_TTL_SECONDS = 300;
/** Red de los retos. Todo el proyecto está en testnet. */
export const AUTH_NETWORK_PASSPHRASE = Networks.TESTNET;
/** Un reto firmado pesa menos de 1 KB; más que esto no es un reto. */
const MAX_TRANSACTION_LENGTH = 4096;

interface AuthConfig {
  serverKeypair: Keypair;
  sessionSecret: string;
  homeDomain: string;
}

/** Lee la configuración del entorno en cada petición. `null` si falta algo. */
function readAuthConfig(env: NodeJS.ProcessEnv): AuthConfig | null {
  const serverSecret = env.AUTH_SERVER_SECRET;
  const sessionSecret = sessionSecretFromEnv(env);
  const homeDomain = env.AUTH_HOME_DOMAIN?.trim();
  if (!serverSecret || !StrKey.isValidEd25519SecretSeed(serverSecret)) return null;
  if (!sessionSecret) return null;
  if (!homeDomain || !/^[A-Za-z0-9.-]+(:\d+)?$/.test(homeDomain)) return null;
  return { serverKeypair: Keypair.fromSecret(serverSecret), sessionSecret, homeDomain };
}

function unavailable(res: Response): Response {
  return sendError(res, 503, "El inicio de sesión no está disponible por ahora.", "AUTH_UNAVAILABLE");
}

function challengeRejected(res: Response): Response {
  return sendError(res, 401, "No se pudo comprobar la firma. Vuelve a intentarlo.", "CHALLENGE_REJECTED");
}

export interface AuthRoutesOptions {
  /** Almacén de retos. Por defecto, en memoria (y el servidor lo avisa una vez). */
  store?: ChallengeStore;
  /** Reloj del servidor. En pruebas se inyecta uno falso. */
  now?: () => Date;
  /** Variables de entorno. Por defecto, `process.env`. */
  env?: NodeJS.ProcessEnv;
}

export function createAuthRoutes(options: AuthRoutesOptions = {}): Router {
  const now = options.now ?? (() => new Date());
  const env = options.env ?? process.env;
  let store = options.store;
  if (!store) {
    store = new MemoryChallengeStore(now);
    warnMemoryChallengeStore();
  }
  const challenges: ChallengeStore = store;
  const router = Router();
  router.use(express.json({ limit: "10kb" }));

  router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const config = readAuthConfig(env);
      if (!config) return unavailable(res);

      const account = req.query.account;
      // Solo cuentas G…; las cuentas de contrato (C…, SEP-45) no están en el alcance.
      if (typeof account !== "string" || !StrKey.isValidEd25519PublicKey(account)) {
        return sendError(res, 400, "La cuenta no es válida.", "INVALID_ACCOUNT");
      }

      const transaction = WebAuth.buildChallengeTx(
        config.serverKeypair,
        account,
        config.homeDomain,
        CHALLENGE_TTL_SECONDS,
        AUTH_NETWORK_PASSPHRASE,
        config.homeDomain,
      );
      // El hash no cambia cuando la persona agrega su firma: sirve de ID del reto.
      const id = Buffer.from(TransactionBuilder.fromXDR(transaction, AUTH_NETWORK_PASSPHRASE).hash()).toString("hex");
      await challenges.save({
        id,
        address: account,
        expiresAt: new Date(now().getTime() + CHALLENGE_TTL_SECONDS * 1000),
      });
      return res.json({ transaction, network_passphrase: AUTH_NETWORK_PASSPHRASE });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const config = readAuthConfig(env);
      if (!config) return unavailable(res);

      // La única entrada es `transaction`. Cualquier otro campo (contraseña,
      // teléfono, PIN, llave secreta…) se rechaza sin leerlo.
      const body: unknown = req.body;
      const isObject = typeof body === "object" && body !== null && !Array.isArray(body);
      const keys = isObject ? Object.keys(body) : [];
      const transaction = isObject ? (body as Record<string, unknown>).transaction : undefined;
      if (
        keys.length !== 1 ||
        typeof transaction !== "string" ||
        transaction.length === 0 ||
        transaction.length > MAX_TRANSACTION_LENGTH ||
        StrKey.isValidEd25519SecretSeed(transaction.trim())
      ) {
        return sendError(res, 400, "Solo se acepta el reto firmado.", "INVALID_REQUEST");
      }

      const serverAccount = config.serverKeypair.publicKey();
      let clientAccount: string;
      let id: string;
      try {
        // Forma, red, dominio y firma del servidor.
        const read = WebAuth.readChallengeTx(
          transaction,
          serverAccount,
          AUTH_NETWORK_PASSPHRASE,
          config.homeDomain,
          config.homeDomain,
        );
        clientAccount = read.clientAccountID;
        if (!StrKey.isValidEd25519PublicKey(clientAccount)) return challengeRejected(res);
        // Firmó ESA cuenta, con su llave maestra (sin consultar Horizon).
        WebAuth.verifyChallengeTxSigners(
          transaction,
          serverAccount,
          AUTH_NETWORK_PASSPHRASE,
          [clientAccount],
          config.homeDomain,
          config.homeDomain,
        );
        id = Buffer.from(read.tx.hash()).toString("hex");
      } catch {
        // Nunca se devuelve el mensaje del SDK.
        return challengeRejected(res);
      }

      // Solo después de comprobar las firmas se gasta el reto. El SDK tolera
      // unos minutos de gracia en el tiempo; el vencimiento exacto lo pone el almacén.
      const consumed = await challenges.consume(id, now());
      if (!consumed || consumed.address !== clientAccount) {
        return sendError(res, 401, "Este reto ya no sirve. Pide uno nuevo.", "CHALLENGE_INVALID");
      }

      const session = issueSession(consumed.address, config.sessionSecret, now());
      return res.json({ token: session.token, expires_at: session.expiresAt.toISOString() });
    } catch (error) {
      return next(error);
    }
  });

  // Errores del cuerpo (JSON mal formado, demasiado grande) y cualquier otro:
  // misma forma `{ error, code }`, sin la pila ni datos de la petición.
  router.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    const status = (error as { status?: unknown } | null)?.status;
    if (status === 413) return sendError(res, 413, "La petición es demasiado grande.", "PAYLOAD_TOO_LARGE");
    if (typeof status === "number" && status >= 400 && status < 500) {
      return sendError(res, 400, "Solo se acepta el reto firmado.", "INVALID_REQUEST");
    }
    return sendError(res, 500, "Algo salió mal. Inténtalo más tarde.", "INTERNAL_ERROR");
  });

  return router;
}

/** Rutas de /api/auth con el almacén en memoria hasta que exista #156. */
export const authRoutes: Router = createAuthRoutes();
