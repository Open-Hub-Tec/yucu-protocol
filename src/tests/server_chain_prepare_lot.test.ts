// Pruebas de la #92: POST /api/chain/lots/prepare prepara register_lot sin la firma de la productora.
// Se monta solo el router de src/server/routes/chain.ts con un RPC falso y el MemoryStore: no llama a la red.
// El RPC falso devuelve autorizaciones en XDR real, así que la firma y el armado usan el SDK de verdad.
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import {
  Account,
  Address,
  Keypair,
  Operation,
  SorobanDataBuilder,
  Transaction,
  TransactionBuilder,
  buildAuthorizationEntryPreimage,
  checkAuthEntryReadiness,
  hash,
  inspectAuthEntry,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { createChainRoutes, TESTNET } from "../server/routes/chain";
import { MemoryStore } from "../server/store/registry";
import { CERTIFIER_AUTH_TTL_LEDGERS, type SorobanRpcLike } from "../server/chain/registerLot";

const LATEST_LEDGER = 1_000_000;
// Llaves de prueba generadas al correr: ninguna se escribe en el código.
const certifier = Keypair.random();
const producer = Keypair.random().publicKey();
const otherProducer = Keypair.random().publicKey();
const unregistered = Keypair.random().publicKey();
const inactive = Keypair.random().publicKey();
const notOnNetwork = Keypair.random().publicKey();

/** RPC falso: imita la simulación de register_lot en lot_passport. */
class FakeRpc implements SorobanRpcLike {
  /** Folios que el contrato ya tiene. */
  readonly existing = new Set<string>();
  /** Si es true, la simulación pide firmar una llamada distinta a la preparada. */
  tamperAuth = false;
  simulations = 0;

  async getAccount(address: string): Promise<Account> {
    if (address === notOnNetwork) throw new Error(`Account not found: ${address}`);
    return new Account(address, "4242");
  }

  async simulateTransaction(tx: Transaction): Promise<rpc.Api.SimulateTransactionResponse> {
    this.simulations += 1;
    const op = tx.operations[0] as Operation.InvokeHostFunction;
    if (op.func.type !== "hostFunctionTypeInvokeContract") throw new Error("se esperaba una llamada a contrato");
    const call = op.func.invokeContract;
    const codeArg = call.args[1];
    const code = codeArg.type === "scvString" ? codeArg.str.toString() : "";
    const base = { id: "1", latestLedger: LATEST_LEDGER, events: [], _parsed: true };
    if (this.existing.has(code)) {
      return { ...base, error: "HostError: Error(Contract, #5)" } as rpc.Api.SimulateTransactionErrorResponse;
    }

    let auth: xdr.SorobanAuthorizationEntry[] = [];
    if (op.auth === undefined || op.auth.length === 0) {
      // Modo de grabación: el certificador (dirección) y la productora (cuenta fuente).
      const args = this.tamperAuth
        ? call.args.map((a, i) => (i === 1 ? nativeToScVal("OTRO-999", { type: "string" }) : a))
        : call.args;
      const invocation = invocationFor(call.contractAddress, args);
      auth = [
        new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
            new xdr.SorobanAddressCredentials({
              address: new Address(certifier.publicKey()).toScAddress(),
              nonce: 77n,
              signatureExpirationLedger: 0,
              signature: xdr.ScVal.scvVoid(),
            }),
          ),
          rootInvocation: invocation,
        }),
        new xdr.SorobanAuthorizationEntry({
          credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
          rootInvocation: invocation,
        }),
      ];
    }
    return {
      ...base,
      transactionData: new SorobanDataBuilder(),
      minResourceFee: "12345",
      result: { auth, retval: xdr.ScVal.scvVoid() },
    } as rpc.Api.SimulateTransactionSuccessResponse;
  }
}

function invocationFor(contractAddress: xdr.ScAddress, args: xdr.ScVal[]): xdr.SorobanAuthorizedInvocation {
  return new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
      new xdr.InvokeContractArgs({ contractAddress, functionName: "register_lot", args }),
    ),
    subInvocations: [],
  });
}

