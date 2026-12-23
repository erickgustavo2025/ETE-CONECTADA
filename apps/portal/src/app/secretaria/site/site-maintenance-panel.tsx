'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  defaultMaintenanceMessage,
  siteMaintenanceMessageLimit,
} from '../../../../../../shared/site-content/site-maintenance';
import { defaultPortalMaintenanceMessage } from '../../../../../../shared/site-content/portal-maintenance';
import type { siteMaintenanceOperation } from '@/lib/site-maintenance';
import { useConfirm } from '@/components/confirm-dialog';
import styles from './site-editor.module.css';

type Maintenance = Awaited<ReturnType<typeof siteMaintenanceOperation>>;

// O mesmo painel controla a manutenção do site (EC-154) e a do portal para
// os alunos (EC-151); muda só o serviço e os textos.
const kinds = {
  site: {
    url: '/api/secretaria/site/manutencao',
    title: 'Manutenção do site público',
    defaultMessage: defaultMaintenanceMessage,
    enabledNotice: 'Manutenção do site ativada.',
    disabledNotice: 'Site público disponível.',
    confirmOn: {
      title: 'Colocar o site em manutenção?',
      message: 'Quem abrir o site verá o aviso no lugar das páginas.',
      action: 'Mostrar o aviso',
      danger: true,
    },
    confirmOff: {
      title: 'Encerrar a manutenção do site?',
      message: 'O site volta a aparecer para todos.',
      action: 'Encerrar manutenção',
    },
    stateOn: 'O site está em manutenção.',
    stateOff: 'O site está disponível.',
    toggle: 'Mostrar aviso de manutenção no site',
  },
  portal: {
    url: '/api/secretaria/manutencao',
    title: 'Manutenção do portal do aluno',
    defaultMessage: defaultPortalMaintenanceMessage,
    enabledNotice:
      'Manutenção do portal ativada. Alunos veem o aviso; a secretaria continua com acesso.',
    disabledNotice: 'Portal disponível para os alunos.',
    confirmOn: {
      title: 'Colocar o portal em manutenção?',
      message: 'Alunos não conseguirão pedir declarações nem mudar a conta.',
      action: 'Colocar em manutenção',
      danger: true,
    },
    confirmOff: {
      title: 'Encerrar a manutenção do portal?',
      message: 'O portal volta a funcionar para os alunos.',
      action: 'Encerrar manutenção',
    },
    stateOn: 'O portal está em manutenção para os alunos.',
    stateOff: 'O portal está disponível para os alunos.',
    toggle: 'Colocar o portal em manutenção para os alunos',
  },
} as const;

export default function SiteMaintenancePanel({
  kind = 'site',
}: {
  kind?: keyof typeof kinds;
}) {
  const text = kinds[kind];
  const [current, setCurrent] = useState<Maintenance | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState<string>(text.defaultMessage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [conflict, setConflict] = useState(false);
  const { ask, confirmation } = useConfirm();
  const panel = useRef<HTMLDetailsElement>(null);

  async function request(set: boolean) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(text.url, {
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
      setMessage(result.state.message || text.defaultMessage);
      if (set)
        setNotice(
          result.state.enabled ? text.enabledNotice : text.disabledNotice,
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

  // Aberto antes de a página terminar de carregar (clique antes da hidratação):
  // o onToggle não chegou a rodar, então consulta o estado agora.
  useEffect(() => {
    if (panel.current?.open) void request(false);
    // Só na montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await ask(enabled ? text.confirmOn : text.confirmOff))
      void request(true);
  }

  return (
    <>
      <details
        ref={panel}
        className={styles.form}
        suppressHydrationWarning
        onToggle={(event) => {
          if (event.currentTarget.open && !current && !busy && !error)
            void request(false);
        }}
      >
        <summary>{text.title}</summary>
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
            <p>{current.state.enabled ? text.stateOn : text.stateOff}</p>
            <label className={styles.spaceVisibility}>
              <input
                type="checkbox"
                checked={enabled}
                disabled={busy || conflict}
                onChange={(event) => setEnabled(event.target.checked)}
              />
              {text.toggle}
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
                      {event.enabled
                        ? `Ativada · ${event.message}`
                        : 'Encerrada'}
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
      {confirmation}
    </>
  );
}
