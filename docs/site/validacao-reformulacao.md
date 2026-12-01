# Validação da reformulação da Personalização (EC-162)

Conferência de ponta a ponta das EC-158 a EC-161: prévias fiéis ao site, alternância no celular, aviso ao sair, prévia das mídias, cursos, projetos e espaços e a prévia privada do site inteiro. Feita em 01/12/2026, no branch `feature/ec159-identidade`, com portal e site de teste e PostgreSQL descartável.

## O que foi verificado

| Área           | Como foi conferido                                                                                                                                                                                 | Onde                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Publicação     | Rascunho não aparece no site; publicar mostra; publicação repetida e edição concorrente recusadas (409). Fotos e vídeos só publicam liberados.                                                     | `test:site-content`, `site-editor.spec.ts`, `site-integrado.spec.ts`                                   |
| Restauração    | Restaurar uma versão cria nova versão e o site volta a ela; histórico imutável.                                                                                                                    | `test:site-content`, `site-editor.spec.ts`, `site-integrado.spec.ts`                                   |
| Manutenção     | Site e portal em manutenção pelo painel, nas quatro combinações, para visitante, aluno e secretaria. A prévia privada continua disponível durante a manutenção do site.                            | `site-integrado.spec.ts`, `test:portal-maintenance`                                                    |
| Prévias fiéis  | Abertura, números, história, linha do tempo, contatos, cartões de curso e projeto, cartão e página do espaço usam os componentes do site.                                                          | `site-editor.spec.ts`, `courses-editor.spec.ts`, `projects-editor.spec.ts`                             |
| Mídias         | Fotos na ordem escolhida, recorte do site, vídeo com pôster, itens privados ou removidos fora da prévia; recortes na biblioteca.                                                                   | `courses-editor.spec.ts`, `projects-editor.spec.ts`, `media-library.spec.ts`, `site-integrado.spec.ts` |
| Prévia privada | Rascunho no site inteiro com foto da biblioteca; visitante, passe inventado, aluno (403), Sair da prévia e sessão encerrada (logout).                                                              | `site-preview.spec.ts`, `test:site-content`                                                            |
| Celular        | Editar / Prévia em 320 px; links trocam o painel; sem rolagem lateral; prévia do site em 320 px.                                                                                                   | `site-editor.spec.ts`, `site-preview.spec.ts`                                                          |
| Acessibilidade | Telas do site da secretaria em 320, 640, 768, 1024 e 1440 px: sem rolagem lateral, campos com nome acessível, diálogos dentro da tela; botões de 44 px; teclado no editor (marcos, aviso ao sair). | `accessibility.spec.ts`, `site-editor.spec.ts`                                                         |
| Imagem do site | Build de produção e páginas, SVGs dos cursos, retrato e vídeo servidos pelo contêiner.                                                                                                             | `tasks/ferramentas/verificar.sh --docker` (local) e CI                                                 |

## Rodada final (01/12/2026)

- `verificar.sh --docker`: formatação, lint, tipos, unitários, imagem do site e páginas no contêiner, tudo certo.
- Integração: `test:site-content`, `test:media-library` e `test:portal-maintenance` passaram.
- Navegador: os 36 testes passaram (em duas execuções, porque o limite local da suíte é de 6 minutos; o CI divide em três partes).
- WebKit: `test-site-mobile.mjs` passou no build de produção (iPhone SE e iPhone 13: abas, página do espaço e largura da tela), e `site-integrado.spec.ts` passou com a parte de manutenção também no WebKit.

## Desempenho do site

Build de produção (`next build` + `next start`), sem portal (conteúdo próprio do site), Linux x64, Node 26.13.1. Primeira visita: HTML mais os arquivos JS e CSS de `/_next/static` que a página pede. Resposta: 10 pedidos aquecidos em sequência.

| Página                            | Versão           | HTML (gzip) | JS (gzip) | CSS (gzip) | Resposta p50 |
| --------------------------------- | ---------------- | ----------- | --------- | ---------- | ------------ |
| `/`                               | `main` `d1b0fc3` | 11,9 KiB    | 180,7 KiB | 6,2 KiB    | 15 ms        |
| `/`                               | reformulação     | 13,4 KiB    | 181,7 KiB | 6,8 KiB    | 14 ms        |
| `/estrutura/quadra-poliesportiva` | `main` `d1b0fc3` | 4,4 KiB     | 177,9 KiB | 5,6 KiB    | 13 ms        |
| `/estrutura/quadra-poliesportiva` | reformulação     | 4,5 KiB     | 178,0 KiB | 4,7 KiB    | 7 ms         |

A página inicial ganhou cerca de 2 KiB comprimidos (o CSS dos componentes passou a módulos e o HTML traz as classes geradas); a página do espaço ficou menor em CSS. As diferenças de tempo estão dentro da variação de uma máquina local. A medição não simula rede móvel nem o servidor da escola: repetir na VPS antes da publicação oficial.

## O que fica para pessoas (aceite na EC-077)

Estes itens não se resolvem com teste automático e entram no checklist de aceite da EC-077:

1. **Conteúdo aprovado:** textos, fotos, vídeos e créditos com autorização de uso, conferidos pela gestão da escola.
2. **Recortes reais:** com as fotos definitivas, conferir na biblioteca (Editar → Como a foto aparece no site) que nenhum recorte corta o essencial.
3. **Safari e iPhone:** o teste de celular do CI roda no WebKit; conferir num iPhone real a prévia, o carrossel, a galeria e a faixa da prévia.
4. **Domínio definitivo com HTTPS:** a prévia usa `SITE_PUBLIC_URL` do portal e cookie `__Host-` no site. Conferir Salvar e abrir prévia nos domínios oficiais.
5. **Bloqueio de janelas:** se o navegador da secretaria bloquear a aba nova, o link Abrir a prévia em nova aba aparece no editor; conferir no navegador usado na escola.
6. **Desempenho na VPS:** repetir a medição acima no servidor da escola e numa conexão móvel.
