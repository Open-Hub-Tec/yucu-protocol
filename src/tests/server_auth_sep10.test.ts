// Pruebas de la #157: inicio de sesión SEP-10 sin contraseñas.
// Se monta el router de src/server/routes/auth.ts en una app de prueba, con el almacén en memoria.
// No llama a Stellar ni a ningún servicio externo. Las llaves se generan al vuelo y no se guardan.
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import express, { Request, Response } from "express";
import { Keypair, Networks, TransactionBuilder, WebAuth } from "@stellar/stellar-sdk";
import { createAuthRoutes } from "../server/routes/auth";
import { authConfigFromEnv, type AuthConfig } from "../server/auth/config";
import { requireOwnAddress, requireSession, sessionOf } from "../server/auth/session";
import { MemoryChallengeStore } from "../server/store/challengeStore";

const serverKeypair = Keypair.random();
const jwtSecret = randomBytes(32).toString("hex");
const config: AuthConfig = {
  serverKeypair,
  jwtSecret,
  homeDomain: "yucu.test",
  webAuthDomain: "yucu.test",
  networkPassphrase: Networks.TESTNET,
  challengeTtlSeconds: 300,
  sessionTtlSeconds: 1800,
};

let offsetMs = 0;
const now = () => Date.now() + offsetMs;
let configured = true;
const logs: string[] = [];

// Catálogo de prueba: así se protegerán las rutas de escritura de #156 cuando existan.
const catalog = new Map<string, string[]>();

let server: http.Server;
let base = "";

before(async () => {
  const app = express();
  app.use(express.json());
  app.use(
    "/api/auth",
    createAuthRoutes({
      store: new MemoryChallengeStore(now),
      getConfig: () => (configured ? config : null),
      now,
      log: (m) => logs.push(m),
    }),
  );
  const getConfig = () => (configured ? config : null);
  app.put(
    "/api/catalog/:address",
    requireSession(getConfig, now),
    requireOwnAddress("address"),
    (req: Request, res: Response) => {
      catalog.set(req.params.address, req.body.items);
      res.json({ ok: true, owner: sessionOf(res)?.address });
    },
  );
  server = http.createServer(app).listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const { port } = server.address() as { port: number };
  base = `http://127.0.0.1:${port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  offsetMs = 0;
  configured = true;
});

async function getChallenge(account: string): Promise<string> {
  const res = await fetch(`${base}/api/auth?account=${account}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.network_passphrase, Networks.TESTNET);
  return body.transaction;
}

function sign(xdr: string, ...keys: Keypair[]): string {
  const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  for (const k of keys) tx.sign(k);
  return tx.toXDR();
}

const postAuth = (body: unknown) =>
  fetch(`${base}/api/auth`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function claimsOf(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
}

async function signIn(kp: Keypair): Promise<string> {
  const res = await postAuth({ transaction: sign(await getChallenge(kp.publicKey()), kp) });
  assert.equal(res.status, 200);
  return (await res.json()).token;
}

describe("GET /api/auth: pedir el reto (#157)", () => {
  test("devuelve un reto SEP-10 firmado por la plataforma para esa cuenta", async () => {
    const artisan = Keypair.random();
    const xdr = await getChallenge(artisan.publicKey());
    const read = WebAuth.readChallengeTx(xdr, serverKeypair.publicKey(), Networks.TESTNET, "yucu.test", "yucu.test");
    assert.equal(read.clientAccountID, artisan.publicKey());
    assert.equal(read.tx.sequence, "0");
  });

  test("rechaza una cuenta inválida con 400", async () => {
    const res = await fetch(`${base}/api/auth?account=GNOVALIDA`);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).code, "INVALID_ACCOUNT");
  });

  test("sin variables de entorno responde 503 y no se cae", async () => {
    configured = false;
    const res = await fetch(`${base}/api/auth?account=${Keypair.random().publicKey()}`);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).code, "AUTH_NOT_CONFIGURED");
  });
});

