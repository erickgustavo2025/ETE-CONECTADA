'use client';

import { useState } from 'react';
import { useClientReady } from './use-client-ready';

export function AccountSessions() {
  const ready = useClientReady();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function signOutEverywhere() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/conta/sessoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (response.ok || response.status === 401) {
        window.location.replace('/login');
        return;
      }
      const body = await response.json();
      setError(body.error ?? 'Não foi possível sair agora. Tente novamente.');
    } catch {
      setError('Sem conexão. Confira a internet e tente novamente.');
    }
    setPending(false);
  }

  return (
    <section aria-labelledby="account-sessions">
      <h2 id="account-sessions">Aparelhos conectados</h2>
      <p>
        Use se você esqueceu a conta aberta em outro computador ou celular. Você
        também sai deste aparelho e entra de novo com a mesma senha.
      </p>
      {error && (
        <p role="alert" className="document-notice">
          {error}
        </p>
      )}
      <button
        type="button"
        className="ete-button ete-button--secondary"
        disabled={!ready || pending}
        onClick={signOutEverywhere}
      >
        {pending ? 'Saindo…' : 'Sair de todos os aparelhos'}
      </button>
    </section>
  );
}
