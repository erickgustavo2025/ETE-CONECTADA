# Limites de tentativas de acesso

O portal recusa rajadas no servidor, antes de verificar senha, filiação ou token. A pausa é temporária e não muda a situação da conta. A resposta usa status `429`, `Retry-After` em segundos e `Cache-Control: no-store`, com uma orientação simples para tentar novamente depois.

| Ação                                              | Orçamento individual                         | Janela     |
| ------------------------------------------------- | -------------------------------------------- | ---------- |
| Login                                             | 10 tentativas por identificador e por conta  | 5 minutos  |
| Login em aparelho que já entrou na conta          | 10 tentativas por aparelho, à parte          | 5 minutos  |
| Primeiro acesso: conferência e início do cadastro | 20 tentativas compartilhadas pela matrícula  | 15 minutos |
| Confirmação do e-mail de cadastro                 | 10 tentativas por token                      | 5 minutos  |
| Solicitação de recuperação                        | 5 tentativas por e-mail, exista conta ou não | 15 minutos |
| Confirmação de recuperação                        | 10 tentativas por token                      | 5 minutos  |

Há também um orçamento da escola inteira para cada fluxo, por minuto. Um fluxo cheio não pausa os outros:

| Fluxo                                   | Entradas por minuto |
| --------------------------------------- | ------------------- |
| Login                                   | 600                 |
| Primeiro acesso e confirmação do e-mail | 600                 |
| Recuperação de senha                    | 300                 |
| Minha conta e biblioteca de imagens     | 300                 |
| Consulta pública de documentos          | 300                 |
| Administração de alunos                 | 120                 |
| Emissão e arquivo de declarações        | 120                 |

Esse orçamento contém trabalho no banco e no cálculo de senha diante de rotação de identificadores. O limite adicional por conta não cobra o orçamento global novamente. As janelas começam na primeira tentativa; uma requisição recusada não estende a pausa individual. Requisições inválidas recusadas na validação inicial continuam sujeitas ao limite de corpo de 4 KB.

CPF e e-mail que pertencem à mesma conta compartilham o limite dessa conta. Um login correto limpa os contadores individuais dos dois identificadores, depois da criação de sessão conferida. A recuperação confirmada também os limpa na transação que troca a senha e revoga as sessões e tokens antigos. O orçamento do fluxo permanece. Os controles anteriores de envio da recuperação — intervalo e quantidade de links — continuam valendo.

## Aparelho que já entrou na conta

Depois de um login correto, o navegador recebe o cookie `__Host-ete_portal_device` (`HttpOnly`, `Secure`, `SameSite=Lax`, 180 dias). Ele leva um número aleatório, o prazo e uma assinatura ligada à conta e à senha atual. Não leva CPF, e-mail nem o identificador da conta.

Esse aparelho gasta tentativas próprias. Quem erra a senha de propósito em outro aparelho não deixa o dono de fora, e a entrada do dono não devolve tentativas a quem está de fora. O cookie não autentica: a senha continua obrigatória e o aparelho também para em 10 erros. Em pausa, ele recebe a recusa na hora e não passa para as tentativas comuns da conta. Trocar a senha esquece os aparelhos; sair da conta, não.

Um aparelho novo ainda espera a pausa se alguém tiver gastado as tentativas da conta. O navegador guarda o cookie da última conta que entrou nele.

## Armazenamento e tempo

Os contadores ficam no PostgreSQL existente, compartilhados entre processos e reinícios. A admissão é uma única instrução SQL, que cobra o orçamento global e depois o individual. Ela é atômica e segura a linha global só dentro do banco, sem esperar a rede; cálculo de senha e envio de e-mail ficam fora dela. Falha do armazenamento recusa a operação com erro genérico; não há fallback que libere acesso.

As chaves dos contadores são HMAC-SHA256, com material aleatório persistente criado pela migração. O portal guarda esse material em memória e cada admissão confere se ele ainda é o do banco. Não se guardam CPF, e-mail, filiação, senha ou token puro nessas tabelas. Isso é pseudonimização, não anonimização nem criptografia do banco: quem comprometer também o material da chave pode testar hipóteses de identificadores. A conta do banco precisa das restrições de acesso e backup previstas para produção.

O limite de cardinalidade é de 20 mil contadores ativos ou ainda não coletados. Ele vale também para tentativas simultâneas: nas últimas mil vagas, cada contador novo entra um por vez, com uma trava exclusiva do PostgreSQL e uma contagem refeita depois dela. Longe do teto essa espera não existe, e quem já tem contador não precisa de vaga. Uma coleta remove expirados no máximo uma vez por minuto, quando há requisições. Os cálculos e gravações de tempo usam epoch e funções SQL do PostgreSQL, evitando diferenças de fuso na representação de timestamps pelo driver. O comportamento geral de datas do restante da aplicação segue a revisão EC-119.

## Verificação e limites

`npm run test:access-throttle` verifica rajadas, normalização, CPF/e-mail alternados, cabeçalhos de IP falsos, isolamento entre alunos, expiração, login correto, recuperação, confirmação de links, dois processos em UTC/Fortaleza, cardinalidade, coleta, rollback e erro do armazenamento. A suíte de navegador verifica a mensagem, teclado e telas pequenas. A preparação usa somente o [banco identificado de teste](../testes-isolados.md).

O helper encerra o portal sintético e remove os contadores técnicos que ele gerou. `test:cleanup` continua somente leitura e confere que não restaram contadores ou registros de pessoas. O estado técnico da chave persiste como configuração, assim como as migrações; não é fixture de aluno.

Os limites iniciais são decisões deste projeto e precisam ser calibrados com tráfego legítimo antes da implantação. Não se usa um bloqueio baixo baseado apenas em IP, pois a escola compartilha rede. Cabeçalhos como `X-Forwarded-For` não alteram esses limites. O proxy confiável, proteção na borda, TLS e observabilidade continuam nas etapas de infraestrutura: este controle não impede sozinho DDoS ou um ataque que consuma todo o orçamento global.

Referências: [OWASP — Login Throttling](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#login-throttling) e [OWASP — Denial of Service](https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html#rate-limiting). A OWASP discute o equilíbrio entre proteção e disponibilidade; não prescreve os números escolhidos para esta escola. O acesso de produção só abre pela [configuração do servidor](../operacao/dokploy.md).
