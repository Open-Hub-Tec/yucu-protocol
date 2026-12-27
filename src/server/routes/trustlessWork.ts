import { Router, type Request, type Response } from 'express';
import { sendError } from '../errors';

const OPERATIONS = {
  deploy: { method: 'POST', path: '/deployer/multi-release' },
  fund: { method: 'POST', path: '/escrow/multi-release/fund-escrow' },
  markMilestoneDone: { method: 'POST', path: '/escrow/multi-release/change-milestone-status' },
  approveMilestone: { method: 'POST', path: '/escrow/multi-release/approve-milestone' },
  releaseMilestone: { method: 'POST', path: '/escrow/multi-release/release-milestone-funds' },
  disputeMilestone: { method: 'POST', path: '/escrow/multi-release/dispute-milestone' },
  resolveMilestoneDispute: { method: 'POST', path: '/escrow/multi-release/resolve-milestone-dispute' },
  submit: { method: 'POST', path: '/helper/send-transaction' },
} as const;

type Operation = keyof typeof OPERATIONS;

interface RouteOptions {
  env?: NodeJS.ProcessEnv;
  fetcher?: typeof fetch;
}

function isOperation(value: unknown): value is Operation {
  return typeof value === 'string' && value in OPERATIONS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createTrustlessWorkRoutes(options: RouteOptions = {}): Router {
  const env = options.env ?? process.env;
  const fetcher = options.fetcher ?? fetch;
  const router = Router();

  router.post('/', async (req: Request, res: Response) => {
    if (!env.TRUSTLESS_WORK_API_KEY) {
      return sendError(res, 503, 'El escrow de testnet no está configurado.', 'TRUSTLESS_WORK_UNAVAILABLE');
    }
    const body: unknown = req.body;
    if (!isRecord(body) || !isOperation(body.operation) || !isRecord(body.payload)) {
      return sendError(res, 400, 'La operación de escrow no es válida.', 'INVALID_ESCROW_REQUEST');
    }
    const baseUrl = (env.TRUSTLESS_WORK_API_URL ?? 'https://dev.api.trustlesswork.com').replace(/\/$/, '');
    const endpoint = OPERATIONS[body.operation];
    try {
      const upstream = await fetcher(`${baseUrl}${endpoint.path}`, {
        method: endpoint.method,
        headers: { 'Content-Type': 'application/json', 'x-api-key': env.TRUSTLESS_WORK_API_KEY },
        body: JSON.stringify(body.payload),
      });
      const upstreamBody: unknown = await upstream.json();
      if (!upstream.ok) return sendError(res, upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502, 'Trustless Work rechazó la operación.', 'TRUSTLESS_WORK_ERROR');
      return res.status(upstream.status).json(upstreamBody);
    } catch {
      return sendError(res, 502, 'No se pudo conectar con Trustless Work.', 'TRUSTLESS_WORK_UNREACHABLE');
    }
  });

  router.get('/status', async (req: Request, res: Response) => {
    if (!env.TRUSTLESS_WORK_API_KEY) return sendError(res, 503, 'El escrow de testnet no está configurado.', 'TRUSTLESS_WORK_UNAVAILABLE');
    const escrowId = typeof req.query.escrowId === 'string' ? req.query.escrowId : '';
    if (!escrowId) return sendError(res, 400, 'Falta el identificador del escrow.', 'INVALID_ESCROW_REQUEST');
    const baseUrl = (env.TRUSTLESS_WORK_API_URL ?? 'https://dev.api.trustlesswork.com').replace(/\/$/, '');
    const query = new URLSearchParams({ contractIds: JSON.stringify([escrowId]), validateOnChain: 'true' });
    try {
      const upstream = await fetcher(`${baseUrl}/helper/get-escrow-by-contract-ids?${query}`, {
        headers: { 'x-api-key': env.TRUSTLESS_WORK_API_KEY },
      });
      const upstreamBody: unknown = await upstream.json();
      if (!upstream.ok) return sendError(res, upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502, 'Trustless Work rechazó la consulta.', 'TRUSTLESS_WORK_ERROR');
      return res.status(upstream.status).json(upstreamBody);
    } catch {
      return sendError(res, 502, 'No se pudo conectar con Trustless Work.', 'TRUSTLESS_WORK_UNREACHABLE');
    }
  });

  return router;
}

export const trustlessWorkRoutes = createTrustlessWorkRoutes();
