# ETE Conectada

[Português](README.md) · **English**

ETE Conectada brings together the public website and student portal of ETE Advogado José David Gil Rodrigues. Students can generate a PDF enrollment certificate, and recipients can verify it by scanning a QR code. School staff manage enrollments and website content.

- Site: [www2.etegilrodrigues.com.br](https://www2.etegilrodrigues.com.br/)
- Portal: [portal.etegilrodrigues.com.br](https://portal.etegilrodrigues.com.br/)

Both applications run in Docker containers on a VPS using Dokploy and a PostgreSQL database hosted on Neon. See [Production](#production) for access and issuance settings.

## Features

- Public school website with a link to the portal and content managed by school staff.
- First access using student ID and date of birth, a parent name check when listed in the school record, CPF registration, email confirmation, password creation and login.
- Password recovery via a verified email address, ending previous sessions.
- Students can generate, view and download a PDF enrollment certificate.
- Public QR code verification without exposing CPF, birth date or the PDF.
- Staff dashboard for enrollments, classes, issued certificates and cancellations.

Repository layout:

| Folder        | Contents                                            |
| ------------- | --------------------------------------------------- |
| `apps/site`   | Public school website                               |
| `apps/portal` | Student and staff portal                            |
| `shared`      | Styles, fonts and visual assets shared by both apps |

Both apps use Next.js and TypeScript. The portal uses PostgreSQL with Prisma for queries and migrations.

## Run locally

For local PostgreSQL, the DevOps class and sample accounts, follow the [team setup guide](docs/ambiente-local.md).

Use Node.js 26 as specified in `.nvmrc`. With nvm, run `nvm use` at the repository root. Install dependencies in your clone:

```bash
npm ci --ignore-scripts
```

### Configure the portal database

Use a development database. Create a limited role for the portal and apply migrations with the maintenance credentials. The [database guide](apps/portal/prisma/README.md) covers the commands and `DATABASE_URL` settings.

The development and build commands generate the Prisma client automatically.

When updating an existing installation, stop the portal before migrating and restart with the updated code. The connection time zone fix ends sessions and invalidates previous links and previews while preserving accounts and school records. See the [upgrade procedure](docs/seguranca/horarios-banco.md).

### Start the apps

Open two terminals at the project root:

```bash
# Terminal 1
npm run dev:site
```

```bash
# Terminal 2
npm run dev:portal
```

- Site: [localhost:3000](http://localhost:3000)
- Portal: [localhost:3001/login](http://localhost:3001/login)

To connect from another device on the same network, set `NEXT_PUBLIC_LAN_HOST` to your machine’s IP address in `apps/site/.env.local` and `apps/portal/.env.local`, for example `192.168.1.120`. Restart both servers and open that address with the app’s port.

### Try first access

Students enter their student ID and date of birth. If a parent is listed in their school record, the portal also asks for the full name of either parent. Students then provide their CPF, email address and password twice. When email delivery is configured, the confirmation link activates the account. Login accepts CPF or email.

The name is an additional check. Students should contact the school office if the information does not match. See [Access and document delivery](docs/acesso-e-documentos.md) for the rules and limits.

Set `RESEND_API_KEY` and `EMAIL_FROM` to send the confirmation link by email. Without these variables, the link appears on screen only in development so you can test activation.

### Reset a password

Select **Esqueci minha senha** on the login screen. The link expires after 30 minutes. Sign in again after resetting the password. Students who lose access to their email should contact the school office.

Email delivery requires `RESEND_API_KEY`, `EMAIL_FROM` and `PORTAL_PUBLIC_URL`, the portal origin, for example `http://localhost:3002` in development. Password recovery never displays test links. If delivery is unavailable, the portal still gives a generic response to protect account privacy. See the [access rules](docs/acesso-e-documentos.md) for limits and configuration.

Three sample students are available for testing. See the [isolated testing guide](docs/testes-isolados.md) for disposable database setup and the [database guide](apps/portal/prisma/README.md) for enrollments and permissions. Seeding and tests use this separate database instead of the application’s Neon instance.

## Enrollment certificates

With school issuance enabled, students complete the entire process in the portal:

1. At `/declaracao`, select **Gerar declaração** and confirm the state and municipality of birth.
2. The server checks the account, enrollment and validity dates before generating the PDF.
3. Open or download the certificate. A new certificate supersedes the previous one for the same enrollment.
4. Recipients scan the QR code to check the document status. The [public verification page](docs/verificacao-publica.md) partially masks the name.

Staff can view the original and cancel certificates at `/secretaria/declaracoes`. This area requires a staff account.

When school issuance is disabled, students submit requests and staff prepare paper documents and confirm when they are ready for collection.

Both workflows require an active enrollment verified by the school office within the recorded validity period. The PDF period must match the record. Older records start unverified. Importing a student does not confirm enrollment. See [enrollment status and validity](docs/vigencia-matriculas.md).

In the original workflow, staff can generate up to 100 certificates per batch, one per student. The integrated program uses 100% attendance as instructed by the school office. Students confirm their state and municipality of birth in the request. Existing details are prefilled for review. Changes in the editor apply only to that draft. See the [completion guide](docs/declaracao-vinculo/preenchimento.md).

The [templates and fictional example](output/pdf/) are available for review. The subsequent technical program uses a separate template with course, module, term and class calendar dates, without attendance information. See the [issuance study](docs/declaracao-vinculo/viabilidade.md).

The [database guide](apps/portal/prisma/README.md) covers JSON backup imports and staff access. The [XLS importer](docs/importacao-nucleo.md) validates files, applies confirmed changes and preserves enrollment history through the development API. Staff choose the integrated or subsequent program in the portal menu. For the latter, set up class and intake calendars first and review module and term discrepancies in the preview.

## Available checks

The [Docker guide](docs/docker.md) describes how to build and test the site and portal images separately. Production access and issuance remain disabled until the [required settings](#production) are configured.

See the [quality guide](docs/qualidade.md) for type checks, linting and formatting.

These commands run without a database:

```bash
npm run test:unit
npm run test:guards
npm run build
npm run audit:dependencies
```

Unit tests cover first access, passwords and login and registration inputs. Prisma generates its client without querying the database. Guard tests reject unsafe test configurations. The build compiles both apps and the audit reports dependency issues. See [dependency triage](docs/seguranca/dependencias.md) for known alerts and assessments.

For database and end-to-end tests, first follow the [isolated testing guide](docs/testes-isolados.md):

```bash
npm run test:schema
npm run test:access-throttle
npm run test:integration
# Only on a fresh database with no seed or other records:
npm run test:cleanup
```

Integration tests run imports, attempt limits, registration, password reset, certificates, sessions, production safeguards and database checks in sequence with fictional data. See the [access attempt guide](docs/seguranca/limites-acesso.md) for limits and time windows. The tests start and stop their own portal. Run them without another Next.js process in the same directory. `test:cleanup` checks that the new database is empty.

Run `npm run test:browser` against the same disposable database to test the UI in Chromium. The suite covers first access, confirmation recovery, password reset, login, logout and a certificate request through collection approval. See the [browser testing guide](docs/testes-navegador.md) for installation and report handling. CI also runs this suite.

[GitHub Actions](.github/workflows/ci.yml) builds both apps, applies migrations and runs integration tests in temporary PostgreSQL on PRs to `main` and pushes to `main`, `feature/...` or `codex/...`. Each database is removed after the run. Workflows are checked before building. See the [CI security guide](docs/seguranca/workflows.md) for permissions and PR precautions.

[Dependabot](.github/dependabot.yml) proposes weekly updates for review before merging. The [dependency audit](.github/workflows/dependency-audit.yml) runs weekly and on demand.

## Production

[compose.vps.yaml](compose.vps.yaml) starts the website and portal images published to GHCR. Three portal variables control live access:

| Variable                    | Value    | Purpose                                                 |
| --------------------------- | -------- | ------------------------------------------------------- |
| `HTTPS_VERIFIED`            | `true`   | Confirms that the HTTPS proxy has been checked          |
| `PORTAL_ACCESS_MODE`        | `school` | Enables login and first access after HTTPS verification |
| `DECLARATION_ISSUANCE_MODE` | `school` | Enables student issuance and public QR verification     |

Without these settings, the portal blocks access and issuance. Enable school issuance only after the school approves the templates. See the [Dokploy guide](docs/operacao/dokploy.md) for the full configuration.

### Run a release

Use the [portal migration and rollback procedure](docs/operacao/migracoes-release.md) to prepare database maintenance and check compatibility with the previous version. Follow the [operational checklist](docs/operacao/monitoramento.md) to verify services and identify failures. For incident response and handover, see the [incident and maintenance guide](docs/operacao/incidentes-e-manutencao.md).

Use the [monitoring dashboard](docs/operacao/painel-monitoramento.md) to track the live site. The [load test](docs/teste-carga.md) measures concurrent capacity in the lab.

## Contributing

Follow the project on the [public Trello board](https://trello.com/b/KKqYSBZ8). The team tracks tasks on [Trello ETE CONECTADA](https://trello.com/b/gOjNklJZ/ete-conectada). Pick one task at a time, work on a separate branch and open a PR for review before merging into `main`. Coordinate changes to the database, dependencies and shared code with the other developer.

The [contribution guide](docs/contribuicao.md) describes commands and review steps. Use the [PR template](.github/PULL_REQUEST_TEMPLATE.md) to explain the change and how you tested it. The [feature security guide](docs/seguranca/verificacao-por-funcionalidade.md) covers access and misuse tests for each change.

## Next steps

- Validate both import flows with the school and add export support. The JSON backup importer remains separate.
- Review certificate templates, first access protection and account recovery with the school.
- Identify requirements for other documents such as certificates, transcripts and diplomas.
- Monitor how students and staff use the portal.
- Prepare the platform for other schools.

## Files and data

Keep settings and credentials in `.env.local`. Student backups, spreadsheets, documents containing real data and meeting files stay outside Git. Keep only the references and fictional example allowed by `.gitignore` in `output/pdf`.
