'use client';

import { useEffect, useState } from 'react';
import { parseEnrollmentTotals } from '../../../shared/enrollment-totals.mjs';
import { SchoolNumber } from '../../../shared/site-content/school-numbers';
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
      <SchoolNumber
        main
        value={numbers.total.toLocaleString('pt-BR')}
        label={
          current
            ? 'estudantes matriculados'
            : `matrículas em ${matriculasDeReferencia.periodo}`
        }
      />
      <SchoolNumber
        value={numbers.integrado.toLocaleString('pt-BR')}
        label="no Integrado"
      />
      <SchoolNumber
        value={numbers.subsequente.toLocaleString('pt-BR')}
        label="no Subsequente"
      />
    </>
  );
}
