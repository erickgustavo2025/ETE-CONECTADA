import type { ReactNode } from 'react';
import type { SiteContact } from './site-contact';
import styles from './school-location.module.css';

// Localização e contatos como aparecem no site. A prévia da Personalização
// usa o mesmo componente; só o mapa muda (o portal não incorpora o mapa externo).
export function SchoolLocation({
  contact,
  routeUrl,
  photo,
  map,
}: {
  contact: SiteContact;
  routeUrl: string;
  photo?: { image: ReactNode; caption?: string } | null;
  map: (className: string) => ReactNode;
}) {
  return (
    <div className={styles.wrap}>
      <div className={styles.location}>
        <div className={styles.copy}>
          <span className={styles.label}>COMO CHEGAR</span>
          <h2>Venha nos visitar</h2>
          <p>
            {contact.address}
            <br />
            {contact.locality}
            <br />
            CEP {contact.postalCode}
          </p>
          {contact.reference && (
            <p className={styles.hint}>{contact.reference}</p>
          )}
          {contact.hours && <p>Atendimento {contact.hours}</p>}
          <a
            className="ete-button"
            href={routeUrl}
            target="_blank"
            rel="noreferrer"
          >
            Traçar rota <span aria-hidden="true">↗</span>
          </a>
          {photo && (
            <figure className={styles.photo}>
              {photo.image}
              {photo.caption && <figcaption>{photo.caption}</figcaption>}
            </figure>
          )}
        </div>
        {map(styles.map)}
      </div>
    </div>
  );
}
