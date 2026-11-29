// Somente cancelamento especulativo das duas entradas públicas do portal.
// Requisição de navegação, imagem, script ou outro erro continua sendo falha.
export function cancelledEntryPrefetch(request, portalOrigin) {
  const url = new URL(request.url);
  return (
    request.error === 'net::ERR_ABORTED' &&
    request.type === 'fetch' &&
    request.method === 'GET' &&
    request.headers['next-router-prefetch'] === '1' &&
    request.headers.rsc === '1' &&
    url.origin === portalOrigin &&
    ['/cadastro', '/recuperar-acesso'].includes(url.pathname)
  );
}

// O navegador cancela o download em andamento do vídeo de fundo do site ao
// trocar por pedidos parciais ou ao sair da página. Só esse caso é aceito.
export function cancelledBackgroundVideo(request, siteOrigin) {
  const url = new URL(request.url);
  return (
    request.error === 'net::ERR_ABORTED' &&
    request.type === 'media' &&
    request.method === 'GET' &&
    url.origin === siteOrigin &&
    /^\/video\/drone-(480|720)\.mp4$/.test(url.pathname)
  );
}
