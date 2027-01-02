/**
 * Punto de entrada de los puertos de Stellar / Trustless Work (ADR-003).
 * Hoy todo es de demostración. Cuando exista una implementación real, se elige aquí según la
 * configuración (#118), y ningún componente de la UI tiene que cambiar.
 */
import {
  SimulatedAttestations,
  SimulatedCardWallet,
  SimulatedEscrow,
  SimulatedExternalWallet,
  SimulatedLotRegistry,
  SimulatedPayout,
  SimulatedSession,
  SimulatedWallet,
} from './SimulatedChain';
import type {
  AttestationPort,
  CardWalletPort,
  DeviceWalletPort,
  EscrowPort,
  ExternalWalletPort,
  LotRegistryPort,
  PayoutPort,
  SessionPort,
} from './ports';
import { DeviceWallet, type DeviceWalletOptions } from './wallet/DeviceWallet';
import { FreighterWallet, type FreighterApi } from './wallet/FreighterWallet';
import { HttpSession, type HttpSessionOptions } from '../auth/session';
import { TrustlessWorkEscrow, type TrustlessWorkEscrowOptions } from './testnet/TrustlessWorkEscrow';

export * from './ports';
export * from './wallet';
export * from './testnet/TrustlessWorkEscrow';

export interface Chain {
  wallets: {
    /** Teléfono de la artesana, la promotora o el certificador (#91). */
    device: DeviceWalletPort;
    /** Tarjeta QR de la artesana sin celular, leída en el celular de la promotora (#117). */
    card: CardWalletPort;
    /** Billetera propia del comprador, por ejemplo Freighter (#115). */
    external: ExternalWalletPort;
  };
  lots: LotRegistryPort;
  escrow: EscrowPort;
  /** Atestaciones en Attest Protocol + índice de Yucu (ADR-005 D9, #141). */
  attestations: AttestationPort;
  /** Salida a pesos desde la cuenta de la artesana (#112). */
  payout: PayoutPort;
  /** Sesión corta con el servidor, firmando un reto SEP-10 con el teléfono (#157). */
  session: SessionPort;
}

export const chain: Chain = {
  wallets: {
    device: new SimulatedWallet(),
    card: new SimulatedCardWallet(),
    external: new SimulatedExternalWallet(),
  },
  lots: new SimulatedLotRegistry(),
  escrow: new SimulatedEscrow(),
  attestations: new SimulatedAttestations(),
  payout: new SimulatedPayout(),
  session: new SimulatedSession(),
};

/**
 * Activa la billetera real del teléfono como `chain.wallets.device` (#91).
 * La elección por configuración llega con #118; hasta entonces el valor por
 * defecto sigue siendo la simulada, igual que Freighter para el comprador.
 */
export function useDeviceWallet(options?: DeviceWalletOptions): DeviceWallet {
  const wallet = new DeviceWallet(options);
  chain.wallets.device = wallet;
  return wallet;
}

/**
 * Permite elegir la billetera del comprador para el flujo de compra (#115).
 * Por ejemplo: setBuyerWallet(new FreighterWallet()).
 */
export function setBuyerWallet(wallet: ExternalWalletPort): void {
  chain.wallets.external = wallet;
}

/**
 * Activa Freighter como la billetera externa del comprador (#115).
 */
export function useFreighterBuyerWallet(api?: FreighterApi): FreighterWallet {
  const wallet = new FreighterWallet(api);
  chain.wallets.external = wallet;
  return wallet;
}

/**
 * Activa la sesión real con el servidor (#157). Firma con `chain.wallets.device`
 * (la que esté puesta al momento de entrar). Sin `expected` (cuenta del servidor
 * y dominio, de la configuración de la app), `signIn` falla con un mensaje claro.
 */
export function useHttpSession(options: Omit<HttpSessionOptions, 'wallet'> = {}): HttpSession {
  const session = new HttpSession({ ...options, wallet: () => chain.wallets.device });
  chain.session = session;
  return session;
}

/** Activa el escrow real de Trustless Work sobre el proxy seguro del servidor. */
export function useTrustlessWorkEscrow(options?: TrustlessWorkEscrowOptions): TrustlessWorkEscrow {
  const escrow = new TrustlessWorkEscrow(options);
  chain.escrow = escrow;
  return escrow;
}
