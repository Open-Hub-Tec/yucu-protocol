import { PROTOCOL_FEES } from '../../../config/protocolFees';
import type {
  ChainReceipt,
  CreateEscrowRequest,
  EscrowCreatedReceipt,
  EscrowMilestone,
  EscrowPort,
  MilestoneState,
  MilestoneStatus,
  UnsignedTransaction,
} from '../ports';

const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015';
const EXPLORER_BASE_URL = 'https://stellar.expert/explorer/testnet/tx/';
const DEFAULT_DISPUTE_PERIOD_MS = 15 * 24 * 60 * 60 * 1000;

type ApiOperation =
  | 'deploy'
  | 'fund'
  | 'markMilestoneDone'
  | 'approveMilestone'
  | 'releaseMilestone'
  | 'disputeMilestone'
  | 'resolveMilestoneDispute'
  | 'submit'
  | 'get';

interface TrustlessWorkApi {
  request(operation: ApiOperation, payload: Record<string, unknown>): Promise<unknown>;
}

interface TrustlessWorkEscrowOptions {
  api?: TrustlessWorkApi;
  now?: () => number;
  disputePeriodMs?: number;
}

interface PendingCreate {
  request: CreateEscrowRequest;
  grossAmount: number;
}

interface ExpectedEscrow {
  request: CreateEscrowRequest;
  grossAmount: number;
}

interface ApiResponse {
  unsignedTransaction?: unknown;
  unsignedXdr?: unknown;
  xdr?: unknown;
  contractId?: unknown;
  txHash?: unknown;
  transactionHash?: unknown;
  hash?: unknown;
  ledger?: unknown;
  escrow?: unknown;
  milestones?: unknown;
  roles?: ApiRoles;
  platformFee?: unknown;
  trustline?: ApiTrustline;
  amount?: unknown;
  error?: unknown;
}

interface ApiRoles {
  receiver?: unknown;
  approver?: unknown;
  serviceProvider?: unknown;
  releaseSigner?: unknown;
  disputeResolver?: unknown;
}

interface ApiTrustline {
  name?: unknown;
  symbol?: unknown;
  address?: unknown;
}

interface ApiMilestone {
  amount?: unknown;
  status?: unknown;
  approved?: unknown;
  approvedFlag?: unknown;
  doneAt?: unknown;
  completedAt?: unknown;
  updatedAt?: unknown;
}

