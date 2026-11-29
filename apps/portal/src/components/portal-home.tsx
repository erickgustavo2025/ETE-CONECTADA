'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import LogoutButton from './logout-button';
import { useClientReady } from './use-client-ready';
import {
  StateIdentityBar,
  SchoolFooter,
  PortalNavigationLink,
} from './portal-frame';
import styles from './portal-home.module.css';
import PernambucoArt from '../../../../shared/brand/pernambuco-art';
import { usePathname } from 'next/navigation';
import {
  AreaIcon,
  isCurrentArea,
  SecretaryHome,
  SecretaryNav,
  secretaryAreas,
  type AreaIconName,
} from './secretary-navigation';

type PortalHomeProps = {
  studentName: string | null;
  siteHref?: string;
  siteDevelopmentPort?: number;
  role?: 'student' | 'secretary';
  children?: ReactNode;
  internalPage?: boolean;
};

const services: { title: string; detail: string; icon: AreaIconName }[] = [
  {
    title: 'Declaração de vínculo',
    detail: 'Solicite sua declaração e consulte os documentos disponíveis.',
    icon: 'statement',
  },
  {
    title: 'Histórico escolar',
    detail: 'O histórico escolar será disponibilizado em uma próxima etapa.',
    icon: 'history',
  },
  {
    title: 'Diploma',
    detail: 'O serviço de diploma será disponibilizado em uma próxima etapa.',
    icon: 'diploma',
  },
];

