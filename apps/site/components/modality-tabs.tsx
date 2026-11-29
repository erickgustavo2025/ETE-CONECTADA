'use client';

import { useId, useState, type ReactNode } from 'react';
import type { Modalidade } from '../content/escola';

const labels: Record<Modalidade, string> = {
  INTEGRADO: 'Integrado',
  SUBSEQUENTE: 'Subsequente',
};

// Abas acessíveis (setas do teclado) para alternar entre as modalidades.
export default function ModalityTabs({
  panels,
  label,
}: {
  panels: Record<Modalidade, ReactNode>;
  label: string;
}) {
  const id = useId();
  const order: Modalidade[] = ['INTEGRADO', 'SUBSEQUENTE'];
  const [active, setActive] = useState<Modalidade>('INTEGRADO');

  return (
    <div className="tabs">
      <div className="tab-list" role="tablist" aria-label={label}>
        {order.map((mode, index) => (
          <button
            key={mode}
            type="button"
            role="tab"
            id={`${id}-tab-${mode}`}
            aria-controls={`${id}-panel-${mode}`}
            aria-selected={active === mode}
            tabIndex={active === mode ? 0 : -1}
            className="tab"
            onClick={() => setActive(mode)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')
                return;
              const next = order[(index + 1) % order.length];
              setActive(next);
              document.getElementById(`${id}-tab-${next}`)?.focus();
            }}
          >
            {labels[mode]}
          </button>
        ))}
      </div>
      {order.map((mode) => (
        <div
          key={mode}
          role="tabpanel"
          id={`${id}-panel-${mode}`}
          aria-labelledby={`${id}-tab-${mode}`}
          hidden={active !== mode}
          className="tab-panel"
        >
          {panels[mode]}
        </div>
      ))}
    </div>
  );
}
