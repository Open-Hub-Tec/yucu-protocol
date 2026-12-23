/**
 * Sesión real con el servidor de Yucu (#157), sin contraseñas ni teléfonos.
 *
 * 1. `GET /api/auth?account=<dirección del teléfono>` → reto SEP-10.
 * 2. La billetera del teléfono lo revisa y lo firma con el PIN (`signAuthChallenge`).
 * 3. `POST /api/auth { transaction }` → token corto (15 minutos).
 *
 * El token se guarda SOLO en memoria (nunca en localStorage): en un teléfono
 * compartido no queda una sesión abierta. Volver a entrar = firmar otro reto.
 * La cuenta y el dominio que se esperan del servidor vienen de la
 * configuración de la app, nunca de la respuesta del servidor.
 * Este archivo no importa nada de `src/server/`.
 */
import { Networks } from '@stellar/stellar-sdk';
import type { AuthChallengeExpectation, DeviceWalletPort, SessionPort } from '../chain/ports';

export interface HttpSessionOptions {
  /** Billetera que firma, leída al entrar. `useHttpSession` pasa `chain.wallets.device`. */
  wallet: () => DeviceWalletPort;
  /** Dirección del servidor. Por defecto, el mismo origen de la app. */
  baseUrl?: string;
  /** Servidor y dominio esperados. Sin esto, `signIn` no firma nada. */
  expected?: AuthChallengeExpectation | null;
  /** Red esperada del reto. Por defecto, testnet. */
  networkPassphrase?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

interface ErrorBody {
  error?: unknown;
}

async function serverMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as ErrorBody;
    return typeof body.error === 'string' && body.error ? body.error : fallback;
  } catch {
    return fallback;
  }
}

export class HttpSession implements SessionPort {
  private token: string | null = null;
  private expiresAt = 0;
  private readonly wallet: () => DeviceWalletPort;
  private readonly baseUrl: string;
  private readonly expected: AuthChallengeExpectation | null;
  private readonly networkPassphrase: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;

  constructor(options: HttpSessionOptions) {
    this.wallet = options.wallet;
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    this.expected = options.expected ?? null;
    this.networkPassphrase = options.networkPassphrase ?? Networks.TESTNET;
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? (() => Date.now());
  }

  async signIn(pin: string): Promise<{ address: string; expiresAt: number; source: 'testnet' }> {
    if (!this.expected) {
      throw new Error('El inicio de sesión no está configurado en esta app.');
    }
    const wallet = this.wallet();
    const address = await wallet.getAddress();
    if (!address) throw new Error('Todavía no hay una cuenta en este teléfono.');

    const challengeRes = await this.fetchImpl(
      `${this.baseUrl}/api/auth?account=${encodeURIComponent(address)}`,
    );
    if (!challengeRes.ok) {
      throw new Error(await serverMessage(challengeRes, 'No se pudo empezar a entrar. Inténtalo otra vez.'));
    }
    const challenge = (await challengeRes.json()) as { transaction?: unknown; network_passphrase?: unknown };
    if (typeof challenge.transaction !== 'string' || typeof challenge.network_passphrase !== 'string') {
      throw new Error('El servidor respondió algo que no se entiende. No se firmó nada.');
    }
    if (challenge.network_passphrase !== this.networkPassphrase) {
      throw new Error('El servidor pidió firmar en otra red. No se firmó nada.');
    }

    const signed = await wallet.signAuthChallenge(
      { transaction: challenge.transaction, networkPassphrase: this.networkPassphrase },
      pin,
      this.expected,
    );

    const sessionRes = await this.fetchImpl(`${this.baseUrl}/api/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction: signed }),
    });
    if (!sessionRes.ok) {
      throw new Error(await serverMessage(sessionRes, 'No se pudo entrar. Inténtalo otra vez.'));
    }
    const session = (await sessionRes.json()) as { token?: unknown; expires_at?: unknown };
    const expiresAt = typeof session.expires_at === 'string' ? Date.parse(session.expires_at) : NaN;
    if (typeof session.token !== 'string' || !session.token || !Number.isFinite(expiresAt)) {
      throw new Error('El servidor respondió algo que no se entiende.');
    }

    // Solo en memoria.
    this.token = session.token;
    this.expiresAt = expiresAt;
    return { address, expiresAt, source: 'testnet' };
  }

  getToken(): string | null {
    if (!this.token || this.now() >= this.expiresAt) return null;
    return this.token;
  }

  signOut(): void {
    this.token = null;
    this.expiresAt = 0;
  }
}
