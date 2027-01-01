'use client';
import { usePathname, useRouter } from 'next/navigation';
import {
  handOffSearch,
  handOffStatus,
  type HandedStatus,
} from './search-handoff';
import { useClientReady } from './use-client-ready';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './secretary-navigation.module.css';

export type AreaIconName =
  | 'home'
  | 'statement'
  | 'students'
  | 'upload'
  | 'clock'
  | 'account'
  | 'history'
  | 'site'
  | 'diploma'
  | 'help';

const iconPaths: Record<AreaIconName, ReactNode> = {
  site: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M3 9h18M7 13h10M7 16h6" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8v.4M12 16.8v.2" />
    </>
  ),
  home: (
    <>
      <path d="m3 10 9-7 9 7M5 9v12h14V9" />
      <path d="M9 21v-8h6v8" />
    </>
  ),
  statement: (
    <>
      <path d="M6 3.5h8l4 4V21H6z" />
      <path d="M14 3.5V8h4M9 12h6M9 16h6" />
    </>
  ),
  students: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
      <path d="M15.5 4.8a3.4 3.4 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
      <path d="M4 15v4.5h16V15" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6" />
    </>
  ),
  history: (
    <>
      <path d="M4.5 4.5h12a3 3 0 0 1 3 3V20h-12a3 3 0 0 0-3 1z" />
      <path d="M4.5 4.5V21M8.5 9h7M8.5 13h7" />
    </>
  ),
  diploma: (
    <>
      <path d="M4 4.5h16v11H4zM8 8.5h8M8 11.5h6" />
      <path d="M12 15.5v6l2.5-2 2.5 2v-6" />
    </>
  ),
};

export function AreaIcon({
  name,
  size = 24,
}: {
  name: AreaIconName;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {iconPaths[name]}
    </svg>
  );
}

// Áreas de trabalho da secretaria, na ordem em que aparecem na barra, no menu
// e nos atalhos da página inicial.
export const secretaryAreas: {
  href: string;
  label: string;
  menu: string;
  title: string;
  detail: string;
  icon: AreaIconName;
}[] = [
  {
    href: '/secretaria/declaracoes',
    label: 'Declarações',
    menu: 'Declaração de vínculo',
    title: 'Declarações dos alunos',
    detail: 'Consultar, conferir e cancelar declarações emitidas.',
    icon: 'statement',
  },
  {
    href: '/secretaria/alunos',
    label: 'Alunos',
    menu: 'Alunos e acesso',
    title: 'Alunos e turmas',
    detail: 'Encontrar alunos, abrir turmas e bloquear ou liberar acessos.',
    icon: 'students',
  },
  {
    href: '/secretaria/importacao/integrado',
    label: 'Importar integrado',
    menu: 'Importar alunos do integrado',
    title: 'Planilha do integrado',
    detail: 'Atualizar alunos e turmas com a planilha .xls do integrado.',
    icon: 'upload',
  },
  {
    href: '/secretaria/importacao/subsequente',
    label: 'Importar subsequente',
    menu: 'Importar alunos do subsequente',
    title: 'Planilha do subsequente',
    detail: 'Atualizar alunos e turmas com a planilha .xls do subsequente.',
    icon: 'upload',
  },
  {
    href: '/secretaria/historico',
    label: 'Histórico',
    menu: 'Histórico de ações',
    title: 'Histórico da secretaria',
    detail: 'Ver quem fez cada alteração e quando.',
    icon: 'clock',
  },
  {
    href: '/secretaria/site',
    label: 'Site',
    menu: 'Personalização do site',
    title: 'Personalização do site',
    detail: 'Editar, publicar e restaurar o nome e a história da escola.',
    icon: 'site',
  },
  {
    href: '/secretaria/ajuda',
    label: 'Ajuda',
    menu: 'Como fazer',
    title: 'Como fazer',
    detail: 'Passo a passo das tarefas mais comuns da secretaria.',
    icon: 'help',
  },
];

