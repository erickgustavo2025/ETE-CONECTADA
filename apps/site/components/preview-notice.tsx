import type { PreviewResult } from '../lib/preview';

// EC-161: o que aparece em /previa sem uma prévia válida.
const texts = {
  missing: {
    title: 'Prévia só para a Secretaria',
    body: 'Para conferir o rascunho do site, entre no portal, abra Personalização do site e use Salvar e abrir prévia.',
  },
  expired: {
    title: 'A prévia expirou',
    body: 'O link vale por uma hora e só enquanto a sessão no portal estiver aberta. Entre no portal e use Salvar e abrir prévia de novo.',
  },
  unavailable: {
    title: 'Prévia indisponível',
    body: 'O portal não respondeu. Tente de novo em alguns minutos.',
  },
} as const;

export default function PreviewNotice({
  status,
}: {
  status: Exclude<PreviewResult['status'], 'ok'>;
}) {
  const text = texts[status];
  return (
    <main id="conteudo" className="preview-notice container">
      <h1>{text.title}</h1>
      <p>{text.body}</p>
      <a className="ete-button ete-button--secondary" href="/">
        Ir para o site
      </a>
    </main>
  );
}