describe("POST /api/auth: entregar el reto firmado (#157)", () => {
  test("un reto firmado por la llave correcta da una sesión con esa dirección y nada más", async () => {
    const artisan = Keypair.random();
    const res = await postAuth({ transaction: sign(await getChallenge(artisan.publicKey()), artisan) });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(typeof body.token, "string");
    const claims = claimsOf(body.token);
    assert.equal(claims.sub, artisan.publicKey());
    assert.deepEqual(Object.keys(claims).sort(), ["exp", "iat", "iss", "sub"]);
    assert.equal((claims.exp as number) - (claims.iat as number), 1800);
    assert.equal(body.expires_at, (claims.exp as number) * 1000);
  });

  test("un reto firmado por otra llave se rechaza", async () => {
    const artisan = Keypair.random();
    const intruder = Keypair.random();
    const res = await postAuth({ transaction: sign(await getChallenge(artisan.publicKey()), intruder) });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.code, "INVALID_CHALLENGE");
    assert.equal(body.token, undefined);
  });

  test("un reto sin la firma de la persona se rechaza", async () => {
    const artisan = Keypair.random();
    const res = await postAuth({ transaction: await getChallenge(artisan.publicKey()) });
    assert.equal(res.status, 401);
  });

  test("un reto que no firmó la plataforma se rechaza", async () => {
    const artisan = Keypair.random();
    const fakeServer = Keypair.random();
    const forged = WebAuth.buildChallengeTx(fakeServer, artisan.publicKey(), "yucu.test", 300, Networks.TESTNET, "yucu.test");
    const res = await postAuth({ transaction: sign(forged, artisan) });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, "INVALID_CHALLENGE");
  });

  test("un reto ya usado se rechaza", async () => {
    const artisan = Keypair.random();
    const signed = sign(await getChallenge(artisan.publicKey()), artisan);
    assert.equal((await postAuth({ transaction: signed })).status, 200);
    const again = await postAuth({ transaction: signed });
    assert.equal(again.status, 401);
    assert.equal((await again.json()).code, "CHALLENGE_USED_OR_EXPIRED");
  });

  test("un reto vencido se rechaza", async () => {
    const artisan = Keypair.random();
    const signed = sign(await getChallenge(artisan.publicKey()), artisan);
    offsetMs = 301 * 1000;
    const res = await postAuth({ transaction: signed });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, "CHALLENGE_USED_OR_EXPIRED");
  });

  test("dos peticiones al mismo tiempo con el mismo reto: solo una recibe sesión", async () => {
    const artisan = Keypair.random();
    const signed = sign(await getChallenge(artisan.publicKey()), artisan);
    const results = await Promise.all([postAuth({ transaction: signed }), postAuth({ transaction: signed })]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
  });

  test("un reto que el servidor nunca entregó (o que otra copia perdió) se rechaza", async () => {
    const artisan = Keypair.random();
    const notStored = WebAuth.buildChallengeTx(serverKeypair, artisan.publicKey(), "yucu.test", 300, Networks.TESTNET, "yucu.test");
    const res = await postAuth({ transaction: sign(notStored, artisan) });
    assert.equal(res.status, 401);
  });

  test("sin transacción responde 400", async () => {
    const res = await postAuth({});
    assert.equal(res.status, 400);
  });
});

describe("Ninguna ruta pide ni acepta contraseña, teléfono ni llave secreta (#157)", () => {
  test("POST rechaza contraseña, teléfono o llave aunque el reto sea válido", async () => {
    for (const extra of [{ password: "x" }, { phone: "0000000000" }, { secret: Keypair.random().secret() }, { pin: "1234" }]) {
      const artisan = Keypair.random();
      const signed = sign(await getChallenge(artisan.publicKey()), artisan);
      const res = await postAuth({ transaction: signed, ...extra });
      assert.equal(res.status, 400, JSON.stringify(Object.keys(extra)));
      const body = await res.json();
      assert.equal(body.code, "FORBIDDEN_FIELD");
      assert.equal(body.token, undefined);
    }
  });

  test("GET rechaza una llave secreta en lugar de la dirección", async () => {
    const res = await fetch(`${base}/api/auth?account=${Keypair.random().secret()}`);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).code, "FORBIDDEN_FIELD");
  });

  test("GET rechaza contraseña o teléfono", async () => {
    const account = Keypair.random().publicKey();
    for (const q of ["password=x", "telefono=0000000000"]) {
      const res = await fetch(`${base}/api/auth?account=${account}&${q}`);
      assert.equal(res.status, 400);
      assert.equal((await res.json()).code, "FORBIDDEN_FIELD");
    }
  });

  test("GET rechaza campos desconocidos", async () => {
    const res = await fetch(`${base}/api/auth?account=${Keypair.random().publicKey()}&otro=1`);
    assert.equal(res.status, 400);
  });
});

