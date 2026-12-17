import { Router, Request, Response } from "express";
import { Keypair, StrKey, rpc } from "@stellar/stellar-sdk";
import type { RegisterLotRequest, UnsignedTransaction } from "../../core/chain/ports";
import { sendError } from "../errors";
import { MemoryStore, type RegistryStore } from "../store/registry";
import {
  ChainPrepareError,
  LotAlreadyExistsError,
  ProducerAccountNotFoundError,
  prepareRegisterLotTx,
  type SorobanRpcLike,
} from "../chain/registerLot";

// Rutas /api/chain/* (#92, #94). Ver docs/arquitectura/SERVIDOR.md.

/** Red y contrato. Deben coincidir con contracts/deployments/testnet.json (lo revisa una prueba). */
export const TESTNET = {
  networkPassphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  lotPassport: "CAPXWYKU5GESGPZ57LNRCLOVHSBGDOZQVAWC6CWIQ655RSZ2ZGZI2BO7",
} as const;

/** Registros por productora y por día si `LOT_PREPARE_MAX_PER_DAY` no está o no es válido. */
export const DEFAULT_MAX_LOTS_PER_DAY = 10;

/** Folio: prefijo del grupo y número, por ejemplo `MIEL-007`. */
const FOLIO_PATTERN = /^([A-Z]{2,10})-(\d{1,6})$/;
const HEX_SHA256 = /^[0-9a-f]{64}$/i;
const MAX_TEXT = 64;
const MAX_VOLUME_RANGE = 99;

type Logger = Pick<Console, "warn" | "error">;

export interface ChainRoutesOptions {
  store?: RegistryStore;
  /** RPC de Soroban. Si falta, se usa el de testnet. Las pruebas pasan uno falso. */
  rpc?: SorobanRpcLike;
  /** Variables de entorno; se leen en cada petición para responder 503 si falta una. */
  env?: NodeJS.ProcessEnv;
  logger?: Logger;
  now?: () => Date;
}

function isShortText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= MAX_TEXT;
}

/** Valida el cuerpo. Devuelve el pedido limpio o `null` si algo no sirve. */
export function parseRegisterLotRequest(body: unknown): RegisterLotRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  const code = b.code === undefined || b.code === null ? "" : b.code;
  if (typeof code !== "string") return null;
  const normalizedCode = code.trim().toUpperCase();
  if (normalizedCode !== "" && !FOLIO_PATTERN.test(normalizedCode)) return null;
  if (typeof b.producerAddress !== "string" || !StrKey.isValidEd25519PublicKey(b.producerAddress)) return null;
  if (!isShortText(b.location) || !isShortText(b.category) || !isShortText(b.variety)) return null;
  if (typeof b.volumeRange !== "number" || !Number.isInteger(b.volumeRange)) return null;
  if (b.volumeRange < 1 || b.volumeRange > MAX_VOLUME_RANGE) return null;
  if (typeof b.photoHashHex !== "string" || !HEX_SHA256.test(b.photoHashHex)) return null;
  return {
    code: normalizedCode,
    producerAddress: b.producerAddress,
    location: b.location.trim(),
    category: b.category.trim(),
    variety: b.variety.trim(),
    volumeRange: b.volumeRange,
    photoHashHex: b.photoHashHex.toLowerCase(),
  };
}

function maxLotsPerDay(env: NodeJS.ProcessEnv): number {
  const parsed = Number(env.LOT_PREPARE_MAX_PER_DAY);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_LOTS_PER_DAY;
}

function nextUtcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export function createChainRoutes(options: ChainRoutesOptions = {}): Router {
  const router = Router();
  const env = options.env ?? process.env;
  const logger: Logger = options.logger ?? console;
  const now = options.now ?? (() => new Date());

  let store = options.store;
  if (!store) {
    store = new MemoryStore();
    logger.warn(
      "[chain] Usando MemoryStore: cuentas, folios y límites viven en memoria. No sirve en Vercel; falta la versión PostgreSQL (#156).",
    );
  }
  const registry = store;

  let defaultRpc: SorobanRpcLike | null = null;
  const getRpc = (): SorobanRpcLike => {
    if (options.rpc) return options.rpc;
    defaultRpc ??= new rpc.Server(TESTNET.rpcUrl);
    return defaultRpc;
  };

  /**
   * POST /api/chain/lots/prepare
   * Prepara `register_lot` con la productora como cuenta fuente y SOLO la firma del certificador.
   * La productora firma el sobre en su teléfono (#91) o con su tarjeta QR (#117).
   */
  router.post("/lots/prepare", async (req: Request, res: Response) => {
    // 1) Sin la llave del certificador no se puede preparar nada: 503, sin caerse.
    const secret = env.STELLAR_CERTIFIER_SECRET;
    if (!secret) {
      return sendError(res, 503, "El registro de lotes no está disponible por ahora.", "CERTIFIER_NOT_CONFIGURED");
    }
    let certifier: Keypair;
    try {
      certifier = Keypair.fromSecret(secret);
    } catch {
      // Nunca se imprime la variable, ni una parte.
      logger.error("[chain] STELLAR_CERTIFIER_SECRET no es una llave válida.");
      return sendError(res, 503, "El registro de lotes no está disponible por ahora.", "CERTIFIER_NOT_CONFIGURED");
    }

    // 2) Datos de la petición.
    const lot = parseRegisterLotRequest(req.body);
    if (!lot) {
      return sendError(res, 400, "Faltan datos del lote o no son válidos.", "INVALID_REQUEST");
    }

    // 3) El certificador solo cofirma a cuentas dadas de alta por un grupo (#94).
    const account = await registry.getAccount(lot.producerAddress);
    if (!account || !account.active || account.role !== "artesana" || !account.groupId) {
      return sendError(res, 403, "Esta cuenta no está dada de alta.", "NOT_REGISTERED");
    }
    const group = await registry.getGroup(account.groupId);
    if (!group) {
      return sendError(res, 403, "Esta cuenta no está dada de alta.", "NOT_REGISTERED");
    }

    // 4) El folio lleva el prefijo del grupo. Un folio de otro grupo no se puede tomar.
    if (lot.code !== "") {
      const prefix = FOLIO_PATTERN.exec(lot.code)?.[1];
      if (prefix !== group.folioPrefix) {
        return sendError(res, 403, "Ese folio es de otro grupo.", "FOLIO_OTHER_GROUP");
      }
    }

    // 5) Límite de registros por productora y por día.
    const today = now();
    const resetAt = nextUtcMidnight(today);
    const dayKey = today.toISOString().slice(0, 10);
    const count = await registry.increment(`registro-lote:${lot.producerAddress}:${dayKey}`, resetAt);
    if (count > maxLotsPerDay(env)) {
      const retrySeconds = Math.max(1, Math.ceil((resetAt.getTime() - today.getTime()) / 1000));
      res.setHeader("Retry-After", String(retrySeconds));
      return sendError(res, 429, "Ya registraste muchos lotes hoy. Intenta mañana.", "DAILY_LIMIT");
    }

    // 6) Si no trae folio, el servidor asigna el siguiente del grupo en una sola operación.
    const code = lot.code !== "" ? lot.code : `${group.folioPrefix}-${String(await registry.takeNextFolio(group.id)).padStart(3, "0")}`;

    try {
      const prepared = await prepareRegisterLotTx({
        rpc: getRpc(),
        networkPassphrase: TESTNET.networkPassphrase,
        contractId: TESTNET.lotPassport,
        certifier,
        lot: {
          code,
          producerAddress: lot.producerAddress,
          location: lot.location,
          category: lot.category,
          variety: lot.variety,
          // El contrato desplegado guarda `volume_units`; con #110 pasará a ser el código del rango.
          volumeUnits: lot.volumeRange,
          photoHashHex: lot.photoHashHex,
        },
      });
      const unsigned: UnsignedTransaction = {
        xdr: prepared.xdr,
        networkPassphrase: TESTNET.networkPassphrase,
        // El teléfono arma el resumen a partir de la transacción (#97); no muestra texto del servidor.
        summary: "",
      };
      return res.json({
        ...unsigned,
        code,
        signatureExpirationLedger: prepared.signatureExpirationLedger,
        source: "testnet",
      });
    } catch (err) {
      if (err instanceof LotAlreadyExistsError) {
        return sendError(res, 409, "Ese folio ya está registrado.", "LOT_ALREADY_EXISTS");
      }
      if (err instanceof ProducerAccountNotFoundError) {
        return sendError(res, 404, "Esta cuenta todavía no existe en la red.", "ACCOUNT_NOT_FOUND");
      }
      if (err instanceof ChainPrepareError) {
        logger.error(`[chain] No se pudo preparar register_lot: ${err.reason}`);
        return sendError(res, 503, "No se pudo preparar el registro. Intenta más tarde.", "CHAIN_UNAVAILABLE");
      }
      logger.error("[chain] Error inesperado al preparar register_lot.");
      return sendError(res, 500, "Algo salió mal. Intenta más tarde.");
    }
  });

  return router;
}
