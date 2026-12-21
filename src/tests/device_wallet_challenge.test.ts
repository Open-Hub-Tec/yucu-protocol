// Pruebas de la #157 del lado del teléfono: la billetera firma un reto SEP-10 sin abrir la
// lista blanca de #97, y la sesión del cliente entra contra una app de prueba local.
// No llama a Horizon ni a ningún servicio externo. Las llaves se generan aquí con Keypair.random().
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import express from 'express';
import {
  Account,
  Asset,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  WebAuth,
} from '@stellar/stellar-sdk';
import { DeviceWallet, MemoryDeviceWalletStorage } from '../core/chain/wallet/DeviceWallet';
import { SimulatedSession, SimulatedWallet } from '../core/chain/SimulatedChain';
import { HttpSession } from '../core/auth/session';
import { createAuthRoutes } from '../server/routes/auth';
import { verifySession } from '../server/session';

const HOME_DOMAIN = 'yucu.test';
const PIN = '1234';
const serverKeypair = Keypair.random();
const expected = { serverAccount: serverKeypair.publicKey(), homeDomain: HOME_DOMAIN };

function challengeFor(account: string, server: Keypair = serverKeypair): { transaction: string; networkPassphrase: string } {
  return {
    transaction: WebAuth.buildChallengeTx(server, account, HOME_DOMAIN, 300, Networks.TESTNET, HOME_DOMAIN),
    networkPassphrase: Networks.TESTNET,
  };
}

/** Reto armado a mano (misma forma que SEP-10) para probar casos que el SDK no genera. */
function handmadeChallenge(
  account: string,
  options: { minTime: number; maxTime: number; extraPayment?: boolean },
): { transaction: string; networkPassphrase: string } {
  const builder = new TransactionBuilder(new Account(serverKeypair.publicKey(), '-1'), {
    fee: '100',
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: options.minTime, maxTime: options.maxTime },
  })
    .addOperation(
      Operation.manageData({
        name: `${HOME_DOMAIN} auth`,
        value: randomBytes(48).toString('base64'),
        source: account,
      }),
    )
    .addOperation(
      Operation.manageData({ name: 'web_auth_domain', value: HOME_DOMAIN, source: serverKeypair.publicKey() }),
    );
  if (options.extraPayment) {
    builder.addOperation(
      Operation.payment({ destination: serverKeypair.publicKey(), asset: Asset.native(), amount: '1', source: account }),
    );
  }
  const tx = builder.build();
  tx.sign(serverKeypair);
  return { transaction: tx.toXDR(), networkPassphrase: Networks.TESTNET };
}

async function newWallet(now?: () => number): Promise<{ wallet: DeviceWallet; address: string }> {
  const wallet = new DeviceWallet({ storage: new MemoryDeviceWalletStorage(), ...(now ? { now } : {}) });
  const { address } = await wallet.createAccount(PIN);
  return { wallet, address };
}