function asObject(value: unknown): ApiResponse {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as ApiResponse)
    : {};
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Trustless Work no devolvió ${field}.`);
  }
  return value;
}

function asNumber(value: unknown, field: string): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(number)) throw new Error(`Trustless Work no devolvió ${field}.`);
  return number;
}

function roundAmount(value: number): number {
  return Math.round(value * 10_000_000) / 10_000_000;
}

function statusOf(milestone: ApiMilestone): MilestoneStatus {
  const status = typeof milestone.status === 'string' ? milestone.status.toLowerCase() : '';
  if (status === 'completed' || status === 'complete' || status === 'done') return 'done';
  if (status === 'released') return 'released';
  if (status === 'disputed') return 'disputed';
  if (status === 'resolved') return 'resolved';
  if (status === 'approved' || milestone.approved === true || milestone.approvedFlag === true) return 'approved';
  return 'pending';
}

function timestampOf(milestone: ApiMilestone): number | undefined {
  for (const value of [milestone.doneAt, milestone.completedAt, milestone.updatedAt]) {
    if (typeof value === 'number' && Number.isFinite(value)) return value < 10_000_000_000 ? value * 1000 : value;
    if (typeof value === 'string' && value.length > 0) {
      const parsed = Date.parse(value);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (typeof value === 'object' && value !== null) {
      const seconds = (value as { _seconds?: unknown })._seconds;
      if (typeof seconds === 'number' && Number.isFinite(seconds)) return seconds * 1000;
    }
  }
  return undefined;
}

function extractMilestones(value: unknown): ApiMilestone[] {
  const source = getApiResponse(value);
  const nested = asObject(source.escrow);
  const milestones = source.milestones ?? nested.milestones;
  return Array.isArray(milestones) ? milestones.map((milestone) => asObject(milestone) as ApiMilestone) : [];
}

function extractUnsignedXdr(value: unknown): string {
  const body = asObject(value);
  return asString(body.unsignedTransaction ?? body.unsignedXdr ?? body.xdr, 'la transacción sin firmar');
}

function makeTransaction(value: unknown, summary: string): UnsignedTransaction {
  return { xdr: extractUnsignedXdr(value), networkPassphrase: TESTNET_PASSPHRASE, summary };
}

function getApiResponse(value: unknown): ApiResponse {
  if (Array.isArray(value)) return asObject(value[0]);
  const body = asObject(value);
  return asObject(body.escrow ?? body);
}

function receiptFrom(value: unknown, escrowId?: string): ChainReceipt | EscrowCreatedReceipt {
  const body = asObject(value);
  const txHash = body.txHash ?? body.transactionHash ?? body.hash;
  const ledger = body.ledger;
  const hash = asString(txHash, 'el hash de la transacción');
  const ledgerNumber = asNumber(ledger, 'el ledger de la transacción');
  const receipt: ChainReceipt = {
    source: 'testnet',
    txHash: hash,
    ledger: ledgerNumber,
    explorerUrl: `${EXPLORER_BASE_URL}${hash}`,
  };
  if (escrowId) return { ...receipt, escrowId };
  return receipt;
}

function validateCreate(request: CreateEscrowRequest): void {
  if (!request.orderId.trim()) throw new Error('El escrow necesita un identificador de pedido.');
  if (!Number.isFinite(request.amount) || request.amount <= 0) throw new Error('El monto del escrow debe ser mayor que cero.');
  if (!request.asset.code.trim() || !request.asset.issuer.trim()) throw new Error('El activo necesita código y emisor.');
  if (request.milestones.length === 0 || request.milestones.length > 50) {
    throw new Error('El escrow debe tener entre 1 y 50 hitos.');
  }
  const total = request.milestones.reduce((sum, milestone) => sum + milestone.percent, 0);
  if (!request.milestones.every((milestone) => Number.isFinite(milestone.percent) && milestone.percent > 0) || Math.abs(total - 100) > 0.000001) {
    throw new Error('Los hitos del pago protegido deben ser mayores que 0 y sumar 100%.');
  }
  if (request.milestones.some((milestone) => !milestone.receiverAddress.trim() || !milestone.description.trim())) {
    throw new Error('Cada hito necesita descripción y cuenta receptora.');
  }
  if (new Set(request.milestones.map((milestone) => milestone.receiverAddress)).size !== 1) {
    throw new Error('Todos los hitos deben pagar a la cuenta de la misma artesana.');
  }
  if (!Number.isFinite(request.platformFeePercent) || request.platformFeePercent < 0 || request.platformFeePercent >= 100) {
    throw new Error('La comisión de plataforma debe estar entre 0 y 99%.');
  }
}

export class TrustlessWorkEscrow implements EscrowPort {
  private readonly api: TrustlessWorkApi;
  private readonly now: () => number;
  private readonly disputePeriodMs: number;
  /** The port is used for one interactive create flow at a time; the signed XDR is opaque and cannot be used as a lookup key. */
  private pendingCreate: PendingCreate | undefined;
  private readonly escrows = new Map<string, ExpectedEscrow>();

  constructor(options: TrustlessWorkEscrowOptions = {}) {
    this.api = options.api ?? browserTrustlessWorkApi();
    this.now = options.now ?? (() => Date.now());
    this.disputePeriodMs = options.disputePeriodMs ?? DEFAULT_DISPUTE_PERIOD_MS;
  }

  async prepareCreate(request: CreateEscrowRequest): Promise<UnsignedTransaction> {
    validateCreate(request);
    const feeRate = (request.platformFeePercent + PROTOCOL_FEES.trustlessWorkFeePct) / 100;
    const grossAmount = roundAmount(request.amount / (1 - feeRate));
    const milestones = request.milestones.map((milestone) => ({
      description: milestone.description,
      amount: roundAmount(grossAmount * milestone.percent / 100),
      receiver: milestone.receiverAddress,
    }));
    const response = await this.api.request('deploy', {
      signer: request.buyerAddress,
      engagementId: request.orderId,
      title: `Yucu: ${request.orderId}`,
      description: 'Pago protegido de Yucu Protocol.',
      roles: {
        approver: request.buyerAddress,
        serviceProvider: request.serviceProviderAddress,
        platformAddress: request.platformAddress,
        releaseSigner: request.releaseSignerAddress,
        disputeResolver: request.disputeResolverAddress,
        receiver: request.milestones[0].receiverAddress,
      },
      platformFee: request.platformFeePercent,
      milestones,
      trustline: { symbol: request.asset.code, address: request.asset.issuer },
    });
    const tx = makeTransaction(response, `Crear un pago protegido de ${request.amount} ${request.asset.code}.`);
    this.pendingCreate = { request, grossAmount };
    return tx;
  }

  async submitCreate(signedXdr: string): Promise<EscrowCreatedReceipt> {
    const pending = this.pendingCreate;
    const response = await this.api.request('submit', { signedXdr });
    const body = getApiResponse(response);
    const escrowId = asString(body.contractId ?? asObject(response).contractId, 'el identificador del escrow');
    if (pending) {
      this.escrows.set(escrowId, pending);
      this.pendingCreate = undefined;
    }
    return receiptFrom(response, escrowId) as EscrowCreatedReceipt;
  }

  async prepareFund(escrowId: string, buyerAddress: string): Promise<UnsignedTransaction> {
    const expected = this.escrows.get(escrowId);
    if (!expected) throw new Error('No se puede verificar este escrow. Créelo desde esta sesión antes de fondearlo.');
    const actual = await this.readEscrow(escrowId);
    this.verifyBeforeFunding(actual, expected, buyerAddress);
    const response = await this.api.request('fund', { contractId: escrowId, signer: buyerAddress, amount: expected.grossAmount });
    return makeTransaction(response, `Depositar ${expected.request.amount} ${expected.request.asset.code} en el pago protegido.`);
  }

  async prepareMarkMilestoneDone(escrowId: string, milestoneIndex: number, serviceProviderAddress: string): Promise<UnsignedTransaction> {
    this.validateIndex(escrowId, milestoneIndex);
    const response = await this.api.request('markMilestoneDone', {
      contractId: escrowId,
      milestoneIndex: String(milestoneIndex),
      newEvidence: `Yucu: hito ${milestoneIndex + 1} entregado`,
      newStatus: 'Completed',
      serviceProvider: serviceProviderAddress,
    });
    return makeTransaction(response, `Marcar el hito ${milestoneIndex + 1} como enviado.`);
  }

  async prepareApproveMilestone(escrowId: string, milestoneIndex: number, approverAddress: string): Promise<UnsignedTransaction> {
    this.validateIndex(escrowId, milestoneIndex);
    const response = await this.api.request('approveMilestone', {
      contractId: escrowId,
      milestoneIndex: String(milestoneIndex),
      approver: approverAddress,
    });
    return makeTransaction(response, `Aprobar el hito ${milestoneIndex + 1}.`);
  }

  async prepareRelease(escrowId: string, milestoneIndex: number, releaseSignerAddress: string): Promise<UnsignedTransaction> {
    this.validateIndex(escrowId, milestoneIndex);
    const response = await this.api.request('releaseMilestone', {
      contractId: escrowId,
      releaseSigner: releaseSignerAddress,
      milestoneIndex: String(milestoneIndex),
    });
    return makeTransaction(response, `Recibir el pago del hito ${milestoneIndex + 1}.`);
  }

  async prepareDispute(escrowId: string, milestoneIndex: number, signerAddress: string): Promise<UnsignedTransaction> {
    this.validateIndex(escrowId, milestoneIndex);
    const status = await this.getStatus(escrowId);
    const milestone = status.milestones[milestoneIndex];
    if (milestone.status !== 'done' || !milestone.doneAt || this.now() < milestone.doneAt + this.disputePeriodMs) {
      throw new Error('La disputa solo puede abrirse 15 días después de marcar el hito como enviado.');
    }
    const response = await this.api.request('disputeMilestone', {
      contractId: escrowId,
      milestoneIndex: String(milestoneIndex),
      signer: signerAddress,
    });
    return makeTransaction(response, `Abrir una disputa del hito ${milestoneIndex + 1}.`);
  }

  async prepareResolveDispute(escrowId: string, milestoneIndex: number, resolverAddress: string, receiverPercent: number): Promise<UnsignedTransaction> {
    this.validateIndex(escrowId, milestoneIndex);
    if (!Number.isFinite(receiverPercent) || receiverPercent < 0 || receiverPercent > 100) {
      throw new Error('El porcentaje para la artesana debe estar entre 0 y 100.');
    }
    const expected = this.escrows.get(escrowId);
    if (!expected) throw new Error('No se puede resolver un escrow que no fue creado desde esta sesión.');
    const receiver = expected.request.milestones[milestoneIndex].receiverAddress;
    const buyer = expected.request.buyerAddress;
    const amount = roundAmount(expected.grossAmount * expected.request.milestones[milestoneIndex].percent / 100);
    const response = await this.api.request('resolveMilestoneDispute', {
      contractId: escrowId,
      disputeResolver: resolverAddress,
      milestoneIndex: String(milestoneIndex),
      distributions: [
        { address: receiver, amount: roundAmount(amount * receiverPercent / 100) },
        { address: buyer, amount: roundAmount(amount * (100 - receiverPercent) / 100) },
      ].filter((distribution) => distribution.amount > 0),
    });
    return makeTransaction(response, `Resolver la disputa: ${receiverPercent}% para la artesana.`);
  }

  async submit(signedXdr: string): Promise<ChainReceipt> {
    return receiptFrom(await this.api.request('submit', { signedXdr })) as ChainReceipt;
  }

  async getStatus(escrowId: string): Promise<{ milestones: MilestoneState[]; source: 'testnet' }> {
    const response = await this.readEscrow(escrowId);
    return {
      milestones: extractMilestones(response).map((milestone) => ({
        status: statusOf(milestone),
        ...(timestampOf(milestone) ? { doneAt: timestampOf(milestone) } : {}),
      })),
      source: 'testnet',
    };
  }

  private async readEscrow(escrowId: string): Promise<unknown> {
    return this.api.request('get', { contractId: escrowId });
  }

  private validateIndex(escrowId: string, milestoneIndex: number): void {
    const expected = this.escrows.get(escrowId);
    if (!expected || !Number.isInteger(milestoneIndex) || milestoneIndex < 0 || milestoneIndex >= expected.request.milestones.length) {
      throw new Error(`El pago protegido no tiene un hito ${milestoneIndex + 1}.`);
    }
  }

  private verifyBeforeFunding(actualValue: unknown, expected: ExpectedEscrow, buyerAddress: string): void {
    const actual = getApiResponse(actualValue);
    const roles = actual.roles ?? {};
    const receiver = typeof roles.receiver === 'string' ? roles.receiver : undefined;
    const expectedReceiver = expected.request.milestones[0].receiverAddress;
    if (buyerAddress !== expected.request.buyerAddress || roles.approver !== expected.request.buyerAddress || receiver !== expectedReceiver) {
      throw new Error('El escrow no coincide con el comprador, la aprobadora o la receptora esperada.');
    }
    if (roles.serviceProvider !== expected.request.serviceProviderAddress || roles.releaseSigner !== expected.request.releaseSignerAddress || roles.disputeResolver !== expected.request.disputeResolverAddress) {
      throw new Error('Los roles del escrow no coinciden con la plantilla aprobada.');
    }
    const trustline = actual.trustline ?? {};
    if (trustline.name !== expected.request.asset.code && trustline.symbol !== expected.request.asset.code) {
      throw new Error('El activo del escrow no coincide con el activo solicitado.');
    }
    const actualMilestones = extractMilestones(actualValue);
    if (actualMilestones.length !== expected.request.milestones.length) throw new Error('El escrow no tiene los hitos esperados.');
    const actualAmounts = actualMilestones.map((milestone) => asNumber(milestone.amount, 'el monto del hito'));
    const expectedAmounts = expected.request.milestones.map((milestone) => roundAmount(expected.grossAmount * milestone.percent / 100));
    if (actualAmounts.some((amount, index) => Math.abs(amount - expectedAmounts[index]) > 0.000001)) {
      throw new Error('Los montos de los hitos cambiaron; el comprador no puede fondear este escrow.');
    }
  }
}

function browserTrustlessWorkApi(): TrustlessWorkApi {
  return {
    async request(operation, payload) {
      const isStatus = operation === 'get';
      const response = isStatus
        ? await fetch(`/api/escrow/trustless-work/status?escrowId=${encodeURIComponent(String(payload.contractId ?? ''))}`)
        : await fetch('/api/escrow/trustless-work', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operation, payload }),
          });
      const body: unknown = await response.json();
      if (!response.ok) {
        const message = asObject(body).error;
        throw new Error(typeof message === 'string' ? message : 'Trustless Work rechazó la operación.');
      }
      return body;
    },
  };
}

export type { EscrowMilestone, TrustlessWorkApi, TrustlessWorkEscrowOptions };
