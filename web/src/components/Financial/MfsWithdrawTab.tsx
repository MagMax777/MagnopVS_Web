import React from 'react';

export const MfsWithdrawTab: React.FC = () => (
  <section className="rounded-2xl border border-amber-400/40 bg-[#0a0d14] p-6 text-[#f8f9fa]">
    <h2 className="font-audiowide text-lg">Retiros deshabilitados</h2>
    <p className="mt-2 text-sm text-[#a0a5b5]">
      No existe un flujo de pagos y verificación aprobado. No se calculan equivalencias fiat ni se solicitan retiros.
    </p>
  </section>
);
