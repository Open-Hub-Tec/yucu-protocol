// Pruebas de la #157: inicio de sesión firmando un reto SEP-10, sin contraseñas.
// Se monta solo el router de src/server/routes/auth.ts en una app de prueba: no llama a Horizon
// ni a ningún servicio externo. Las llaves se generan aquí con Keypair.random().
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import express from "express";
import { Keypair, Networks, StrKey, Transaction, WebAuth } from "@stellar/stellar-sdk";
import { createAuthRoutes } from "../server/routes/auth";
import { MemoryChallengeStore } from "../server/store/challengeStore";
import {
  createRequireSession,
  issueSession,
  requireSameAccount,
  verifySession,
} from "../server/session";

const ENV_KEYS = ["AUTH_SERVER_SECRET", "AUTH_SESSION_SECRET", "AUTH_HOME_DOMAIN"] as const;
const HOME_DOMAIN = "yucu.test";
const serverKeypair = Keypair.random();
const sessionSecret = `secreto-de-prueba-${randomBytes(24).toString("hex")}`;
const artisanA = Keypair.random();
const artisanB = Keypair.random();

const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};
const savedConsole = { log: console.log, warn: console.warn, error: console.error };
const logged: string[] = [];
const responses: string[] = [];

let server: http.Server;
let base = "";
let offsetMs = 0;
const now = () => new Date(Date.now() + offsetMs);

function setTestEnv(): void {
  process.env.AUTH_SERVER_SECRET = serverKeypair.secret();
  process.env.AUTH_SESSION_SECRET = sessionSecret;
  process.env.AUTH_HOME_DOMAIN = HOME_DOMAIN;
}

before(async () => {
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  setTestEnv();
  // Logger falso: guarda todo lo que se imprime para revisar que no haya secretos.
  const capture = (...args: unknown[]) => {
    logged.push(args.map((arg) => (arg instanceof Error ? `${arg.message}\n${arg.stack}` : String(arg))).join(" "));
  };
  console.log = capture;
  console.warn = capture;
  console.error = capture;

  // Sin `express.json()` global: el router trae su propio lector de JSON (10 KB) y su manejo de errores.
  const app = express();
  app.use("/api/auth", createAuthRoutes({ store: new MemoryChallengeStore(now), now }));

  // Router de prueba con la protección que usarán las rutas de escritura del catálogo (#156).
  const owners: Record<string, string> = {
    "pieza-a": artisanA.publicKey(),
    "pieza-b": artisanB.publicKey(),
  };
  app.put(
    "/catalog/:id",
    createRequireSession({ now }),
    requireSameAccount((req) => owners[req.params.id] ?? null),
    (_req, res) => {
      res.json({ ok: true, account: res.locals.account });
    },
  );

  server = http.createServer(app).listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const { port } = server.address() as { port: number };
  base = `http://127.0.0.1:${port}`;
});

after(() => {
  console.log = savedConsole.log;
  console.warn = savedConsole.warn;
  console.error = savedConsole.error;
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  server.close();
});

