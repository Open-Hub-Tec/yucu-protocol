import assert from 'node:assert/strict';
import test from 'node:test';
import { TrustlessWorkEscrow, type TrustlessWorkApi } from '../core/chain/testnet/TrustlessWorkEscrow';
import type { CreateEscrowRequest } from '../core/chain/ports';

const request: CreateEscrowRequest = {
  orderId: 'ORDER-96',
  buyerAddress: 'GBUYER',
  serviceProviderAddress: 'GSERVICE',
  releaseSignerAddress: 'GARTISAN',
  platformAddress: 'GPLATFORM',
  platformFeePercent: 0,
  disputeResolverAddress: 'GDISPUTE',
  amount: 100,
  asset: { code: 'USDC', issuer: 'GISSUER' },
  milestones: [
    { description: 'Adelanto de origen', percent: 30, receiverAddress: 'GARTISAN' },
    { description: 'Entrega física', percent: 70, receiverAddress: 'GARTISAN' },
  ],
};

function fakeApi(options: { receiver?: string; doneAt?: number } = {}) {
  const calls: Array<{ operation: string; payload: Record<string, unknown> }> = [];
  const api: TrustlessWorkApi = {
    async request(operation, payload) {
      calls.push({ operation, payload });
      if (operation === 'deploy') return { unsignedTransaction: 'unsigned-create' };
      if (operation === 'submit') {
        return { contractId: 'CESCROW96', txHash: 'tx-real-96', ledger: 123456 };
      }
      if (operation === 'get') {
        return [{
          contractId: 'CESCROW96',
          roles: {
            approver: 'GBUYER',
            serviceProvider: 'GSERVICE',
            releaseSigner: 'GARTISAN',
            disputeResolver: 'GDISPUTE',
            receiver: options.receiver ?? 'GARTISAN',
          },
          trustline: { name: 'USDC', address: 'GISSUER' },
          milestones: [
            { amount: 30.0902708, status: options.doneAt ? 'Completed' : 'pending', doneAt: options.doneAt },
            { amount: 70.2106319, status: 'pending' },
          ],
        }];
      }
      return { unsignedTransaction: `unsigned-${operation}` };
    },
  };
  return { api, calls };
}

test('creates a multi-release escrow with fee-on-top milestone amounts and signs every operation through the API', async () => {
  const { api, calls } = fakeApi();
  const escrow = new TrustlessWorkEscrow({ api });

  const create = await escrow.prepareCreate(request);
  assert.equal(create.xdr, 'unsigned-create');
  const deploy = calls.find((call) => call.operation === 'deploy');
  assert.ok(deploy);
  const milestones = deploy.payload.milestones as Array<{ amount: number }>;
  assert.equal(milestones.length, 2);
  assert.ok(Math.abs(milestones[0].amount - 30.0902708) < 0.000001);
  assert.ok(Math.abs(milestones[1].amount - 70.2106319) < 0.000001);

  const receipt = await escrow.submitCreate('signed-create');
  assert.deepEqual(receipt, {
    source: 'testnet',
    txHash: 'tx-real-96',
    ledger: 123456,
    explorerUrl: 'https://stellar.expert/explorer/testnet/tx/tx-real-96',
    escrowId: 'CESCROW96',
  });
  await escrow.prepareFund('CESCROW96', 'GBUYER');
  await escrow.prepareMarkMilestoneDone('CESCROW96', 0, 'GSERVICE');
  await escrow.prepareApproveMilestone('CESCROW96', 0, 'GBUYER');
  await escrow.prepareRelease('CESCROW96', 0, 'GARTISAN');
  assert.deepEqual(calls.map((call) => call.operation), [
    'deploy', 'submit', 'get', 'fund', 'markMilestoneDone', 'approveMilestone', 'releaseMilestone',
  ]);
});

test('refuses funding when the on-chain receiver is not the artisan', async () => {
  const { api } = fakeApi({ receiver: 'GATTACKER' });
  const escrow = new TrustlessWorkEscrow({ api });
  await escrow.prepareCreate(request);
  await escrow.submitCreate('signed-create');
  await assert.rejects(() => escrow.prepareFund('CESCROW96', 'GBUYER'), /receptora esperada/);
});

test('enforces the fifteen-day dispute period and returns a zero-percent resolution to the buyer', async () => {
  const now = 2_000_000_000_000;
  const doneAt = now - 15 * 24 * 60 * 60 * 1000;
  const { api, calls } = fakeApi({ doneAt });
  const escrow = new TrustlessWorkEscrow({ api, now: () => now });
  await escrow.prepareCreate(request);
  await escrow.submitCreate('signed-create');
  await escrow.prepareDispute('CESCROW96', 0, 'GBUYER');
  const resolve = await escrow.prepareResolveDispute('CESCROW96', 0, 'GDISPUTE', 0);
  assert.equal(resolve.xdr, 'unsigned-resolveMilestoneDispute');
  const distribution = calls.find((call) => call.operation === 'resolveMilestoneDispute')?.payload.distributions as Array<{ address: string; amount: number }>;
  assert.deepEqual(distribution, [{ address: 'GBUYER', amount: 30.0902708 }]);
});

test('rejects milestone schedules that do not add up to one hundred percent', async () => {
  const { api } = fakeApi();
  const escrow = new TrustlessWorkEscrow({ api });
  await assert.rejects(() => escrow.prepareCreate({ ...request, milestones: [{ ...request.milestones[0], percent: 99 }] }), /sumar 100/);
});
