import React from 'react';

export const MfsAdminControlCenter: React.FC = () => (
  <section className="rounded-2xl border border-amber-400/40 bg-[#0a0d14] p-6 text-[#f8f9fa]">
    <h2 className="font-audiowide text-lg">Controles financieros deshabilitados</h2>
    <p className="mt-2 text-sm text-[#a0a5b5]">
      No se calculan reservas fiat ni se editan tasas, comisiones, retiros o ledger desde el frontend. La configuración económica requiere aprobación y operación administrativa segura en backend.
    </p>
  </section>
);
