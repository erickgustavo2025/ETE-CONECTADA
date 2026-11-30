'use client';

import { useState, type FormEvent } from 'react';
import {
  defaultMaintenanceMessage,
  siteMaintenanceMessageLimit,
} from '../../../../../../shared/site-content/site-maintenance';
import type { siteMaintenanceOperation } from '@/lib/site-maintenance';
import styles from './site-editor.module.css';

type Maintenance = Awaited<ReturnType<typeof siteMaintenanceOperation>>;

export default function SiteMaintenancePanel() {
  const [current, setCurrent] = useState<Maintenance | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState(defaultMaintenanceMessage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(false);

  async function request(set: boolean) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/secretaria/site/manutencao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          set && current
            ? {
                operation: 'set',
                revision: current.state.revision,
                enabled,
                message: enabled ? message : '',
              }
            : { operation: 'read' },
        ),
      });
      const body = await response.json();
      if (!response.ok) {
        setConflict(response.status === 409);
        throw new Error(
          typeof body.error === 'string'
            ? body.error
            : 'Não foi possível consultar a manutenção.',
        );
      }
      const result: Maintenance = body;
      setCurrent(result);
      setConflict(false);
      setEnabled(result.state.enabled);
      setMessage(result.state.message || defaultMaintenanceMessage);
      if (set)
        setNotice(
          result.state.enabled
            ? 'Manutenção do site ativada.'
            : 'Site público disponível.',
        );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atualizar a manutenção.',
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      window.confirm(
        enabled
          ? 'Mostrar o aviso de manutenção no site público?'
          : 'Encerrar a manutenção e voltar a mostrar o site?',
      )
    )
      void request(true);
  }

  return (
    <details
      className={styles.form}
      onToggle={(event) => {
        if (event.currentTarget.open && !current && !busy && !error)
          void request(false);
      }}
    >
      <summary>Manutenção do site público</summary>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
      {(!current || conflict) && error && (
        <button
          type="button"
          className="ete-button ete-button--secondary"
          disabled={busy}
          onClick={() => void request(false)}
        >
          Recarregar manutenção
        </button>
      )}
      {current ? (
        <form className={styles.paragraph} onSubmit={submit}>
          <p>
            {current.state.enabled
              ? 'O site está em manutenção.'
              : 'O site está disponível.'}
          </p>
          <label className={styles.spaceVisibility}>
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy || conflict}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            Mostrar aviso de manutenção no site
          </label>
          {enabled && (
            <label>
              Aviso público
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                required
                minLength={3}
                maxLength={siteMaintenanceMessageLimit}
                disabled={busy || conflict}
              />
            </label>
          )}
          <button
            className="ete-button ete-button--primary"
            disabled={
              busy ||
              conflict ||
              (enabled === current.state.enabled &&
                (!enabled || message.trim() === current.state.message))
            }
          >
            Aplicar manutenção
          </button>
          {current.events.length > 0 && (
            <details>
              <summary>Histórico de manutenção</summary>
              <ul>
                {current.events.map((event) => (
                  <li key={event.revision}>
                    {event.enabled ? `Ativada · ${event.message}` : 'Encerrada'}
                    {' · '}
                    {event.createdBy || 'Secretaria'}
                    {' · '}
                    {new Intl.DateTimeFormat('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                      timeZone: 'America/Recife',
                    }).format(new Date(event.createdAt))}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </form>
      ) : (
        busy && <p role="status">Consultando manutenção…</p>
      )}
    </details>
  );
}
