export const siteContactFields = {
  address: { label: 'Endereço', max: 180, required: true },
  locality: { label: 'Bairro, cidade e UF', max: 120, required: true },
  postalCode: { label: 'CEP', max: 9, required: true },
  reference: { label: 'Ponto de referência', max: 180, required: false },
  latitude: { label: 'Latitude', max: 24, required: true },
  longitude: { label: 'Longitude', max: 24, required: true },
  routeUrl: {
    label: 'Link HTTPS da rota (opcional)',
    max: 500,
    required: false,
  },
  hours: { label: 'Horário de atendimento', max: 180, required: false },
  phone: { label: 'Telefone', max: 30, required: false },
  whatsapp: { label: 'WhatsApp', max: 30, required: false },
  email: { label: 'E-mail', max: 254, required: false },
  instagram: { label: 'Usuário do Instagram', max: 31, required: false },
  socialName: { label: 'Nome de outra rede social', max: 60, required: false },
  socialUrl: { label: 'Link HTTPS da outra rede', max: 500, required: false },
  footer: { label: 'Texto do rodapé', max: 200, required: false },
} as const;

export type ContactField = keyof typeof siteContactFields;
export type SiteContact = Record<ContactField, string> & {
  photoMediaId?: string;
};

export const initialSiteContact: SiteContact = {
  address: 'Rodovia BR-101 Sul, km 78, s/n',
  locality: 'Jardim Jordão, Jaboatão dos Guararapes/PE',
  postalCode: '54320-230',
  reference:
    'Em frente ao Posto Padre Cícero, esquina com a Tv. Boanerges Pereira',
  latitude: '-8.1399278',
  longitude: '-34.9460059',
  routeUrl: '',
  hours: '',
  phone: '(81) 3181-2971',
  whatsapp: '(81) 98494-5485',
  email: '',
  instagram: '@ete.iburajordao',
  socialName: '',
  socialUrl: '',
  footer: 'ETE Conectada · Feito por estudantes da escola',
};

export function contactMap({ latitude, longitude, routeUrl }: SiteContact) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  const mapSrc = new URL('https://www.openstreetmap.org/export/embed.html');
  mapSrc.searchParams.set(
    'bbox',
    [lon - 0.006, lat - 0.004, lon + 0.006, lat + 0.004].join(','),
  );
  mapSrc.searchParams.set('layer', 'mapnik');
  mapSrc.searchParams.set('marker', [lat, lon].join(','));
  return {
    mapSrc: mapSrc.href,
    routeUrl:
      routeUrl ||
      `https://www.google.com/maps/dir/?api=1&destination=${lat}%2C${lon}`,
  };
}

export function contactLinks(contact: SiteContact) {
  const digits = contact.whatsapp.replace(/\D/g, '');
  const phone = contact.phone.replace(/[^+\d]/g, '');
  return [
    { label: `Telefone ${contact.phone}`, href: phone && `tel:${phone}` },
    {
      label: `WhatsApp ${contact.whatsapp}`,
      href:
        digits &&
        `https://wa.me/${contact.whatsapp.startsWith('+') ? digits : `55${digits}`}`,
    },
    { label: contact.email, href: contact.email && `mailto:${contact.email}` },
    {
      label: `Instagram ${contact.instagram}`,
      href:
        contact.instagram &&
        `https://www.instagram.com/${contact.instagram.replace(/^@/, '')}/`,
    },
    { label: contact.socialName, href: contact.socialUrl },
  ].filter(({ href }) => href);
}
