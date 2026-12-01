import Image from 'next/image';
import {
  mediaSource,
  type PublicMediaItem,
} from '../../../shared/media/public-media';
import type { PublishedIdentityMedia } from '../../../shared/site-content/site-identity';
import {
  contactLinks,
  initialSiteContact,
  type SiteContact,
} from '../../../shared/site-content/site-contact';
import CrossAppLink from '../../../shared/navigation/cross-app-link';
import { escola } from '../content/escola';

type Portal = { href: string; developmentPort?: number } | null;

const sections = [
  { hash: '#sobre', label: 'A escola' },
  { hash: '#cursos', label: 'Cursos' },
  { hash: '#estrutura', label: 'Estrutura' },
  { hash: '#projetos', label: 'Projetos' },
  { hash: '#localizacao', label: 'Como chegar' },
];

export function BrandImage({
  item,
  ...fallback
}: {
  item?: PublicMediaItem;
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  priority?: boolean;
}) {
  return item ? (
    <img
      className={fallback.className}
      src={mediaSource(item)}
      alt={item.altText}
      width={item.width ?? fallback.width}
      height={item.height ?? fallback.height}
    />
  ) : (
    <Image {...fallback} />
  );
}

function StateMarks({ identity }: { identity?: PublishedIdentityMedia }) {
  return (
    <div className="state-marks">
      <span className="government-mark">
        <BrandImage
          item={identity?.governmentLogo}
          src="/images/governo.png"
          alt="Governo de Pernambuco"
          width={500}
          height={500}
        />
      </span>
      <span className="state-divider" />
      <BrandImage
        item={identity?.stateFlag}
        className="state-flag"
        src="/images/bandeira.png"
        alt="Bandeira de Pernambuco"
        width={500}
        height={333}
      />
    </div>
  );
}

// home: '/' no site publicado; '/previa' na prévia da secretaria (EC-161).
export function SiteHeader({
  portal,
  identity,
  home = '/',
}: {
  portal: Portal;
  identity?: PublishedIdentityMedia;
  home?: string;
}) {
  const links = sections.map((section) => ({
    href: home + section.hash,
    label: section.label,
  }));
  return (
    <>
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <div className="pe-stripe" aria-hidden="true" />
      <div className="identity-bar">
        <div className="container">
          <span>Educação em Pernambuco</span>
          <BrandImage
            item={identity?.stateFlag}
            className="state-flag"
            src="/images/bandeira.png"
            alt="Bandeira de Pernambuco"
            width={500}
            height={333}
          />
        </div>
      </div>
      <header className="site-header">
        <div className="container header-inner">
          <a
            className="brand"
            href={home}
            aria-label="ETE Conectada, página inicial"
          >
            <BrandImage
              item={identity?.siteLogo}
              src="/images/ete-conectada-light.svg"
              width={330}
              height={152}
              alt="ETE Conectada"
              priority
            />
          </a>
          <nav aria-label="Navegação principal" className="main-nav">
            <ul className="nav-links">
              {links.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
            {portal && (
              <CrossAppLink
                className="header-button ete-button ete-button--header"
                href={portal.href}
                developmentPort={portal.developmentPort}
              >
                <Image
                  className="entry-icon"
                  src="/icons/login.png"
                  width={800}
                  height={800}
                  alt=""
                />
                Acessar portal
              </CrossAppLink>
            )}
          </nav>
        </div>
        <nav aria-label="Seções do site" className="mobile-nav">
          <ul className="container">
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
    </>
  );
}

export function SiteFooter({
  schoolName = escola.nome,
  contact = initialSiteContact,
  identity,
}: {
  schoolName?: string;
  contact?: SiteContact;
  identity?: PublishedIdentityMedia;
}) {
  const links = contactLinks(contact);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <p className="footer-title">{schoolName.toUpperCase()}</p>
          <p className="footer-text">
            {contact.address}
            <br />
            {contact.locality}, CEP {contact.postalCode}
          </p>
        </div>
        {(links.length > 0 || contact.hours) && (
          <div>
            <p className="footer-title">CONTATO</p>
            {contact.hours && <p className="footer-text">{contact.hours}</p>}
            {links.map(({ href, label }) => (
              <p className="footer-text" key={label}>
                <a href={href} rel="noreferrer">
                  {label}
                </a>
              </p>
            ))}
          </div>
        )}
        <StateMarks identity={identity} />
      </div>
      {contact.footer && (
        <div className="container footer-bottom">
          <small>{contact.footer}</small>
        </div>
      )}
      <div className="pe-stripe" aria-hidden="true" />
    </footer>
  );
}
