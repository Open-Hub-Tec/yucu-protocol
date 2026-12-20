import type { Chain } from '../chain';
import type { UnsignedTransaction } from '../chain/ports';
import type { SessionInfo, SessionPort, SessionSigner } from './ports';
import { signerAddress, signWith } from './signing';

/**
 * Sesión de demostración: no habla con ningún servidor. Sí pide la firma a la billetera, así que un
 * PIN o una tarjeta inválidos fallan igual que en la versión real. Todo lleva `source: 'simulated'`.
 */
export class SimulatedSession implements SessionPort {
  private session: SessionInfo | null = null;

  constructor(
    private readonly wallets: Pick<Chain['wallets'], 'device' | 'card'>,
    private readonly now: () => number = Date.now,
    private readonly ttlMs: number = 30 * 60 * 1000,
  ) {}

  async signIn(signer: SessionSigner): Promise<SessionInfo> {
    const address = await signerAddress(this.wallets, signer);
    const challenge: UnsignedTransaction = {
      xdr: 'RETO-DE-DEMOSTRACION',
      networkPassphrase: 'Yucu Demo ; sin red',
      summary: 'Entrar a Yucu. Esto no mueve dinero.',
    };
    await signWith(this.wallets, signer, challenge);
    this.session = { address, token: 'sesion-de-demostracion', expiresAt: this.now() + this.ttlMs, source: 'simulated' };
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