describe('DeviceWallet.signAuthChallenge (#157)', () => {
  test('firma un reto válido de Yucu con la llave de este teléfono', async () => {
    const { wallet, address } = await newWallet();
    const challenge = challengeFor(address);
    const signed = await wallet.signAuthChallenge(challenge, PIN, expected);
    const signers = WebAuth.verifyChallengeTxSigners(
      signed,
      serverKeypair.publicKey(),
      Networks.TESTNET,
      [address],
      HOME_DOMAIN,
      HOME_DOMAIN,
    );
    assert.deepEqual(signers, [address]);
  });

  test('rechaza un reto de otro servidor', async () => {
    const { wallet, address } = await newWallet();
    await assert.rejects(
      wallet.signAuthChallenge(challengeFor(address, Keypair.random()), PIN, expected),
      /No se firmó/,
    );
  });

  test('rechaza un reto para otra cuenta', async () => {
    const { wallet } = await newWallet();
    await assert.rejects(
      wallet.signAuthChallenge(challengeFor(Keypair.random().publicKey()), PIN, expected),
      /No se firmó/,
    );
  });

  test('rechaza un reto de otro dominio', async () => {
    const { wallet, address } = await newWallet();
    await assert.rejects(
      wallet.signAuthChallenge(challengeFor(address), PIN, { ...expected, homeDomain: 'otro.test' }),
      /No se firmó/,
    );
  });

  test('rechaza un reto vencido', async () => {
    const { wallet, address } = await newWallet();
    const nowSeconds = Math.floor(Date.now() / 1000);
    // Venció hace 1 minuto: dentro de la gracia del SDK, pero el teléfono no la da.
    const stale = handmadeChallenge(address, { minTime: nowSeconds - 360, maxTime: nowSeconds - 60 });
    await assert.rejects(wallet.signAuthChallenge(stale, PIN, expected), /No se firmó/);
  });

  test('rechaza un reto con una operación que no es manageData', async () => {
    const { wallet, address } = await newWallet();
    const nowSeconds = Math.floor(Date.now() / 1000);
    const tricky = handmadeChallenge(address, { minTime: nowSeconds, maxTime: nowSeconds + 300, extraPayment: true });
    await assert.rejects(wallet.signAuthChallenge(tricky, PIN, expected), /No se firmó/);
  });

  test('un reto rechazado no cuenta como PIN equivocado y no pide la llave', async () => {
    const { wallet, address } = await newWallet();
    for (let i = 0; i < 6; i++) {
      await assert.rejects(wallet.signAuthChallenge(challengeFor(address, Keypair.random()), '0000', expected));
    }
    // Si el reto malo hubiera abierto la llave, los PIN equivocados ya habrían bloqueado la cuenta.
    const signed = await wallet.signAuthChallenge(challengeFor(address), PIN, expected);
    assert.ok(signed);
  });

  test('con un PIN equivocado no firma', async () => {
    const { wallet, address } = await newWallet();
    await assert.rejects(wallet.signAuthChallenge(challengeFor(address), '9999', expected), /PIN incorrecto/);
  });

  test('sign() sigue rechazando una transacción con manageData: la lista blanca no se abrió', async () => {
    const { wallet, address } = await newWallet();
    const tx = new TransactionBuilder(new Account(address, '1'), { fee: '100', networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.manageData({ name: `${HOME_DOMAIN} auth`, value: 'x' }))
      .setTimeout(0)
      .build();
    await assert.rejects(
      wallet.sign({ xdr: tx.toXDR(), networkPassphrase: Networks.TESTNET, summary: 'Prueba' }, PIN),
      /Esta operación no es de Yucu/,
    );
    // Tampoco firma un reto SEP-10 por la ruta normal.
    const challenge = challengeFor(address);
    await assert.rejects(
      wallet.sign({ xdr: challenge.transaction, networkPassphrase: Networks.TESTNET, summary: 'Prueba' }, PIN),
      /Esta operación no es de Yucu/,
    );
  });

  test('SimulatedWallet implementa signAuthChallenge sin firmar de verdad', async () => {
    const wallet = new SimulatedWallet();
    const { address } = await wallet.createAccount(PIN);
    const challenge = { transaction: 'reto-de-demostracion', networkPassphrase: Networks.TESTNET };
    assert.equal(typeof address, 'string');
    assert.equal(await wallet.signAuthChallenge(challenge, PIN, expected), challenge.transaction);
  });
});

describe('Sesión del cliente (#157)', () => {
  const ENV_KEYS = ['AUTH_SERVER_SECRET', 'AUTH_SESSION_SECRET', 'AUTH_HOME_DOMAIN'] as const;
  const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string>> = {};
  const sessionSecret = `secreto-de-prueba-${randomBytes(24).toString('hex')}`;
  let server: http.Server;
  let baseUrl = '';

  before(async () => {
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
    process.env.AUTH_SERVER_SECRET = serverKeypair.secret();
    process.env.AUTH_SESSION_SECRET = sessionSecret;
    process.env.AUTH_HOME_DOMAIN = HOME_DOMAIN;
    const app = express();
    app.use('/api/auth', createAuthRoutes());
    server = http.createServer(app).listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    const { port } = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    server.close();
  });

  test('HttpSession entra firmando el reto y guarda un token válido en memoria', async () => {
    const { wallet, address } = await newWallet();
    const session = new HttpSession({ wallet: () => wallet, baseUrl, expected });
    assert.equal(session.getToken(), null);
    const result = await session.signIn(PIN);
    assert.equal(result.address, address);
    assert.equal(result.source, 'testnet');
    assert.ok(result.expiresAt > Date.now());
    const token = session.getToken();
    assert.ok(token);
    assert.equal(verifySession(token, sessionSecret), address);
    session.signOut();
    assert.equal(session.getToken(), null);
  });

  test('HttpSession con un PIN equivocado no entra', async () => {
    const { wallet } = await newWallet();
    const session = new HttpSession({ wallet: () => wallet, baseUrl, expected });
    await assert.rejects(session.signIn('9999'), /PIN incorrecto/);
    assert.equal(session.getToken(), null);
  });

  test('HttpSession sin configuración falla con un mensaje claro', async () => {
    const { wallet } = await newWallet();
    const session = new HttpSession({ wallet: () => wallet, baseUrl });
    await assert.rejects(session.signIn(PIN), /no está configurado/);
  });

  test('HttpSession no firma un reto si el servidor responde con otra red', async () => {
    const { wallet, address } = await newWallet();
    const fakeFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ ...challengeFor(address), network_passphrase: Networks.PUBLIC }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    const session = new HttpSession({ wallet: () => wallet, baseUrl, expected, fetch: fakeFetch });
    await assert.rejects(session.signIn(PIN), /otra red/);
  });

  test('SimulatedSession no llama a la red y marca todo como simulado', async () => {
    const session = new SimulatedSession();
    assert.equal(session.getToken(), null);
    const result = await session.signIn(PIN);
    assert.equal(result.source, 'simulated');
    assert.ok(session.getToken());
    session.signOut();
    assert.equal(session.getToken(), null);
  });

  test('el token del cliente no se guarda en localStorage', async () => {
    const { wallet } = await newWallet();
    const writes: string[] = [];
    const fakeStorage = {
      setItem: (key: string) => writes.push(key),
      getItem: () => null,
      removeItem: () => undefined,
    };
    const previous = (globalThis as { localStorage?: unknown }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = fakeStorage;
    try {
      const session = new HttpSession({ wallet: () => wallet, baseUrl, expected });
      await session.signIn(PIN);
      assert.deepEqual(writes, []);
    } finally {
      (globalThis as { localStorage?: unknown }).localStorage = previous;
    }
  });
});
