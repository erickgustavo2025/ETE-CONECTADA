'use client';

import { useEffect, useState } from 'react';
import { parseEnrollmentTotals } from '../../../shared/enrollment-totals.mjs';
import { matriculasDeReferencia } from '../content/escola';
import type { SchoolNumbers } from '../lib/portal';

export default function EnrollmentNumbers({
  initial,
  live,
}: {
  initial: SchoolNumbers | null;
  live: boolean;
}) {
  const [current, setCurrent] = useState(initial);

  useEffect(() => {
    if (!live) return;
    const destination = new URL('/numeros-ao-vivo', location.origin);
    destination.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout>;
    let delay = 1000;
    let disposed = false;

    function connect() {
      socket = new WebSocket(destination);
      socket.addEventListener('message', (message) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(message.data);
          setCurrent(parseEnrollmentTotals(payload.numbers));
          delay = 1000;
        } catch {
          socket.close();
        }
      });
      socket.addEventListener('close', () => {
        if (disposed) return;
        setCurrent(null);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      });
    }

    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      socket.close();
    };
  }, [live]);

  const numbers = current ?? matriculasDeReferencia;
  return (
    <>
      <li className="number-main">
        <strong>{numbers.total.toLocaleString('pt-BR')}</strong>
        <span>
          {current
            ? 'estudantes matriculados'
            : `matrículas em ${matriculasDeReferencia.periodo}`}
        </span>
      </li>
      <li>
        <strong>{numbers.integrado.toLocaleString('pt-BR')}</strong>
        <span>no Integrado</span>
      </li>
      <li>
        <strong>{numbers.subsequente.toLocaleString('pt-BR')}</strong>
        <span>no Subsequente</span>
      </li>
    </>
  );
}
