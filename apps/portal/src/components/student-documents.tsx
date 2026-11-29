'use client';
import { useEffect, useState } from 'react';
import {
  documentStateLabels,
  type DocumentSearchResult,
} from '@/lib/document-search-types';
import styles from './document-registry.module.css';

const date = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Recife',
  }).format(new Date(value));
const tone: Record<string, 'ok' | 'blocked' | 'neutral'> = {
  ISSUED: 'ok',
  CANCELLED: 'blocked',
};

// Declarações do aluno direto na ficha, sem trocar de tela.
export default function StudentDocuments({ studentId }: { studentId: string }) {
  const [result, setResult] = useState<DocumentSearchResult | null>(null),
    [error, setError] = useState(''),
    [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch('/api/secretaria/documentos/busca', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: 'documents', studentId, page: 1 }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Não foi possível consultar as declarações.',
          );
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error && e.name === 'Error'
              ? e.message
              : 'Não foi possível consultar as declarações.',
          );
      });
    return () => controller.abort();
  }, [studentId, open]);
  if (!open)
    return (
      <p className={styles.actions}>
        <button
          type="button"
          className="ete-button ete-button--secondary"
          onClick={() => setOpen(true)}
        >
          Mostrar declarações
        </button>
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!result) return <p role="status">Consultando declarações…</p>;
  if (!result.total)
    return <p className={styles.hint}>Nenhuma declaração emitida ainda.</p>;
  return (
    <>
      <p className={styles.hint}>
        {result.total === 1
          ? '1 declaração.'
          : `${result.total} declarações${result.total > result.documents.length ? `; mostrando as ${result.documents.length} mais recentes` : ''}.`}
      </p>
      <ul className={styles.rows} aria-label="Declarações do aluno">
        {result.documents.map((d) => (
          <li className={styles.compactRow} key={d.id}>
            <span
              className={styles.badge}
              data-tone={tone[d.state] ?? 'neutral'}
            >
              {documentStateLabels[d.state]}
            </span>
            <span>
              {d.className} · {d.period} · registrada em {date(d.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
