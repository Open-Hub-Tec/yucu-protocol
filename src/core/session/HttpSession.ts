import { Transaction, TransactionBuilder } from '@stellar/stellar-sdk';
import type { Chain } from '../chain';
import type { UnsignedTransaction } from '../chain/ports';
import type { SessionInfo, SessionPort, SessionSigner } from './ports';
import { signerAddress, signWith } from './signing';

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Sesión real contra GET/POST /api/auth (SEP-10). La sesión se guarda solo en memoria: es corta y,
 * si se cierra la app, la persona vuelve a entrar con su PIN.
 */
export class HttpSession implements SessionPort {
  private session: SessionInfo | null = null;

  constructor(
    private readonly wallets: Pick<Chain['wallets'], 'device' | 'card'>,
    private readonly fetchFn: FetchFn = (input, init) => fetch(input, init),
    private readonly baseUrl: string = '/api/auth',
    private readonly now: () => number = Date.now,
  ) {}

  async signIn(signer: SessionSigner): Promise<SessionInfo> {
    const address = await signerAddress(this.wallets, signer);

    const challengeRes = await this.fetchFn(`${this.baseUrl}?account=${encodeURIComponent(address)}`);
    const challenge = await readJson(challengeRes);
    if (typeof challenge.transaction !== 'string' || typeof challenge.network_passphrase !== 'string') {
      throw new Error('No pudimos preparar la entrada. Intente otra vez.');
    }
    assertIsChallenge(challenge.transaction, challenge.network_passphrase);

    const tx: UnsignedTransaction = {
      xdr: challenge.transaction,
      networkPassphrase: challenge.network_passphrase,
      summary: 'Entrar a Yucu. Esto no mueve dinero.',
    };
    const signed = await signWith(this.wallets, signer, tx);

    const sessionRes = await this.fetchFn(this.baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction: signed }),
    });
    const body = await readJson(sessionRes);
    if (typeof body.token !== 'string' || typeof body.expires_at !== 'number') {
      throw new Error('No pudimos entrar. Intente otra vez.');
    }
    this.session = { address, token: body.token, expiresAt: body.expires_at, source: 'testnet' };
    return this.session;
  }

  current(): SessionInfo | null {
    if (this.session && this.session.expiresAt <= this.now()) this.session = null;
    return this.session;
  }

  authHeaders(): Record<string, string> {
    const s = this.current();
    return s ? { Authorization: `Bearer ${s.token}` } : {};
  }

  signOut(): void {
    this.session = null;
  }
}

/** Lee el JSON de la respuesta. Si es un error `{ error }` del servidor, lo lanza tal cual (ya es para personas). */
async function readJson(res: Response): Promise<Record<string, unknown>> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // sin cuerpo JSON
  }
  const obj = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  if (!res.ok) {
    throw new Error(typeof obj.error === 'string' ? obj.error : 'No pudimos entrar. Intente otra vez.');
  }
  return obj;
}

/**
 * Antes de firmar, revisa que de verdad sea un reto SEP-10: número de secuencia 0 (la red nunca lo
 * aceptaría como transacción) y solo operaciones `manageData`. Así un servidor falso no puede hacer
 * pasar un pago por un reto.
 */
export function assertIsChallenge(xdr: string, networkPassphrase: string): void {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(xdr, networkPassphrase);
    if (!(parsed instanceof Transaction)) throw new Error('fee-bump');
    tx = parsed;
  } catch {
    throw new Error('La entrada no es válida. No firme nada y avise a su promotora.');
  }
  const onlyManageData = tx.operations.length > 0 && tx.operations.every((op) => op.type === 'manageData');
  if (tx.sequence !== '0' || !onlyManageData) {
    throw new Error('La entrada no es válida. No firme nada y avise a su promotora.');
  }
}
