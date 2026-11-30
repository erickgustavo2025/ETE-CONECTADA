# Manutenção do portal (EC-151)

A secretaria pode colocar o portal em manutenção para os alunos sem perder o próprio acesso. O controle fica em **Site → Personalização do site → Manutenção do portal do aluno**, ao lado do controle do site público (EC-154). Os dois são independentes: o site pode estar no ar com o portal em manutenção, e o contrário.

## O que para e o que continua

| Durante a manutenção                                                                            | Situação                                                                        |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Páginas de aluno (`/`, `/declaracao`, `/conta` etc.)                                            | Mostram "Portal em manutenção" com o aviso                                      |
| Serviços de aluno (`/api/conta`, `/api/declaracao`, `/api/registration`, `/api/password-reset`) | Respondem 503 com o aviso e `Retry-After: 300`                                  |
| Entrada (`/login`)                                                                              | Continua, com o aviso em destaque                                               |
| Área e serviços da secretaria                                                                   | Continuam, com uma faixa dizendo que o portal está em manutenção para os alunos |
| Verificação pública por QR (`/validar`, `/api/documentos/verificacao`)                          | Continua                                                                        |
| Rotas públicas que o site usa (`/api/publico/*`)                                                | Continuam                                                                       |

O bloqueio é conferido no servidor: os serviços de aluno passam por `withApiCanonicalPath`, e as páginas pelo layout do portal. Se o banco não responder ao consultar o estado, o portal segue como se não houvesse manutenção.

## Registro

`portal_maintenance_events` guarda cada mudança com autor, data, estado e aviso, no mesmo formato da manutenção do site. A tabela não aceita alteração nem exclusão; o papel do portal só tem `SELECT, INSERT`. Mudar exige a revisão vista (409 se outra pessoa mudou antes) e passa por uma trava. Reenviar o mesmo estado não cria evento. O aviso tem de 3 a 400 caracteres.

O estado fica em memória por até 5 segundos em cada processo do portal; quem muda o estado limpa essa memória no mesmo processo.

## Publicação

Aplicar a migração `20261130150000_portal_maintenance` e reaplicar os privilégios do papel do portal (`npm run db:provision-runtime`).

## Verificação

- `test:portal-maintenance`: acesso da secretaria, 409, reenvio sem evento, serviços de aluno em 503, secretaria, rotas públicas e QR abertos, páginas com aviso, retomada ao desligar e histórico imutável.
- `site-integrado.spec.ts` (EC-153): os dois painéis e as quatro combinações de manutenção para visitante, aluno e secretaria.
