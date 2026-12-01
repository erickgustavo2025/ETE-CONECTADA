'use client';

import { useEffect, useState } from 'react';

// EC-161: o portal abre /previa/entrar#<passe>. O fragmento não vai ao
// servidor; esta página o envia por POST para virar cookie e some com ele do
// endereço antes de abrir a prévia.
export default function EnterPreview() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const pass = location.hash.slice(1);
    history.replaceState(null, '', location.pathname);
    if (!pass) {
      setFailed(true);
      return;
    }
    fetch('/previa/sessao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pass }),
    })
      .then((response) => {
        if (response.ok) location.replace('/previa');
        else setFailed(true);
      })
      .catch(() => setFailed(true));
  }, []);
  return (
    <main id="conteudo" className="preview-notice container">
      {failed ? (
        <>
          <h1>Não foi possível abrir a prévia</h1>
          <p>
            O link pode ter expirado. Volte ao portal, em Personalização do
            site, e use <strong>Salvar e abrir prévia</strong> de novo.
          </p>
        </>
      ) : (
        <p role="status">Abrindo a prévia do site…</p>
      )}
    </main>
  );
}