describe("Escritura con sesión: cada artesana solo cambia su catálogo (#157 → #156)", () => {
  test("con su propia sesión puede cambiar su catálogo", async () => {
    const artisan = Keypair.random();
    const token = await signIn(artisan);
    const res = await fetch(`${base}/api/catalog/${artisan.publicKey()}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ items: ["rebozo"] }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(catalog.get(artisan.publicKey()), ["rebozo"]);
  });

  test("con la sesión de una artesana no puede cambiar el catálogo de otra (403)", async () => {
    const mine = Keypair.random();
    const other = Keypair.random();
    catalog.set(other.publicKey(), ["original"]);
    const token = await signIn(mine);
    const res = await fetch(`${base}/api/catalog/${other.publicKey()}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ items: ["cambiado"] }),
    });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, "NOT_OWNER");
    assert.deepEqual(catalog.get(other.publicKey()), ["original"]);
  });

  test("sin sesión responde 401", async () => {
    const res = await fetch(`${base}/api/catalog/${Keypair.random().publicKey()}`, { method: "PUT" });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).code, "SESSION_REQUIRED");
  });

  test("una sesión alterada para decir otra dirección responde 401", async () => {
    const mine = Keypair.random();
    const other = Keypair.random();
    const [h, p, s] = (await signIn(mine)).split(".");
    const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    claims.sub = other.publicKey();
    const tampered = `${h}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${s}`;
    const res = await fetch(`${base}/api/catalog/${other.publicKey()}`, { method: "PUT", headers: { Authorization: `Bearer ${tampered}` } });
    assert.equal(res.status, 401);
  });

  test("una sesión con alg none responde 401", async () => {
    const other = Keypair.random();
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ iss: "https://yucu.test/api/auth", sub: other.publicKey(), iat: 0, exp: 9999999999 })).toString("base64url");
    const res = await fetch(`${base}/api/catalog/${other.publicKey()}`, { method: "PUT", headers: { Authorization: `Bearer ${header}.${payload}.` } });
    assert.equal(res.status, 401);
  });

  test("una sesión vencida responde 401", async () => {
    const artisan = Keypair.random();
    const token = await signIn(artisan);
    offsetMs = 1801 * 1000;
    const res = await fetch(`${base}/api/catalog/${artisan.publicKey()}`, { method: "PUT", headers: { Authorization: `Bearer ${token}` } });
    assert.equal(res.status, 401);
  });
});

describe("MemoryChallengeStore (#157)", () => {
  test("un reto se usa una sola vez", async () => {
    const store = new MemoryChallengeStore(() => 1000);
    await store.put("r1", "GABC", 2000);
    assert.equal(await store.consume("r1"), "GABC");
    assert.equal(await store.consume("r1"), null);
  });

  test("un reto vencido o desconocido no sirve", async () => {
    let t = 1000;
    const store = new MemoryChallengeStore(() => t);
    await store.put("r1", "GABC", 2000);
    t = 2000;
    assert.equal(await store.consume("r1"), null);
    assert.equal(await store.consume("nunca"), null);
  });
});

describe("Configuración y secretos (#157)", () => {
  test("sin llave o con un secreto de sesión corto no hay configuración", () => {
    const secret = Keypair.random().secret();
    assert.equal(authConfigFromEnv({}), null);
    assert.equal(authConfigFromEnv({ SEP10_SERVER_SECRET: secret, SESSION_JWT_SECRET: "corto" }), null);
    assert.equal(authConfigFromEnv({ SEP10_SERVER_SECRET: "no-es-llave", SESSION_JWT_SECRET: jwtSecret }), null);
  });

  test("con las dos variables arma la configuración en testnet", () => {
    const kp = Keypair.random();
    const c = authConfigFromEnv({ SEP10_SERVER_SECRET: kp.secret(), SESSION_JWT_SECRET: jwtSecret, APP_URL: "https://yucu.example/app" });
    assert.ok(c);
    assert.equal(c.serverKeypair.publicKey(), kp.publicKey());
    assert.equal(c.homeDomain, "yucu.example");
    assert.equal(c.networkPassphrase, Networks.TESTNET);
  });

  test("los logs nunca llevan llaves, secretos ni sesiones", async () => {
    const artisan = Keypair.random();
    const token = await signIn(artisan);
    await postAuth({ transaction: "basura" });
    await postAuth({ transaction: "x", secret: artisan.secret() });
    const all = logs.join("\n");
    assert.ok(!all.includes(serverKeypair.secret()));
    assert.ok(!all.includes(jwtSecret));
    assert.ok(!all.includes(artisan.secret()));
    assert.ok(!all.includes(token));
    assert.doesNotMatch(all, /\bS[A-Z2-7]{55}\b/);
  });
});
