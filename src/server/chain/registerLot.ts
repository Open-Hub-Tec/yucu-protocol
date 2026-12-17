// Prepara la transacción `register_lot` de lot_passport sin la firma de la productora (#92).
//
// Patrón preparar → firmar en el teléfono → enviar (ADR-003). El servidor firma SOLO la autorización
// del nodo certificador (rol `certifier` del contrato, ADR-003 D6). La cuenta fuente es la de la
// productora: el sobre sale sin firmas y solo ella lo puede firmar en su teléfono o con su tarjeta QR.
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  StrKey,
  Transaction,
  TransactionBuilder,
  authorizeEntry,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";

/** Ledgers que vale la autorización del certificador: unos 5 minutos (5 s por ledger). */
export const CERTIFIER_AUTH_TTL_LEDGERS = 60;
/** Segundos que vale la transacción completa; coincide con la autorización. */
export const TX_TIMEOUT_SECONDS = CERTIFIER_AUTH_TTL_LEDGERS * 5;

/** Lo único del RPC que se usa. Las pruebas pasan uno falso para no llamar a la red. */
export interface SorobanRpcLike {
  getAccount(address: string): Promise<Account>;
  simulateTransaction(tx: Transaction): Promise<rpc.Api.SimulateTransactionResponse>;
}

/** Argumentos de `register_lot` tal como están en el contrato desplegado. */
export interface RegisterLotArgs {
  code: string;
  producerAddress: string;
  location: string;
  category: string;
  variety: string;
  volumeUnits: number;
  photoHashHex: string;
}

export interface PreparedRegisterLot {
  xdr: string;
  /** Último ledger en que vale la firma del certificador. */
  signatureExpirationLedger: number;
}

/** El folio ya está registrado en el contrato (`LotAlreadyExists`, #5). */
export class LotAlreadyExistsError extends Error {
  constructor() {
    super("LotAlreadyExists");
  }
}

/** La cuenta de la productora todavía no existe en la red. */
export class ProducerAccountNotFoundError extends Error {
  constructor() {
    super("ProducerAccountNotFound");
  }
}

/** La red rechazó la simulación por otra causa o no respondió. No lleva el mensaje del proveedor. */
export class ChainPrepareError extends Error {
  constructor(readonly reason: string) {
    super(`ChainPrepareError: ${reason}`);
  }
}

