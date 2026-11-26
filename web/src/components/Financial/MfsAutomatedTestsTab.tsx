import React from 'react';

export const MfsAutomatedTestsTab: React.FC = () => (
  <section className="rounded-2xl border border-slate-400/30 bg-[#0a0d14] p-6 text-[#f8f9fa]">
    <h2 className="font-audiowide text-lg">Pruebas financieras no disponibles</h2>
    <p className="mt-2 text-sm text-[#a0a5b5]">
      No se simulan movimientos, equivalencias fiat ni conversiones en el navegador. La verificación Wallet requiere pruebas backend y una base local aislada; ninguna integración remota se ejecuta aquí.
    </p>
  </section>
);
