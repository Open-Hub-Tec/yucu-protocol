// Pruebas de la #157 del lado del teléfono: SessionPort firma el reto con la billetera del dispositivo
// o con la tarjeta, con el PIN de siempre. HttpSession se prueba contra el router real en una app local.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import express from "express";
import { Account, Keypair, Networks, Operation, Asset, TransactionBuilder } from "@stellar/stellar-sdk";
import type { DeviceWalletPort, UnsignedTransaction } from "../core/chain/ports";
import { SimulatedCardWallet, SimulatedWallet } from "../core/chain/SimulatedChain";
import { HttpSession, SimulatedSession } from "../core/session";
import { assertIsChallenge } from "../core/session/HttpSession";
import { createAuthRoutes } from "../server/routes/auth";
import { MemoryChallengeStore } from "../server/store/challengeStore";

/** Billetera de prueba: la llave vive solo en este objeto y se genera al vuelo. */
class TestDeviceWallet implements DeviceWalletPort {
  readonly kind = "device" as const;
  readonly signed: UnsignedTransaction[] = [];
  constructor(private readonly kp: Keypair, private readonly pin: string) {}
  async hasAccount() { return true; }
  async createAccount(): Promise<{ address: string; recoveryCard: string }> { throw new Error("no se usa"); }
  async getAddress() { return this.kp.publicKey(); }
  async restoreAccount(): Promise<{ address: string }> { throw new Error("no se usa"); }
  async sign(tx: UnsignedTransaction, pin: string) {
    if (pin !== this.pin) throw new Error("El PIN no es correcto.");
    this.signed.push(tx);
    const parsed = TransactionBuilder.fromXDR(tx.xdr, tx.networkPassphrase);
    parsed.sign(this.kp);
    return parsed.toXDR();
  }
}

let server: http.Server;
let base = "";

const config = {
  serverKeypair: Keypair.random(),
  jwtSecret: randomBytes(32).toString("hex"),
  homeDomain: "yucu.test",
  webAuthDomain: "yucu.test",
  networkPassphrase: Networks.TESTNET,
  challengeTtlSeconds: 300,
  sessionTtlSeconds: 1800,
};

before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", createAuthRoutes({ store: new MemoryChallengeStore(), getConfig: () => config }));
  server = http.createServer(app).listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const { port } = server.address() as { port: number };
  base = `http://127.0.0.1:${port}/api/auth`;
});

after(() => {
  server.close();
});

describe("HttpSession contra /api/auth (#157)", () => {
  test("con el PIN correcto entra y la sesión lleva su dirección", async () => {
    const kp = Keypair.random();
    const device = new TestDeviceWallet(kp, "1234");
    const session = new HttpSession({ device, card: new SimulatedCardWallet() }, undefined, base);
    const info = await session.signIn({ kind: "device", pin: "1234" });
    assert.equal(info.address, kp.publicKey());
    assert.equal(info.source, "testnet");
    assert.ok(info.expiresAt > Date.now());
    assert.equal(session.current()?.token, info.token);
    assert.deepEqual(session.authHeaders(), { Authorization: `Bearer ${info.token}` });
    assert.match(device.signed[0].summary, /no mueve dinero/);
    session.signOut();
    assert.equal(session.current(), null);
    assert.deepEqual(session.authHeaders(), {});
  });

  test("con el PIN equivocado no firma ni entra", async () => {
    const device = new TestDeviceWallet(Keypair.random(), "1234");
    const session = new HttpSession({ device, card: new SimulatedCardWallet() }, undefined, base);
    await assert.rejects(session.signIn({ kind: "device", pin: "9999" }), /PIN/);
    assert.equal(session.current(), null);
  });

  test("si el servidor responde con error, muestra su mensaje", async () => {
    const device = new TestDeviceWallet(Keypair.random(), "1234");
    const fakeFetch = async () => new Response(JSON.stringify({ error: "El inicio de sesión no está disponible por ahora." }), { status: 503 });
    const session = new HttpSession({ device, card: new SimulatedCardWallet() }, fakeFetch, "/api/auth");
    await assert.rejects(session.signIn({ kind: "device", pin: "1234" }), /no está disponible/);
  });

  test("no firma un pago disfrazado de reto", async () => {
    const victim = Keypair.random();
    const device = new TestDeviceWallet(victim, "1234");
    const payment = new TransactionBuilder(new Account(victim.publicKey(), "41"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "100" }))
      .setTimeout(300)
      .build()
      .toXDR();
    const fakeFetch = async () => new Response(JSON.stringify({ transaction: payment, network_passphrase: Networks.TESTNET }), { status: 200 });
    const session = new HttpSession({ device, card: new SimulatedCardWallet() }, fakeFetch, "/api/auth");
    await assert.rejects(session.signIn({ kind: "device", pin: "1234" }), /No firme nada/);
    assert.equal(device.signed.length, 0);
  });

  test("assertIsChallenge rechaza basura", () => {
    assert.throws(() => assertIsChallenge("basura", Networks.TESTNET), /no es válida/);
  });
});

describe("SimulatedSession (#157)", () => {
  test("con el teléfono y su cuenta entra, marcada como simulada", async () => {
    const device = new SimulatedWallet();
    const { address } = await device.createAccount("1234");
    const session = new SimulatedSession({ device, card: new SimulatedCardWallet() });
    const info = await session.signIn({ kind: "device", pin: "1234" });
    assert.equal(info.address, address);
    assert.equal(info.source, "simulated");
  });

  test("sin cuenta en el teléfono no entra", async () => {
    const session = new SimulatedSession({ device: new SimulatedWallet(), card: new SimulatedCardWallet() });
    await assert.rejects(session.signIn({ kind: "device", pin: "1234" }), /cree su cuenta/);
  });

  test("con la tarjeta y su PIN entra; con otro PIN no", async () => {
    const card = new SimulatedCardWallet();
    const { address, cardData } = await card.createCard("123456");
    const session = new SimulatedSession({ device: new SimulatedWallet(), card });
    await assert.rejects(session.signIn({ kind: "card", pin: "000000", cardData }), /PIN/);
    assert.equal(session.current(), null);
    const info = await session.signIn({ kind: "card", pin: "123456", cardData });
    assert.equal(info.address, address);
  });

  test("la sesión vence", async () => {
    let t = 0;
    const device = new SimulatedWallet();
    await device.createAccount("1234");
    const session = new SimulatedSession({ device, card: new SimulatedCardWallet() }, () => t, 1000);
    await session.signIn({ kind: "device", pin: "1234" });
    t = 1000;
    assert.equal(session.current(), null);
  });
});
