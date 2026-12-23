'use client';

import PortalFrame from '@/components/portal-frame';

// Falha ao montar uma página, como banco fora do ar. Não mostra o erro técnico.
export default function PageError() {
  return (
    <PortalFrame>
      <main id="conteudo" tabIndex={-1} className="confirmation-page">
        <section className="confirmation-card" role="alert">
          <h1>Não foi possível abrir a página</h1>
          <p>
            Aguarde um pouco e tente de novo. Se continuar, avise a secretaria.
          </p>
          <button
            className="ete-button"
            type="button"
            onClick={() => window.location.reload()}
          >
            Tentar de novo
          </button>
        </section>
      </main>
    </PortalFrame>
  );
}