const logs: string[] = [];
const fakeLogger = {
  warn: (...args: unknown[]) => void logs.push(args.map(String).join(" ")),
  error: (...args: unknown[]) => void logs.push(args.map(String).join(" ")),
};

let store: MemoryStore;
let fakeRpc: FakeRpc;
let env: NodeJS.ProcessEnv;
let server: http.Server;
let base = "";
const responses: string[] = [];

before(async () => {
  const app = express();
  app.use(express.json());
  // El router se crea en cada prueba (beforeEach) para empezar con almacén y RPC limpios.
  app.use("/api/chain", (req, res, next) => current(req, res, next));
  server = http.createServer(app).listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const { port } = server.address() as { port: number };
  base = `http://127.0.0.1:${port}/api/chain`;
});

after(() => {
  server.close();
});

let current: express.Router;

beforeEach(async () => {
  store = new MemoryStore();
  await store.addGroup({ id: "g-miel", folioPrefix: "MIEL" });
  await store.addGroup({ id: "g-tex", folioPrefix: "TEX" });
  await store.addAccount({ address: producer, role: "artesana", groupId: "g-miel", active: true });
  await store.addAccount({ address: otherProducer, role: "artesana", groupId: "g-tex", active: true });
  await store.addAccount({ address: inactive, role: "artesana", groupId: "g-miel", active: false });
  await store.addAccount({ address: notOnNetwork, role: "artesana", groupId: "g-miel", active: true });
  fakeRpc = new FakeRpc();
  env = { STELLAR_CERTIFIER_SECRET: certifier.secret() };
  current = createChainRoutes({ store, rpc: fakeRpc, env, logger: fakeLogger });
});

const lotBody = (overrides: Record<string, unknown> = {}) => ({
  code: "",
  producerAddress: producer,
  location: "Tlaxiaco",
  category: "Miel de abeja",
  variety: "Multiflora",
  volumeRange: 1,
  photoHashHex: "ab".repeat(32),
  ...overrides,
});

