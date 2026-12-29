import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { UnsignedTransaction } from '../core/chain/ports';
import {
  buildTransactionSummary,
  validateSigningTransaction,
} from '../core/chain/signingValidation';

const demoTransaction = (payload: unknown, summary = 'Texto falso del servidor'): UnsignedTransaction => ({
  xdr: btoa(JSON.stringify(payload)),
  networkPassphrase: 'Yucu Demo ; sin red',
  summary,
});

describe('Pantalla accesible de firma (#97)', () => {
  test('muestra el resumen construido del lote en lugar del texto del servidor', () => {
    const transaction = demoTransaction(
      { op: 'register_lot', req: { code: 'MIEL-001', category: 'Miel' } },
      'El servidor dice que paga una cantidad diferente',
    );

    assert.equal(buildTransactionSummary(transaction), 'Registrar el lote MIEL-001 de Miel.');
  });

  test('rechaza un contrato o operación desconocida en demostración', () => {
    const transaction = demoTransaction({
      op: 'unknown_contract',
      contract: 'CUNKNOWN',
    });

    assert.throws(
      () => validateSigningTransaction(transaction),
      /Esta operación no es de Yucu\. No se firmó\./,
    );
  });

  test('rechaza una salida oculta dentro de la operación', () => {
    const transaction = demoTransaction({
      op: 'register_lot',
      req: { code: 'MIEL-001', category: 'Miel' },
      subinvocation: { transfer: { amount: 100 } },
    });

    assert.throws(
      () => validateSigningTransaction(transaction),
      /Esta operación no es de Yucu\. No se firmó\./,
    );
  });

  test('permite una operación conocida de demostración', () => {
    const transaction = demoTransaction({
      op: 'attest',
      req: { lotCode: 'CAFE-001', schemaId: 'origen-comunitario' },
    });

    assert.doesNotThrow(() => validateSigningTransaction(transaction));
  });
});
