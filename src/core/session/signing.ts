import type { Chain } from '../chain';
import type { UnsignedTransaction } from '../chain/ports';
import type { SessionSigner } from './ports';

type SessionWallets = Pick<Chain['wallets'], 'device' | 'card'>;

/** Dirección pública de quien va a firmar. Nunca toca la llave. */
export async function signerAddress(wallets: SessionWallets, signer: SessionSigner): Promise<string> {
  if (signer.kind === 'card') return wallets.card.getAddress(signer.cardData);
  const address = await wallets.device.getAddress();
  if (!address) throw new Error('Primero cree su cuenta en este teléfono.');
  return address;
}

/** Firma el reto en el dispositivo, con el PIN de siempre. La llave nunca sale de ahí. */
export function signWith(wallets: SessionWallets, signer: SessionSigner, tx: UnsignedTransaction): Promise<string> {
  return signer.kind === 'card' ? wallets.card.sign(tx, signer.pin, signer.cardData) : wallets.device.sign(tx, signer.pin);
}