export function isCurrentArea(pathname: string | null, href: string) {
  if (!pathname) return false;
  return href === '/'
    ? pathname === '/'
    : pathname === href || pathname.startsWith(href + '/');
}

// Barra fixa abaixo do cabeçalho: a secretaria troca de área com um clique e
// sempre sabe em qual está.
export function SecretaryNav() {
  const pathname = usePathname();
  const list = useRef<HTMLUListElement>(null);
  // No celular a barra rola de lado: deixa a área atual à vista.
  useEffect(() => {
    const element = list.current;
    const current = element?.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
    if (!element || !current || element.scrollWidth <= element.clientWidth)
      return;
    element.scrollLeft = Math.max(
      0,
      (current.parentElement?.offsetLeft ?? 0) - 16,
    );
  }, [pathname]);
  const items = [
    { href: '/', label: 'Início', icon: 'home' as const },
    ...secretaryAreas,
  ];
  return (
    <nav className={styles.nav} aria-label="Áreas da secretaria">
      <ul className={styles.navList} ref={list}>
        {items.map((item) => {
          const current = isCurrentArea(pathname, item.href);
          return (
            <li key={item.href}>
              <a
                className={styles.navLink}
                href={item.href}
                aria-current={current ? 'page' : undefined}
              >
                <AreaIcon name={item.icon} size={18} />
                <span>{item.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// Página inicial da secretaria: busca rápida de aluno e atalhos para cada
// tarefa, sem precisar abrir o menu.
type Pending = {
  unconfirmed: number;
  registrationBlocked: number;
  loginBlocked: number;
  issuanceBlocked: number;
};
const pendingItems: {
  key: keyof Pending;
  status: HandedStatus;
  one: string;
  many: string;
  detail: string;
}[] = [
  {
    key: 'unconfirmed',
    status: 'UNCONFIRMED',
    one: 'aluno com matrícula a conferir',
    many: 'alunos com matrícula a conferir',
    detail: 'Só pedem declaração depois da conferência.',
  },
  {
    key: 'registrationBlocked',
    status: 'REGISTRATION_BLOCKED',
    one: 'aluno sem primeiro acesso liberado',
    many: 'alunos sem primeiro acesso liberado',
    detail: 'Não conseguem criar a conta no portal.',
  },
  {
    key: 'loginBlocked',
    status: 'LOGIN_BLOCKED',
    one: 'aluno com acesso bloqueado',
    many: 'alunos com acesso bloqueado',
    detail: 'Não conseguem entrar no portal.',
  },
  {
    key: 'issuanceBlocked',
    status: 'ISSUANCE_BLOCKED',
    one: 'aluno sem novas declarações',
    many: 'alunos sem novas declarações',
    detail: 'Bloqueio manual ou aguardando nova turma.',
  },
];

// Quadro com o que precisa de atenção; cada número abre a lista filtrada.
function PendingPanel() {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/secretaria/pendencias', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error();
        if (!controller.signal.aborted) setPending(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  const total = pending
    ? pending.unconfirmed +
      pending.registrationBlocked +
      pending.loginBlocked +
      pending.issuanceBlocked
    : 0;
  return (
    <section className={styles.pending} aria-labelledby="pending-title">
      <div className={styles.pendingHead}>
        <div>
          <span className={styles.pendingEyebrow}>PAINEL DO DIA</span>
          <h2 id="pending-title">O que precisa de atenção</h2>
        </div>
        <p className={styles.pendingSummary} role="status">
          {failed
            ? 'Não foi possível consultar agora.'
            : !pending
              ? 'Consultando…'
              : total
                ? `${total} ${total === 1 ? 'caso' : 'casos'} para olhar`
                : 'Tudo em dia'}
        </p>
      </div>
      <ul className={styles.pendingList}>
        {pendingItems.map((item) => {
          const value = pending?.[item.key] ?? null;
          const clear = value === 0;
          const content = (
            <>
              <span className={styles.pendingIcon} aria-hidden="true">
                <PendingIcon name={item.key} />
              </span>
              <span className={styles.pendingNumber}>
                {value === null ? '–' : value}
              </span>
              <span className={styles.pendingLabel}>
                {value === 1 ? item.one : item.many}
              </span>
              <small>{clear ? 'Nada pendente aqui.' : item.detail}</small>
              {!clear && value !== null && (
                <span className={styles.pendingGo} aria-hidden="true">
                  Ver alunos →
                </span>
              )}
            </>
          );
          return (
            <li key={item.key}>
              {value && value > 0 ? (
                <button
                  type="button"
                  className={styles.pendingItem}
                  data-tone={
                    item.key === 'unconfirmed' ||
                    item.key === 'registrationBlocked'
                      ? 'warn'
                      : 'blocked'
                  }
                  onClick={() => {
                    handOffStatus(item.status);
                    router.push('/secretaria/alunos');
                  }}
                >
                  {content}
                </button>
              ) : (
                <div
                  className={styles.pendingItem}
                  data-tone={value === null ? 'loading' : 'clear'}
                >
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PendingIcon({ name }: { name: keyof Pending }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === 'unconfirmed' ? (
        <>
          <path d="M9 4h6v3H9zM7 5.5H5.5V21h13V5.5H17" />
          <path d="m9 14 2 2 4-4" />
        </>
      ) : name === 'registrationBlocked' ? (
        <>
          <circle cx="10" cy="8" r="4" />
          <path d="M3.5 20.5a6.5 6.5 0 0 1 11-4.7M18 14v6M15 17h6" />
        </>
      ) : name === 'loginBlocked' ? (
        <>
          <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5" />
        </>
      ) : (
        <>
          <path d="M6 3.5h8l4 4V21H6z" />
          <path d="M14 3.5V8h4M9.5 12.5l5 5M14.5 12.5l-5 5" />
        </>
      )}
    </svg>
  );
}

export function SecretaryHome({ name }: { name: string | null }) {
  const router = useRouter();
  const ready = useClientReady();
  return (
    <section className={styles.home} aria-labelledby="welcome-title">
      <div className={styles.homeIntro}>
        <span className={styles.badge}>PORTAL DA SECRETARIA</span>
        <h1 id="welcome-title">
          Olá, <span>{name || 'secretaria'}</span>.
        </h1>
        <p>O que você precisa fazer agora?</p>
      </div>
      <form
        className={styles.quickSearch}
        role="search"
        aria-label="Buscar aluno"
        onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem(
            'student-query',
          ) as HTMLInputElement;
          if (!input.reportValidity()) return;
          handOffSearch('alunos', input.value);
          router.push('/secretaria/alunos');
        }}
      >
        <label htmlFor="home-student-search">Buscar aluno</label>
        <div className={styles.quickSearchRow}>
          <input
            id="home-student-search"
            name="student-query"
            type="search"
            required
            minLength={2}
            maxLength={180}
            autoComplete="off"
            placeholder="Ex.: Maria ou 3711533"
            aria-describedby="home-student-search-help"
          />
          <button type="submit" className="ete-button" disabled={!ready}>
            Buscar
          </button>
        </div>
        <p id="home-student-search-help">
          Abre a lista de alunos já com o resultado. De lá você vê a turma, os
          bloqueios e as declarações do aluno.
        </p>
      </form>
      <PendingPanel />
      <h2 className={styles.tasksTitle}>Tarefas da secretaria</h2>
      <ul className={styles.tasks}>
        {[
          ...secretaryAreas,
          {
            href: '/conta',
            title: 'Conta e senha',
            detail: 'Trocar sua senha ou o e-mail de acesso.',
            icon: 'account' as const,
          },
        ].map((area) => (
          <li key={area.href}>
            <a className={styles.task} href={area.href}>
              <span className={styles.taskIcon}>
                <AreaIcon name={area.icon} />
              </span>
              <strong>{area.title}</strong>
              <span className={styles.taskDetail}>{area.detail}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