export default function PortalHome({
  studentName,
  siteHref,
  siteDevelopmentPort,
  role = 'student',
  children,
  internalPage = false,
}: PortalHomeProps) {
  const ready = useClientReady();
  const pathname = usePathname();
  const secretary = role === 'secretary';
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedService, setSelectedService] = useState<number | null>(null);
  const menuRef = useRef<HTMLDialogElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuReturnFocusRef = useRef<HTMLButtonElement | null>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = menuRef.current;
    if (!dialog) return;
    if (menuOpen && !dialog.open) {
      dialog.showModal();
      menuCloseRef.current?.focus();
    } else if (!menuOpen && dialog.open) {
      dialog.close();
      (menuReturnFocusRef.current ?? menuTriggerRef.current)?.focus();
    }
  }, [menuOpen]);

  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <StateIdentityBar />
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <button
            ref={menuTriggerRef}
            className={styles.menuTrigger}
            type="button"
            onClick={(event) => {
              menuReturnFocusRef.current = event.currentTarget;
              setMenuOpen(true);
            }}
            aria-label="Abrir menu de serviços"
            aria-expanded={menuOpen}
            aria-controls="portal-menu"
            disabled={!ready}
          >
            <Image
              src="/icons/menu.png"
              alt=""
              width={800}
              height={800}
              priority
            />
            <span className={styles.headerActionLabel}>Menu</span>
          </button>
          <div className={styles.headerBrand}>
            <Image
              src="/images/ete-conectada-light.svg"
              alt="ETE Conectada"
              width={330}
              height={152}
            />
          </div>
          <div className={styles.headerRight}>
            <PortalNavigationLink
              destination={internalPage ? 'home' : 'site'}
              siteHref={siteHref}
              siteDevelopmentPort={siteDevelopmentPort}
            />
          </div>
        </div>
      </header>

      {secretary && <SecretaryNav />}

      <main id="conteudo" tabIndex={-1} className={styles.main}>
        {children ??
          (secretary ? (
            <SecretaryHome name={studentName} />
          ) : (
            <>
              <section
                className={styles.welcome}
                aria-labelledby="welcome-title"
              >
                <div className={styles.welcomeCopy}>
                  <span className={styles.welcomeBadge}>
                    SEU ESPAÇO NA ESCOLA
                  </span>
                  <h1 id="welcome-title">
                    Olá,
                    <br />
                    <span>{studentName || 'estudante'}</span>
                    <span className={styles.greetingDot}>.</span>
                  </h1>
                  <p>Bom ter você por aqui.</p>
                  <p className={styles.help}>
                    Solicite documentos e acompanhe o atendimento da escola pelo
                    menu de serviços.
                  </p>
                  <button
                    className={styles.welcomeAction}
                    type="button"
                    onClick={(event) => {
                      menuReturnFocusRef.current = event.currentTarget;
                      setMenuOpen(true);
                    }}
                    aria-expanded={menuOpen}
                    aria-controls="portal-menu"
                    disabled={!ready}
                  >
                    Abrir serviços <span aria-hidden="true">→</span>
                  </button>
                </div>
                <div className={styles.brandPanel}>
                  <PernambucoArt className={styles.welcomeArt} />
                  <div className={styles.panelCaption}>
                    <span>Da nossa ETE. Para você.</span>
                    <Image
                      src="/images/ete-jose-david-gil-rodrigues-logo.png"
                      alt="Logo da escola"
                      width={657}
                      height={544}
                    />
                  </div>
                </div>
              </section>
              <p className={styles.developmentNote}>
                <AreaIcon name="statement" />
                <span>
                  <strong>Declaração de vínculo</strong>
                  <br />
                  Gere sua declaração pelo portal. Abra ou baixe o PDF na sua
                  lista de solicitações.
                </span>
              </p>
            </>
          ))}
      </main>

      <SchoolFooter />
      <dialog
        id="portal-menu"
        ref={menuRef}
        className={styles.menuDialog}
        aria-labelledby="menu-title"
        onCancel={() => setMenuOpen(false)}
        onClick={(event) => {
          if (event.target === menuRef.current) setMenuOpen(false);
        }}
      >
        <div className={styles.drawer}>
          <div className={styles.drawerTop}>
            <div>
              <span className={styles.eyebrow}>ETE CONECTADA</span>
              <h2 id="menu-title">Menu do portal</h2>
            </div>
            <button
              ref={menuCloseRef}
              className={styles.closeButton}
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Fechar menu"
            >
              ×
            </button>
          </div>
          <p className={styles.drawerIntro}>
            {secretary ? 'Áreas da secretaria' : 'Serviços da escola'}
          </p>
          <div className={styles.menuServices}>
            {secretary
              ? [
                  ...secretaryAreas,
                  {
                    href: '/conta',
                    menu: 'Minha conta',
                    icon: 'account' as const,
                  },
                ].map((area) => (
                  <a
                    className={styles.menuService}
                    key={area.href}
                    href={area.href}
                    aria-current={
                      isCurrentArea(pathname, area.href) ? 'page' : undefined
                    }
                    onClick={() => setMenuOpen(false)}
                  >
                    <span className={styles.serviceIcon} aria-hidden="true">
                      <AreaIcon name={area.icon} />
                    </span>
                    <span>{area.menu}</span>
                  </a>
                ))
              : services.map((service, index) =>
                  index === 0 ? (
                    <a
                      className={styles.menuService}
                      key={service.title}
                      href="/declaracao"
                      aria-current={
                        isCurrentArea(pathname, '/declaracao')
                          ? 'page'
                          : undefined
                      }
                      onClick={() => setMenuOpen(false)}
                    >
                      <span className={styles.serviceIcon} aria-hidden="true">
                        <AreaIcon name={service.icon} />
                      </span>
                      <span>{service.title}</span>
                    </a>
                  ) : (
                    <button
                      className={styles.menuService}
                      type="button"
                      key={service.title}
                      onClick={() =>
                        setSelectedService((current) =>
                          current === index ? null : index,
                        )
                      }
                      aria-expanded={selectedService === index}
                      aria-controls="service-details"
                      data-selected={selectedService === index}
                    >
                      <span className={styles.serviceIcon} aria-hidden="true">
                        <AreaIcon name={service.icon} />
                      </span>
                      <span>{service.title}</span>
                    </button>
                  ),
                )}
            {!secretary && (
              <a
                className={styles.menuService}
                href="/conta"
                aria-current={
                  isCurrentArea(pathname, '/conta') ? 'page' : undefined
                }
                onClick={() => setMenuOpen(false)}
              >
                <span className={styles.serviceIcon} aria-hidden="true">
                  <AreaIcon name="account" />
                </span>
                <span>Minha conta</span>
              </a>
            )}
          </div>
          {!secretary && (
            <div
              id="service-details"
              className={styles.menuNote}
              role="status"
              aria-live="polite"
            >
              {selectedService === null ? (
                'Selecione um serviço para saber mais.'
              ) : (
                <>
                  <strong>{services[selectedService].title}</strong>
                  <p>{services[selectedService].detail}</p>
                </>
              )}
            </div>
          )}
          <div className={styles.drawerFooter}>
            <LogoutButton />
          </div>
        </div>
      </dialog>
    </div>
  );
}
