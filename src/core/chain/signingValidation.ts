import { FeeBumpTransaction, Transaction, TransactionBuilder } from '@stellar/stellar-sdk';
import type { UnsignedTransaction } from './ports';

const DEMO_PASSPHRASE = 'Yucu Demo ; sin red';
const UNKNOWN_OPERATION_MESSAGE = 'Esta operación no es de Yucu. No se firmó.';

const ALLOWED_CONTRACTS = new Set([
  'CAIYZNZIFHFU357CVFC5UF2YNHBI7KPVORPOGHOBN2HBI4EDQQGIUNHT',
  'CAPXWYKU5GESGPZ57LNRCLOVHSBGDOZQVAWC6CWIQ655RSZ2ZGZI2BO5',
  'CCNPTDDVW3RW53YQACZ2UFFHVLUJXNCMZ3TSK7TB552SUU6DDL26FRKU',
  'CCVDEQ64Q4PJX73HLLPL3OYXLW4ARA652I34ZYIDQDXYQDQVJNLFSAQB',
]);

const ALLOWED_FUNCTIONS = [
  'register_lot',
  'attest',
  'revoke',
  'create',
  'fund',
  'mark_milestone_done',
  'approve_milestone',
  'release',
  'dispute',
  'resolve',
  'withdraw',
];

export function isDemoTransaction(transaction: UnsignedTransaction): boolean {
  if (transaction.networkPassphrase === DEMO_PASSPHRASE) return true;
  try {
    const json = decodeURIComponent(escape(atob(transaction.xdr)));
    const payload: unknown = JSON.parse(json);
    return payload !== null && typeof payload === 'object';
  } catch {
    return false;
  }
}

function decodeDemoPayload(transaction: UnsignedTransaction): Record<string, unknown> | null {
  if (!isDemoTransaction(transaction)) return null;
  try {
    const json = decodeURIComponent(escape(atob(transaction.xdr)));
    const payload: unknown = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function buildTransactionSummary(transaction: UnsignedTransaction): string {
  const payload = decodeDemoPayload(transaction);
  if (!payload) return transaction.summary;

  const req = payload.req && typeof payload.req === 'object'
    ? payload.req as Record<string, unknown>
    : null;

  if (payload.op === 'register_lot' && req) {
    return `Registrar el lote ${String(req.code ?? '')} de ${String(req.category ?? '')}.`;
  }
  if (payload.op === 'attest' && req) {
    return `Decir lo que corresponde al lote ${String(req.lotCode ?? '')}.`;
  }
  if (payload.op === 'revoke') {
    return 'Retirar una afirmación anterior.';
  }
  if (req && typeof req.agentCode === 'string' && typeof req.amountUsdc === 'number') {
    return `Cobrar ${req.amountUsdc} pesos en la tienda ${req.agentCode}.`;
  }
  if (typeof payload.escrowId === 'string') {
    if (typeof payload.count === 'number') return 'Crear el pago protegido acordado.';
    if (payload.next === 'done') return `Marcar el hito ${Number(payload.index) + 1} como enviado.`;
    if (payload.next === 'approved') return `Aprobar el hito ${Number(payload.index) + 1}.`;
    if (payload.next === 'released') return `Recibir el pago del hito ${Number(payload.index) + 1}.`;
    if (payload.next === 'disputed') return 'Abrir una disputa por el pago protegido.';
    if (payload.next === 'resolved') return 'Resolver la disputa del pago protegido.';
  }
  return 'Confirmar esta acción.';
}

function containsHiddenOutflow(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsHiddenOutflow);
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase().replace(/[- ]/g, '_');
    if (['transfer', 'outflow', 'subinvocation', 'sub_invocation'].includes(normalized)) return true;
    if (containsHiddenOutflow(child)) return true;
  }
  return false;
}

export function validateSigningTransaction(transaction: UnsignedTransaction): void {
  if (isDemoTransaction(transaction)) {
    const payload = decodeDemoPayload(transaction);
    if (!payload) throw new Error(UNKNOWN_OPERATION_MESSAGE);
    const allowedOps = new Set(['register_lot', 'attest', 'revoke']);
    const cashoutReq = payload.req && typeof payload.req === 'object'
      ? payload.req as Record<string, unknown>
      : null;
    const isAllowedCashout = Boolean(
      cashoutReq
      && typeof cashoutReq.agentCode === 'string'
      && typeof cashoutReq.amountUsdc === 'number'
      && typeof cashoutReq.walletKind === 'string'
    );
    const isAllowedOp = typeof payload.op === 'string' && allowedOps.has(payload.op);
    const isAllowedEscrow = typeof payload.escrowId === 'string';
    const isRegisterLot = payload.op === 'register_lot';
    if (!isAllowedOp && !isAllowedEscrow && !isAllowedCashout && !isRegisterLot) {
      throw new Error(UNKNOWN_OPERATION_MESSAGE);
    }
    if (containsHiddenOutflow(payload)) throw new Error(UNKNOWN_OPERATION_MESSAGE);
    return;
  }

  let parsed: Transaction | FeeBumpTransaction;
  try {
    parsed = TransactionBuilder.fromXDR(transaction.xdr, transaction.networkPassphrase);
  } catch {
    throw new Error(UNKNOWN_OPERATION_MESSAGE);
  }
  if (parsed instanceof FeeBumpTransaction) throw new Error(UNKNOWN_OPERATION_MESSAGE);

  if (!('operations' in parsed)) throw new Error(UNKNOWN_OPERATION_MESSAGE);
  const operations = parsed.operations;
  if (!Array.isArray(operations) || operations.length === 0) throw new Error(UNKNOWN_OPERATION_MESSAGE);

  const operationText = JSON.stringify(parsed);
  if (!Array.from(ALLOWED_CONTRACTS).some((contract) => operationText.includes(contract))) {
    throw new Error(UNKNOWN_OPERATION_MESSAGE);
  }
  if (!ALLOWED_FUNCTIONS.some((name) => operationText.toLowerCase().includes(name))) {
    throw new Error(UNKNOWN_OPERATION_MESSAGE);
  }
  const contractAddresses = operationText.match(/C[A-Z2-7]{55}/g) ?? [];
  if (contractAddresses.some((contract) => !ALLOWED_CONTRACTS.has(contract))) {
    throw new Error(UNKNOWN_OPERATION_MESSAGE);
  }
  if (containsHiddenOutflow(parsed)) throw new Error(UNKNOWN_OPERATION_MESSAGE);
}