const CONTRACT_ERROR_LOT_ALREADY_EXISTS = /Error\(Contract, #5\)/;
const CONTRACT_ERROR_UNAUTHORIZED = /Error\(Contract, #3\)/;

function buildArgs(certifier: string, lot: RegisterLotArgs): xdr.ScVal[] {
  return [
    nativeToScVal(certifier, { type: "address" }),
    nativeToScVal(lot.code, { type: "string" }),
    nativeToScVal(lot.producerAddress, { type: "address" }),
    nativeToScVal(lot.location, { type: "string" }),
    nativeToScVal(lot.category, { type: "string" }),
    nativeToScVal(lot.variety, { type: "string" }),
    nativeToScVal(BigInt(lot.volumeUnits), { type: "u64" }),
    nativeToScVal(Buffer.from(lot.photoHashHex, "hex"), { type: "bytes" }),
  ];
}

function checkSimulation(sim: rpc.Api.SimulateTransactionResponse): rpc.Api.SimulateTransactionSuccessResponse {
  if (rpc.Api.isSimulationError(sim)) {
    if (CONTRACT_ERROR_LOT_ALREADY_EXISTS.test(sim.error)) throw new LotAlreadyExistsError();
    // El certificador de .env no es el del contrato (por ejemplo, falta redesplegar con el rol, PR #102).
    if (CONTRACT_ERROR_UNAUTHORIZED.test(sim.error)) throw new ChainPrepareError("certifier_mismatch");
    throw new ChainPrepareError("simulation_failed");
  }
  if (rpc.Api.isSimulationRestore(sim)) throw new ChainPrepareError("restore_needed");
  return sim;
}

/**
 * ¿Esta autorización es exactamente la llamada que preparamos? El certificador nunca firma otra cosa:
 * mismo contrato, misma función, mismos argumentos y sin llamadas anidadas.
 */
function isExpectedInvocation(entry: xdr.SorobanAuthorizationEntry, contractId: string, args: xdr.ScVal[]): boolean {
  const root = entry.rootInvocation;
  if (root.subInvocations.length > 0) return false;
  const fn = root.function;
  if (fn.type !== "sorobanAuthorizedFunctionTypeContractFn") return false;
  const call = fn.contractFn;
  if (Address.fromScAddress(call.contractAddress).toString() !== contractId) return false;
  if (call.functionName.toString() !== "register_lot") return false;
  return call.args.length === args.length && call.args.every((arg, i) => arg.equals(args[i]));
}

/** Firma solo la autorización del certificador. Rechaza cualquier otra que pida firma de dirección. */
async function signCertifierAuth(
  entries: xdr.SorobanAuthorizationEntry[],
  certifier: Keypair,
  contractId: string,
  args: xdr.ScVal[],
  validUntilLedger: number,
  networkPassphrase: string,
): Promise<xdr.SorobanAuthorizationEntry[]> {
  let signedCertifier = 0;
  const signed: xdr.SorobanAuthorizationEntry[] = [];
  for (const entry of entries) {
    const creds = entry.credentials;
    if (creds.type === "sorobanCredentialsSourceAccount") {
      // La de la productora: queda cubierta por su firma del sobre, en su teléfono.
      signed.push(entry);
      continue;
    }
    if (creds.type !== "sorobanCredentialsAddress") throw new ChainPrepareError("unexpected_auth");
    const address = Address.fromScAddress(creds.address.address).toString();
    if (address !== certifier.publicKey() || !isExpectedInvocation(entry, contractId, args)) {
      throw new ChainPrepareError("unexpected_auth");
    }
    signed.push(await authorizeEntry(entry, certifier, validUntilLedger, networkPassphrase));
    signedCertifier += 1;
  }
  if (signedCertifier !== 1) throw new ChainPrepareError("unexpected_auth");
  return signed;
}

/**
 * Simula, firma la autorización del certificador (vence en `CERTIFIER_AUTH_TTL_LEDGERS`) y vuelve a
 * simular con esa firma para calcular bien los recursos. Devuelve el sobre SIN firmas.
 */
export async function prepareRegisterLotTx(params: {
  rpc: SorobanRpcLike;
  networkPassphrase: string;
  contractId: string;
  certifier: Keypair;
  lot: RegisterLotArgs;
}): Promise<PreparedRegisterLot> {
  const { networkPassphrase, contractId, certifier, lot } = params;
  if (!StrKey.isValidEd25519PublicKey(lot.producerAddress)) throw new ChainPrepareError("invalid_producer");

  let sequence: string;
  try {
    sequence = (await params.rpc.getAccount(lot.producerAddress)).sequenceNumber();
  } catch (err) {
    if (err instanceof Error && /not found/i.test(err.message)) throw new ProducerAccountNotFoundError();
    throw new ChainPrepareError("rpc_unavailable");
  }

  const args = buildArgs(certifier.publicKey(), lot);
  const op = new Contract(contractId).call("register_lot", ...args);
  // Cada build sube el número de secuencia de la cuenta: se parte siempre de una copia nueva.
  const build = (operation: xdr.Operation) =>
    new TransactionBuilder(new Account(lot.producerAddress, sequence), { fee: BASE_FEE, networkPassphrase })
      .addOperation(operation)
      .setTimeout(TX_TIMEOUT_SECONDS)
      .build();

  const simulate = async (tx: Transaction) => {
    let sim: rpc.Api.SimulateTransactionResponse;
    try {
      sim = await params.rpc.simulateTransaction(tx);
    } catch {
      throw new ChainPrepareError("rpc_unavailable");
    }
    return checkSimulation(sim);
  };

  // 1) Simulación en modo de grabación: el RPC dice qué autorizaciones hacen falta.
  const draft = build(op);
  const first = await simulate(draft);
  const validUntilLedger = first.latestLedger + CERTIFIER_AUTH_TTL_LEDGERS;
  const auth = await signCertifierAuth(
    first.result?.auth ?? [],
    certifier,
    contractId,
    args,
    validUntilLedger,
    networkPassphrase,
  );

  // 2) Misma llamada con la autorización ya firmada; se vuelve a simular para los recursos.
  const invoke = draft.operations[0] as Operation.InvokeHostFunction;
  const signedTx = build(Operation.invokeHostFunction({ func: invoke.func, auth }));
  const second = await simulate(signedTx);
  const assembled = rpc.assembleTransaction(signedTx, second).build();

  if (assembled.source !== lot.producerAddress || assembled.signatures.length !== 0) {
    throw new ChainPrepareError("unexpected_envelope");
  }
  return { xdr: assembled.toXDR(), signatureExpirationLedger: validUntilLedger };
}
