'use client';

// EC-161: faixa fixa da prévia privada, para ninguém confundir o rascunho
// com o site publicado. "Sair da prévia" apaga o cookie e volta ao site.
export default function PreviewBar({ expiresAt }: { expiresAt: string }) {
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
        onClick={() => {
          void fetch('/previa/sessao', { method: 'DELETE' }).finally(() =>
            location.assign('/'),
          );
        }}
      >
        Sair da prévia
      </button>
    </div>
  );
}
