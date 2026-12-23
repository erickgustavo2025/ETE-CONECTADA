'use client';

import { useEffect, useState } from 'react';

// EC-161: faixa fixa da prévia privada, para ninguém confundir o rascunho
// com o site publicado. "Sair da prévia" apaga o cookie e volta ao editor.
export default function PreviewBar({
  expiresAt,
  editorHref,
}: {
  expiresAt: string;
  editorHref: string | null;
}) {
  // Antes de a página terminar de carregar, o toque se perderia sem aviso.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const until = new Date(expiresAt).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <div className="preview-bar" role="region" aria-label="Prévia do site">
      <p>
        <strong>Prévia do rascunho salvo.</strong>
        <span className="preview-bar-detail">
          {' '}
          O site ainda não mostra estas mudanças.
        </span>{' '}
        Válida até {until}.
      </p>
      <button
        type="button"
        className="ete-button ete-button--secondary"
        disabled={!ready}
        onClick={() => {
          void fetch('/previa/sessao', { method: 'DELETE' }).finally(() => {
            // O portal abre a prévia em outra aba: fechar esta devolve a pessoa
            // ao editor como ela deixou. Se o navegador não deixar fechar
            // (endereço aberto à mão), esta aba vai para o editor.
            window.close();
            location.assign(editorHref ?? '/');
          });
        }}
      >
        Sair da prévia
      </button>
    </div>
  );
}
