import React, { useEffect, useState } from 'react';
import type { UnsignedTransaction, WalletKind } from '../../core/chain/ports';
import { buildTransactionSummary, isDemoTransaction } from '../../core/chain/signingValidation';
import { TEXTOS_FIRMA } from '../../textos/campo';
import { DemoBadge } from '../DemoBadge';
import { Escuchar } from './Escuchar';

export interface PantallaFirmaAccesibleProps {
  isOpen: boolean;
  transaction: UnsignedTransaction;
  walletKind?: WalletKind;
  onConfirm: (pin: string) => void | Promise<void>;
  onCancel: () => void;
  /** Se conserva solo para compatibilidad; nunca decide lo que se muestra ni lo que se firma. */
  serverText?: string;
}

export const PantallaFirmaAccesible: React.FC<PantallaFirmaAccesibleProps> = ({
  isOpen,
  transaction,
  walletKind = 'device',
  onConfirm,
  onCancel,
  serverText: _serverText,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const pinLength = walletKind === 'card' ? 6 : 4;
  const summary = buildTransactionSummary(transaction);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError('');
      setSending(false);
    }
  }, [isOpen, transaction]);

  useEffect(() => {
    if (!isOpen) return;
    const avoidEnter = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', avoidEnter);
    return () => window.removeEventListener('keydown', avoidEnter);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const enterDigit = (digit: string) => {
    setError('');
    setPin((current) => (current.length < pinLength ? `${current}${digit}` : current));
  };

  const confirm = async () => {
    if (pin.length !== pinLength) {
      setError(TEXTOS_FIRMA.pinIncompleto);
      return;
    }
    setSending(true);
    setError('');
    try {
      await onConfirm(pin);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : TEXTOS_FIRMA.desconocida);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#032517]/75 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="firma-titulo"
    >
      <div className="w-full max-w-md max-h-[94vh] overflow-y-auto rounded-3xl bg-[#fcf9f3] border-2 border-[#032517] shadow-2xl">
        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="firma-titulo" className="text-2xl font-black text-[#032517] leading-tight">
                {TEXTOS_FIRMA.titulo}
              </h2>
              {isDemoTransaction(transaction) && (
                <div className="mt-2"><DemoBadge detail="Esta confirmación usa datos de demostración." /></div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#032517] bg-white p-4">
            <p className="text-xl font-bold leading-snug text-[#1c1c18] line-clamp-2">{summary}</p>
          </div>

          <Escuchar texto={summary} />

          <div aria-label={TEXTOS_FIRMA.pin} className="flex flex-col gap-3">
            <p className="text-lg font-bold text-[#032517]">{TEXTOS_FIRMA.pin}</p>
            <div className="flex justify-center gap-2" aria-live="polite">
              {Array.from({ length: pinLength }, (_, index) => (
                <span
                  key={index}
                  className="w-12 h-14 rounded-xl border-2 border-[#032517] bg-white flex items-center justify-center text-2xl font-black"
                  aria-label={index < pin.length ? 'Número escrito' : 'Número vacío'}
                >
                  {index < pin.length ? '•' : ''}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Teclado de PIN">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => enterDigit(digit)}
                  className="min-h-14 rounded-2xl border-2 border-[#032517] bg-white text-[#032517] text-2xl font-black active:scale-95"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPin('')}
                className="min-h-14 rounded-2xl border-2 border-[#032517] bg-[#fff0eb] text-[#6c1900] text-lg font-bold active:scale-95"
              >
                {TEXTOS_FIRMA.limpieza}
              </button>
              <button
                type="button"
                onClick={() => enterDigit('0')}
                className="min-h-14 rounded-2xl border-2 border-[#032517] bg-white text-[#032517] text-2xl font-black active:scale-95"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((current) => current.slice(0, -1))}
                className="min-h-14 rounded-2xl border-2 border-[#032517] bg-[#fff0eb] text-[#6c1900] text-lg font-bold active:scale-95"
                aria-label="Borrar el último número"
              >
                ←
              </button>
            </div>
          </div>

          {error && <p className="text-lg font-bold text-[#6c1900]" role="alert">{error}</p>}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={sending}
              className="min-h-14 rounded-full border-2 border-[#032517] bg-white px-3 text-[#032517] text-lg font-bold leading-snug line-clamp-2 active:scale-95"
            >
              {TEXTOS_FIRMA.botonCancelar}
            </button>
            <button
              type="button"
              onClick={confirm}
              disabled={sending}
              className="min-h-14 rounded-full bg-[#032517] px-3 text-white text-lg font-bold leading-snug line-clamp-2 active:scale-95 disabled:opacity-60"
            >
              {sending ? 'Esperando...' : TEXTOS_FIRMA.confirmar}
            </button>
          </div>

          <p className="text-base leading-snug text-[#424843]">
            {TEXTOS_FIRMA.cancelarTitulo} {TEXTOS_FIRMA.cancelar}
          </p>
        </div>
      </div>
    </div>
  );
};