async function prepare(body: unknown) {
  const res = await fetch(`${base}/lots/prepare`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  responses.push(text);
  return { status: res.status, headers: res.headers, body: JSON.parse(text) as Record<string, unknown> };
}

function authEntries(envelopeXdr: string): xdr.SorobanAuthorizationEntry[] {
  const tx = TransactionBuilder.fromXDR(envelopeXdr, TESTNET.networkPassphrase) as Transaction;
  return (tx.operations[0] as Operation.InvokeHostFunction).auth ?? [];
}

function certifierEntry(envelopeXdr: string): xdr.SorobanAuthorizationEntry {
  const entry = authEntries(envelopeXdr).find((e) => e.credentials.type === "sorobanCredentialsAddress");
  assert.ok(entry, "falta la autorización del certificador");
  return entry;
}

/** ¿La firma del certificador vale para esta autorización y este vencimiento? */
function certifierSignatureValid(entry: xdr.SorobanAuthorizationEntry, validUntil: number): boolean {
  const creds = entry.credentials;
  if (creds.type !== "sorobanCredentialsAddress") return false;
  const sigVec = creds.address.signature;
  if (sigVec.type !== "scvVec" || !sigVec.vec || sigVec.vec.length !== 1) return false;
  const sigMap = sigVec.vec[0];
  if (sigMap.type !== "scvMap" || !sigMap.map) return false;
  const sigVal = sigMap.map.find((m) => m.key.type === "scvSymbol" && m.key.sym.toString() === "signature")?.val;
  if (!sigVal || sigVal.type !== "scvBytes") return false;
  const preimage = buildAuthorizationEntryPreimage(entry, validUntil, TESTNET.networkPassphrase);
  return certifier.verify(hash(preimage.toXDR()), sigVal.bytes.toBytes());
}

/** La misma autorización, pero firmada para otro folio. */
function withOtherCode(entry: xdr.SorobanAuthorizationEntry, code: string): xdr.SorobanAuthorizationEntry {
  const fn = entry.rootInvocation.function;
  assert.equal(fn.type, "sorobanAuthorizedFunctionTypeContractFn");
  if (fn.type !== "sorobanAuthorizedFunctionTypeContractFn") throw new Error("no es llamada a contrato");
  const args = fn.contractFn.args.map((a, i) => (i === 1 ? nativeToScVal(code, { type: "string" }) : a));
  return new xdr.SorobanAuthorizationEntry({
    credentials: entry.credentials,
    rootInvocation: invocationFor(fn.contractFn.contractAddress, args),
  });
}

describe("Configuración de la red (#92)", () => {
  test("el contrato y la red coinciden con contracts/deployments/testnet.json", () => {
    const file = path.join(process.cwd(), "contracts", "deployments", "testnet.json");
    const deployments = JSON.parse(fs.readFileSync(file, "utf-8"));
    assert.equal(TESTNET.lotPassport, deployments.contracts.lotPassport);
    assert.equal(TESTNET.networkPassphrase, deployments.networkPassphrase);
    assert.equal(TESTNET.rpcUrl, deployments.rpcUrl);
  });
});

describe("POST /api/chain/lots/prepare (#92)", () => {
  test("prepara el registro: la productora es la cuenta fuente y su firma sigue faltando", async () => {
    const res = await prepare(lotBody());
    assert.equal(res.status, 200);
    assert.equal(res.body.source, "testnet");
    assert.equal(res.body.code, "MIEL-001");
    assert.equal(res.body.networkPassphrase, TESTNET.networkPassphrase);
    assert.equal(res.body.summary, "", "el resumen lo arma el teléfono (#97)");

    const tx = TransactionBuilder.fromXDR(res.body.xdr as string, TESTNET.networkPassphrase) as Transaction;
    assert.equal(tx.source, producer);
    assert.equal(tx.signatures.length, 0, "el sobre sale sin firmas: solo la productora lo firma");

    const entries = authEntries(res.body.xdr as string);
    // Equivalente a needsNonInvokerSigningBy(): la única autorización sin firmar es la de la cuenta
    // fuente (la productora), que se cubre con su firma del sobre.
    const pending = entries.filter((e) => !inspectAuthEntry(e).signed);
    assert.equal(pending.length, 1);
    assert.equal(inspectAuthEntry(pending[0]).credentialType, "sourceAccount");

    const info = inspectAuthEntry(certifierEntry(res.body.xdr as string));
    assert.equal(info.address, certifier.publicKey());
    assert.equal(info.signed, true);
  });

  test("la firma del certificador vence en el ledger actual + 60", async () => {
    const res = await prepare(lotBody());
    const validUntil = LATEST_LEDGER + CERTIFIER_AUTH_TTL_LEDGERS;
    assert.equal(res.body.signatureExpirationLedger, validUntil);
    const entry = certifierEntry(res.body.xdr as string);
    assert.equal(inspectAuthEntry(entry).signatureExpirationLedger, validUntil);
    assert.equal(checkAuthEntryReadiness(entry, LATEST_LEDGER + 1).expired, false);
    // Al llegar al ledger de vencimiento (unos 5 minutos después), la autorización ya no sirve.
    assert.equal(checkAuthEntryReadiness(entry, validUntil).expired, true);
  });

  test("la firma del certificador queda atada a los argumentos y al vencimiento exactos", async () => {
    const res = await prepare(lotBody());
    const validUntil = LATEST_LEDGER + CERTIFIER_AUTH_TTL_LEDGERS;
    const entry = certifierEntry(res.body.xdr as string);
    assert.equal(certifierSignatureValid(entry, validUntil), true);
    // Alargar el vencimiento invalida la firma.
    assert.equal(certifierSignatureValid(entry, validUntil + 1000), false);
    // Cambiar un argumento (otro folio) también.
    const tampered = withOtherCode(entry, "MIEL-999");
    assert.equal(certifierSignatureValid(tampered, validUntil), false);
  });

  test("dos registros al mismo tiempo del mismo grupo reciben folios distintos", async () => {
    const [a, b] = await Promise.all([prepare(lotBody()), prepare(lotBody())]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.notEqual(a.body.code, b.body.code);
    assert.deepEqual([a.body.code, b.body.code].sort(), ["MIEL-001", "MIEL-002"]);
  });

  test("acepta un folio con el prefijo de su propio grupo", async () => {
    const res = await prepare(lotBody({ code: "miel-010" }));
    assert.equal(res.status, 200);
    assert.equal(res.body.code, "MIEL-010");
  });

  test("sin STELLAR_CERTIFIER_SECRET responde 503 sin caerse", async () => {
    delete env.STELLAR_CERTIFIER_SECRET;
    const res = await prepare(lotBody());
    assert.equal(res.status, 503);
    assert.equal(res.body.code, "CERTIFIER_NOT_CONFIGURED");
    assert.equal(fakeRpc.simulations, 0);
  });

  test("con una llave inválida responde 503 y no la imprime", async () => {
    env.STELLAR_CERTIFIER_SECRET = "no-es-una-llave-valida";
    const res = await prepare(lotBody());
    assert.equal(res.status, 503);
    assert.ok(!logs.some((l) => l.includes("no-es-una-llave-valida")));
    assert.ok(!JSON.stringify(res.body).includes("no-es-una-llave-valida"));
  });

  test("datos inválidos responden 400", async () => {
    for (const body of [
      lotBody({ producerAddress: "Juana" }),
      lotBody({ photoHashHex: "123" }),
      lotBody({ volumeRange: 1.5 }),
      lotBody({ location: "" }),
      lotBody({ code: "MIEL001" }),
      lotBody({ amount: 100, volumeRange: "1" }),
    ]) {
      const res = await prepare(body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.body.code, "INVALID_REQUEST");
    }
  });

  test("una cuenta que no está dada de alta recibe 403 y no se firma nada", async () => {
    const res = await prepare(lotBody({ producerAddress: unregistered }));
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_REGISTERED");
    assert.equal(fakeRpc.simulations, 0);
  });

  test("una cuenta dada de baja recibe 403", async () => {
    const res = await prepare(lotBody({ producerAddress: inactive }));
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_REGISTERED");
  });

  test("un folio de otro grupo recibe 403", async () => {
    const res = await prepare(lotBody({ code: "TEX-001" }));
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "FOLIO_OTHER_GROUP");
    assert.equal(fakeRpc.simulations, 0);
    // La artesana del otro grupo sí puede usar su prefijo.
    const ok = await prepare(lotBody({ producerAddress: otherProducer, code: "TEX-001" }));
    assert.equal(ok.status, 200);
  });

  test("un folio que ya existe responde 409 (LotAlreadyExists)", async () => {
    fakeRpc.existing.add("MIEL-005");
    const res = await prepare(lotBody({ code: "MIEL-005" }));
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "LOT_ALREADY_EXISTS");
  });

  test("pasar el límite diario responde 429 con Retry-After", async () => {
    env.LOT_PREPARE_MAX_PER_DAY = "2";
    assert.equal((await prepare(lotBody())).status, 200);
    assert.equal((await prepare(lotBody())).status, 200);
    const res = await prepare(lotBody());
    assert.equal(res.status, 429);
    assert.equal(res.body.code, "DAILY_LIMIT");
    assert.ok(Number(res.headers.get("Retry-After")) > 0);
    // El límite es por productora: otra cuenta sigue pudiendo.
    assert.equal((await prepare(lotBody({ producerAddress: otherProducer }))).status, 200);
  });

  test("si la cuenta no existe en la red responde 404", async () => {
    const res = await prepare(lotBody({ producerAddress: notOnNetwork }));
    assert.equal(res.status, 404);
    assert.equal(res.body.code, "ACCOUNT_NOT_FOUND");
  });

  test("si la simulación pide firmar otra llamada, el certificador no firma", async () => {
    fakeRpc.tamperAuth = true;
    const res = await prepare(lotBody());
    assert.equal(res.status, 503);
    assert.equal(res.body.code, "CHAIN_UNAVAILABLE");
    assert.equal(res.body.xdr, undefined);
  });

  test("la llave del certificador no aparece en logs ni en respuestas", () => {
    const secret = certifier.secret();
    assert.ok(responses.length > 0);
    assert.ok(!responses.some((r) => r.includes(secret)));
    assert.ok(!logs.some((l) => l.includes(secret)));
  });
});