async function call(path: string, init?: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}${path}`, init);
  const text = await res.text();
  responses.push(text);
  return { status: res.status, body: JSON.parse(text) as Record<string, unknown> };
}

const getChallenge = (account: string) => call(`/api/auth?account=${encodeURIComponent(account)}`);

const postAuth = (body: unknown) =>
  call("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

function signChallenge(transaction: string, ...signers: Keypair[]): string {
  const tx = new Transaction(transaction, Networks.TESTNET);
  for (const signer of signers) tx.sign(signer);
  return tx.toXDR();
}

async function challengeFor(account: Keypair): Promise<string> {
  const { status, body } = await getChallenge(account.publicKey());
  assert.equal(status, 200);
  return body.transaction as string;
}

function decodePart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

function assertErrorShape(body: Record<string, unknown>, code: string): void {
  assert.equal(typeof body.error, "string");
  assert.equal(body.code, code);
  assert.deepEqual(Object.keys(body).sort(), ["code", "error"]);
}

describe("GET /api/auth (#157)", () => {
  test("entrega un reto SEP-10 firmado por la plataforma, de 5 minutos", async () => {
    const { status, body } = await getChallenge(artisanA.publicKey());
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body).sort(), ["network_passphrase", "transaction"]);
    assert.equal(body.network_passphrase, Networks.TESTNET);
    const read = WebAuth.readChallengeTx(
      body.transaction as string,
      serverKeypair.publicKey(),
      Networks.TESTNET,
      HOME_DOMAIN,
      HOME_DOMAIN,
    );
    assert.equal(read.clientAccountID, artisanA.publicKey());
    const bounds = read.tx.timeBounds;
    assert.ok(bounds);
    assert.equal(Number(bounds.maxTime) - Number(bounds.minTime), 300);
  });

  test("con una cuenta inválida responde 400", async () => {
    const { status, body } = await getChallenge("no-es-una-cuenta");
    assert.equal(status, 400);
    assertErrorShape(body, "INVALID_ACCOUNT");
  });

  test("sin cuenta responde 400", async () => {
    const { status, body } = await call("/api/auth");
    assert.equal(status, 400);
    assertErrorShape(body, "INVALID_ACCOUNT");
  });

  test("con una cuenta de contrato (C…) responde 400", async () => {
    const contract = StrKey.encodeContract(randomBytes(32));
    const { status, body } = await getChallenge(contract);
    assert.equal(status, 400);
    assertErrorShape(body, "INVALID_ACCOUNT");
  });
});

describe("POST /api/auth (#157)", () => {
  test("un reto firmado por la cuenta correcta entrega una sesión con esa dirección", async () => {
    const signed = signChallenge(await challengeFor(artisanA), artisanA);
    const { status, body } = await postAuth({ transaction: signed });
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body).sort(), ["expires_at", "token"]);
    const token = body.token as string;
    assert.equal(verifySession(token, sessionSecret), artisanA.publicKey());

    const [header, payload] = token.split(".");
    assert.deepEqual(decodePart(header), { alg: "HS256", typ: "JWT" });
    const claims = decodePart(payload);
    assert.deepEqual(Object.keys(claims).sort(), ["exp", "iat", "sub"]);
    assert.equal(claims.sub, artisanA.publicKey());
    assert.equal((claims.exp as number) - (claims.iat as number), 15 * 60);
    assert.equal(Date.parse(body.expires_at as string), (claims.exp as number) * 1000);
  });

  test("firmado por otra llave se rechaza, y el reto sigue sirviendo para la cuenta correcta", async () => {
    const challenge = await challengeFor(artisanA);
    const wrong = await postAuth({ transaction: signChallenge(challenge, artisanB) });
    assert.equal(wrong.status, 401);
    assertErrorShape(wrong.body, "CHALLENGE_REJECTED");

    const right = await postAuth({ transaction: signChallenge(challenge, artisanA) });
    assert.equal(right.status, 200);
    assert.equal(verifySession(right.body.token as string, sessionSecret), artisanA.publicKey());
  });

  test("sin la firma de la persona se rechaza", async () => {
    const { status, body } = await postAuth({ transaction: await challengeFor(artisanA) });
    assert.equal(status, 401);
    assertErrorShape(body, "CHALLENGE_REJECTED");
  });

  test("un reto de otro servidor se rechaza", async () => {
    const foreign = WebAuth.buildChallengeTx(
      Keypair.random(),
      artisanA.publicKey(),
      HOME_DOMAIN,
      300,
      Networks.TESTNET,
      HOME_DOMAIN,
    );
    const { status, body } = await postAuth({ transaction: signChallenge(foreign, artisanA) });
    assert.equal(status, 401);
    assertErrorShape(body, "CHALLENGE_REJECTED");
  });

  test("un reto de otra red se rechaza", async () => {
    const otherNetwork = WebAuth.buildChallengeTx(
      serverKeypair,
      artisanA.publicKey(),
      HOME_DOMAIN,
      300,
      Networks.PUBLIC,
      HOME_DOMAIN,
    );
    const tx = new Transaction(otherNetwork, Networks.PUBLIC);
    tx.sign(artisanA);
    const { status, body } = await postAuth({ transaction: tx.toXDR() });
    assert.equal(status, 401);
    assertErrorShape(body, "CHALLENGE_REJECTED");
  });

  test("un reto que el servidor no entregó se rechaza aunque esté bien firmado", async () => {
    // Firmado por la llave del servidor, pero nunca pasó por GET: no está en el almacén.
    const unknown = WebAuth.buildChallengeTx(
      serverKeypair,
      artisanA.publicKey(),
      HOME_DOMAIN,
      300,
      Networks.TESTNET,
      HOME_DOMAIN,
    );
    const { status, body } = await postAuth({ transaction: signChallenge(unknown, artisanA) });
    assert.equal(status, 401);
    assertErrorShape(body, "CHALLENGE_INVALID");
  });

  test("un reto vencido se rechaza", async () => {
    const signed = signChallenge(await challengeFor(artisanA), artisanA);
    offsetMs = 5 * 60_000 + 1_000;
    try {
      const { status, body } = await postAuth({ transaction: signed });
      assert.equal(status, 401);
      assertErrorShape(body, "CHALLENGE_INVALID");
    } finally {
      offsetMs = 0;
    }
  });

  test("un reto ya usado se rechaza la segunda vez", async () => {
    const signed = signChallenge(await challengeFor(artisanA), artisanA);
    const first = await postAuth({ transaction: signed });
    assert.equal(first.status, 200);
    const second = await postAuth({ transaction: signed });
    assert.equal(second.status, 401);
    assertErrorShape(second.body, "CHALLENGE_INVALID");
  });

  test("dos envíos simultáneos del mismo reto: exactamente uno gana", async () => {
    const signed = signChallenge(await challengeFor(artisanA), artisanA);
    const results = await Promise.all([postAuth({ transaction: signed }), postAuth({ transaction: signed })]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
  });

  for (const field of ["password", "phone", "pin", "secret"]) {
    test(`un campo extra "${field}" responde 400`, async () => {
      const signed = signChallenge(await challengeFor(artisanA), artisanA);
      const { status, body } = await postAuth({ transaction: signed, [field]: "1234" });
      assert.equal(status, 400);
      assertErrorShape(body, "INVALID_REQUEST");
    });
  }

  test("un valor S… (llave secreta) responde 400", async () => {
    const signed = signChallenge(await challengeFor(artisanA), artisanA);
    const extra = await postAuth({ transaction: signed, key: Keypair.random().secret() });
    assert.equal(extra.status, 400);
    assertErrorShape(extra.body, "INVALID_REQUEST");
    const asTransaction = await postAuth({ transaction: Keypair.random().secret() });
    assert.equal(asTransaction.status, 400);
    assertErrorShape(asTransaction.body, "INVALID_REQUEST");
  });

  test("sin transacción o con JSON mal formado responde 400", async () => {
    const empty = await postAuth({});
    assert.equal(empty.status, 400);
    assertErrorShape(empty.body, "INVALID_REQUEST");
    const broken = await call("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{no es json",
    });
    assert.equal(broken.status, 400);
    assert.equal(typeof broken.body.error, "string");
  });
});

describe("Variables de entorno (#157)", () => {
  test("sin variables responde 503 en GET y POST, y el servidor sigue vivo", async () => {
    for (const key of ENV_KEYS) delete process.env[key];
    try {
      const get = await getChallenge(artisanA.publicKey());
      assert.equal(get.status, 503);
      assertErrorShape(get.body, "AUTH_UNAVAILABLE");
      const post = await postAuth({ transaction: "AAAA" });
      assert.equal(post.status, 503);
      assertErrorShape(post.body, "AUTH_UNAVAILABLE");
    } finally {
      setTestEnv();
    }
    const again = await getChallenge(artisanA.publicKey());
    assert.equal(again.status, 200);
  });

  test("con un secreto de sesión de menos de 32 caracteres responde 503", async () => {
    process.env.AUTH_SESSION_SECRET = "corto";
    try {
      const { status, body } = await getChallenge(artisanA.publicKey());
      assert.equal(status, 503);
      assertErrorShape(body, "AUTH_UNAVAILABLE");
    } finally {
      setTestEnv();
    }
  });
});

describe("Almacén de retos en memoria (#157)", () => {
  test("consume marca el reto y devuelve la dirección una sola vez", async () => {
    const store = new MemoryChallengeStore();
    const at = new Date();
    await store.save({ id: "a", address: artisanA.publicKey(), expiresAt: new Date(at.getTime() + 60_000) });
    assert.deepEqual(await store.consume("a", at), { address: artisanA.publicKey() });
    assert.equal(await store.consume("a", at), null);
    assert.equal(await store.consume("desconocido", at), null);
  });

  test("dos consume simultáneos: solo uno gana", async () => {
    const store = new MemoryChallengeStore();
    const at = new Date();
    await store.save({ id: "b", address: artisanA.publicKey(), expiresAt: new Date(at.getTime() + 60_000) });
    const results = await Promise.all([store.consume("b", at), store.consume("b", at)]);
    assert.equal(results.filter((r) => r !== null).length, 1);
  });

  test("un reto vencido no sirve y se borra", async () => {
    let clock = new Date();
    const store = new MemoryChallengeStore(() => clock);
    await store.save({ id: "c", address: artisanA.publicKey(), expiresAt: new Date(clock.getTime() + 1_000) });
    clock = new Date(clock.getTime() + 2_000);
    assert.equal(await store.consume("c", clock), null);
    assert.equal(store.size, 0);
  });
});

describe("Sesión y protección de rutas (#157)", () => {
  test("sin token responde 401", async () => {
    const { status, body } = await call("/catalog/pieza-a", { method: "PUT" });
    assert.equal(status, 401);
    assertErrorShape(body, "SESSION_REQUIRED");
  });

  test("con un token vencido responde 401", async () => {
    const old = issueSession(artisanA.publicKey(), sessionSecret, new Date(Date.now() - 16 * 60_000));
    const { status, body } = await call("/catalog/pieza-a", {
      method: "PUT",
      headers: { Authorization: `Bearer ${old.token}` },
    });
    assert.equal(status, 401);
    assertErrorShape(body, "SESSION_EXPIRED");
  });

  test("con la firma cambiada responde 401", async () => {
    const { token } = issueSession(artisanB.publicKey(), sessionSecret);
    const [header, , signature] = token.split(".");
    // Se cambia la cuenta por la de A sin volver a firmar.
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: artisanA.publicKey(), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 900 }),
    ).toString("base64url");
    const forged = `${header}.${forgedPayload}.${signature}`;
    const { status, body } = await call("/catalog/pieza-a", {
      method: "PUT",
      headers: { Authorization: `Bearer ${forged}` },
    });
    assert.equal(status, 401);
    assertErrorShape(body, "SESSION_REQUIRED");
  });

  test("verifySession rechaza otro secreto, otro algoritmo y formatos malos", () => {
    const { token } = issueSession(artisanA.publicKey(), sessionSecret);
    assert.equal(verifySession(token, sessionSecret), artisanA.publicKey());
    assert.equal(verifySession(token, `${sessionSecret}-otro`), null);
    const [, payload] = token.split(".");
    const none = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    assert.equal(verifySession(`${none}.${payload}.`, sessionSecret), null);
    assert.equal(verifySession(`${none}.${payload}.${token.split(".")[2]}`, sessionSecret), null);
    assert.equal(verifySession("no.es.jwt", sessionSecret), null);
    assert.equal(verifySession("", sessionSecret), null);
    assert.equal(verifySession(token, sessionSecret, new Date(Date.now() + 16 * 60_000)), null);
  });

  test("con la sesión de A puede escribir en lo suyo (200) y no en lo de B (403)", async () => {
    const { token } = issueSession(artisanA.publicKey(), sessionSecret);
    const own = await call("/catalog/pieza-a", { method: "PUT", headers: { Authorization: `Bearer ${token}` } });
    assert.equal(own.status, 200);
    assert.equal(own.body.account, artisanA.publicKey());
    const other = await call("/catalog/pieza-b", { method: "PUT", headers: { Authorization: `Bearer ${token}` } });
    assert.equal(other.status, 403);
    assertErrorShape(other.body, "FORBIDDEN_ACCOUNT");
  });
});

describe("Privacidad y secretos (#157)", () => {
  const SECRET_SEED = /S[A-Z2-7]{55}/g;

  function leaks(text: string): string[] {
    const found: string[] = [];
    for (const match of text.matchAll(SECRET_SEED)) {
      if (StrKey.isValidEd25519SecretSeed(match[0])) found.push("llave S…");
    }
    if (text.includes(sessionSecret)) found.push("secreto de sesión");
    if (text.includes(serverKeypair.secret())) found.push("llave del servidor");
    return found;
  }

  test("ninguna respuesta lleva una llave secreta ni el secreto de sesión", () => {
    assert.ok(responses.length > 10);
    for (const text of responses) assert.deepEqual(leaks(text), []);
  });

  test("los errores no llevan la pila ni el mensaje del SDK", () => {
    for (const text of responses) {
      assert.doesNotMatch(text, /stack|InvalidChallengeError|at .*\.js:\d+/);
    }
  });

  test("los logs no recibieron ningún secreto", () => {
    for (const line of logged) assert.deepEqual(leaks(line), []);
  });
});
