import React from 'react';
import { useFinancial } from '../../context/FinancialContext';
import { MfsActiveTab } from '../../types/financial';

interface Props { onNavigateTab: (tab: MfsActiveTab) => void; }

export const MfsOverviewTab: React.FC<Props> = ({ onNavigateTab }) => {
  const { balances } = useFinancial();
  void onNavigateTab;
  const entries = [
    ['MagnoPoints', 'MP', balances.magnoPointsAvailable],
    ['MagnoCoins', 'MC', balances.magnoCoinsAvailable],
    ['MicroCoins', 'µC', balances.microCoinsAvailable],
  ] as const;
  return (
    <section className="space-y-5 rounded-2xl border border-[#1f2430] bg-[#0a0d14] p-6 text-[#f8f9fa]">
      <div>
        <h2 className="font-audiowide text-lg">Wallet</h2>
        <p className="mt-2 text-sm text-[#a0a5b5]">Los saldos se consultan desde el backend autenticado. No hay valoración fiat configurada.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {entries.map(([name, asset, amount]) => (
          <div key={asset} className="rounded-xl border border-[#1f2430] bg-[#05060a] p-4">
            <div className="text-xs text-[#a0a5b5]">{name}</div>
            <div className="mt-2 text-2xl font-bold">{amount.toLocaleString()} <span className="text-sm">{asset}</span></div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-[#a0a5b5]">
        MP → MC está deshabilitada hasta aprobar tasa, comisión y redondeo. MC → MP está prohibida. Recargas, recompensas y retiros están deshabilitados.
      </div>
    </section>
  );
};
