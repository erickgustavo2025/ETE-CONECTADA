'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  ImportContextView,
  ImportCounts,
  ImportInspection,
  ImportPreviewView,
  RepeaterChoice,
} from '@/lib/sheet-import-view';
import { useFormValidation } from './use-form-validation';
import ImportPreview from './import-preview';
import ImportRepeaters from './import-repeaters';
import styles from './integrated-import.module.css';
import { useRouter } from 'next/navigation';
import ClassConfirmation from './class-confirmation';
import { handOffClass } from './search-handoff';

class ImportRequestError extends Error {}

type SelectedFile = { name: string; base64: string };
type DialogAction = 'confirm' | 'discard' | { href: string };
const button = 'ete-button';
const secondary = 'ete-button ete-button--secondary';
function readFile(file: File, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    signal.addEventListener('abort', abort, { once: true });
    reader.onloadend = () => signal.removeEventListener('abort', abort);
    reader.onabort = () =>
      reject(new DOMException('Leitura cancelada.', 'AbortError'));
    reader.onerror = () =>
      reject(
        new Error('Não foi possível ler o arquivo. Selecione-o novamente.'),
      );
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}
export default function SchoolImport({
  mode,
}: {
  mode: 'INTEGRADO' | 'SUBSEQUENTE';
}) {
  const subsequent = mode === 'SUBSEQUENTE',
    modeLabel = subsequent ? 'subsequente' : 'integrado';
  const [file, setFile] = useState<SelectedFile | null>(null);
  const [inspection, setInspection] = useState<ImportInspection | null>(null);
  const [contexts, setContexts] = useState<ImportContextView[]>([]);
  const [preview, setPreview] = useState<ImportPreviewView | null>(null);
  const [result, setResult] = useState<ImportCounts | null>(null);
  const [busy, setBusy] = useState<'inspect' | 'preview' | 'confirm' | null>(
    null,
  );
  const [error, setError] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [action, setAction] = useState<DialogAction | null>(null);
  const [identityAccepted, setIdentityAccepted] = useState(false);
  const [calendarAccepted, setCalendarAccepted] = useState(false);
  const [repeaters, setRepeaters] = useState<RepeaterChoice[]>([]);
  const [repeatersAccepted, setRepeatersAccepted] = useState(false);
  const [imported, setImported] = useState<ImportContextView[]>([]),
    [confirming, setConfirming] = useState<ImportContextView | null>(null),
    [classNotice, setClassNotice] = useState('');
  const router = useRouter();
  const [chosenName, setChosenName] = useState(''),
    [dragging, setDragging] = useState(false);
  const calendarDiffers = !!preview?.calendarComparisons?.some(
    (c) => c.differs,
  );
  const fileRef = useRef<HTMLInputElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    cancelButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null),
    request = useRef<AbortController | null>(null);
  const busyRef = useRef(false),
    dirtyRef = useRef(false);
  const validation = useFormValidation('import-form-error');
  const dirty = !!file && !result;
  const step = result ? 4 : preview ? 3 : inspection ? 2 : 1;
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current || busyRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const navigate = (event: MouseEvent) => {
      if (
        (!dirtyRef.current && !busyRef.current) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const target =
        event.target instanceof Element
          ? event.target.closest('a[href]')
          : null;
      if (
        !(target instanceof HTMLAnchorElement) ||
        target.target === '_blank' ||
        target.download
      )
        return;
      const url = new URL(target.href);
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.href === location.href ||
        (url.hash && url.pathname === location.pathname)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (!busyRef.current) {
        returnFocus.current = target;
        setAction({ href: target.href });
      }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', navigate, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', navigate, true);
    };
  }, []);
  useEffect(() => {
    if (action && !dialog.current?.open) {
      dialog.current?.showModal();
      cancelButton.current?.focus();
    }
    if (!action && dialog.current?.open) {
      dialog.current.close();
      returnFocus.current?.focus();
    }
  }, [action]);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  function openDialog(value: DialogAction) {
    returnFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setIdentityAccepted(false);
    setCalendarAccepted(false);
    setRepeatersAccepted(false);
    setAction(value);
  }
  function reset() {
    request.current?.abort();
    setFile(null);
    setInspection(null);
    setContexts([]);
    setRepeaters([]);
    setPreview(null);
    setResult(null);
    setError('');
    setSessionExpired(false);
    validation.reset();
    setAction(null);
    if (fileRef.current) fileRef.current.value = '';
    setChosenName('');
  }
  async function send<T>(
    body: Record<string, unknown>,
    controller: AbortController,
  ) {
    const response = await fetch('/api/secretaria/importacao', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, format: 'school-header-v1' }),
      cache: 'no-store',
    });
    const value = await response.json();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403)
        setSessionExpired(true);
      if (body.action === 'confirm' && response.status === 409) {
        setAction(null);
        setPreview(null);
      }
      throw new ImportRequestError(
        value.error ||
          'Não foi possível concluir. Confira os dados e tente novamente.',
      );
    }
    return value as T;
  }
  async function inspectFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validation.ready || busyRef.current) return;
    const form = event.currentTarget;
    if (!validation.validate(form)) return;
    const selected = fileRef.current?.files?.[0];
    if (!selected) return;
    if (
      !/\.xls$/i.test(selected.name) ||
      selected.size < 512 ||
      selected.size > 2 * 1024 * 1024
    ) {
      validation.reject('file', 'Escolha um XLS binário de até 2 MiB.', form);
      return;
    }
    busyRef.current = true;
    setBusy('inspect');
    setError('');
    setSessionExpired(false);
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const base64 = await readFile(selected, controller.signal);
      const value = await send<ImportInspection>(
        { action: 'inspect', mode, fileBase64: base64 },
        controller,
      );
      if (!controller.signal.aborted) {
        setFile({ name: selected.name, base64 });
        setInspection(value);
        setContexts(
          value.sheets.map((s) => ({
            sheetName: s.sheetName,
            courseLabel: s.courseLabel,
            stage: s.stage,
            scopeId: s.scopeId || '',
            className: s.classCode || '',
            periodLabel: s.periodLabel || '',
            sourceChoice: 'header',
            confirmed: false,
            bindings: {},
          })),
        );
      }
    } catch (e) {
      if (request.current === controller)
        setError(
          controller.signal.aborted
            ? 'Leitura interrompida. Tente novamente.'
            : e instanceof ImportRequestError
              ? e.message
              : 'Não foi possível ler o arquivo. Confira a conexão e tente novamente.',
        );
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        busyRef.current = false;
        setBusy(null);
      }
    }
  }
  function updateContext(index: number, patch: Partial<ImportContextView>) {
    setRepeaters([]);
    setContexts((previous) =>
      previous.map((context, i) =>
        i === index ? { ...context, ...patch, confirmed: false } : context,
      ),
    );
    validation.reset();
    setError('');
  }
  async function createPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validation.ready || busyRef.current || !file) return;
    if (!validation.validate(event.currentTarget)) return;
    busyRef.current = true;
    setBusy('preview');
    setError('');
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const value = await send<ImportPreviewView>(
        {
          action: 'preview',
          ...(repeaters.length
            ? {
                repeaters: repeaters.map(
                  ({ enrollmentId, sheetName, version }) => ({
                    enrollmentId,
                    sheetName,
                    version,
                  }),
                ),
              }
            : {}),
          mode,
          fileBase64: file.base64,
          contexts,
        },
        controller,
      );
      if (!controller.signal.aborted) setPreview(value);
    } catch (e) {
      setError(
        controller.signal.aborted
          ? 'Prévia interrompida. Tente novamente.'
          : e instanceof ImportRequestError
            ? e.message
            : 'Não foi possível gerar a prévia. Confira a conexão e tente novamente.',
      );
    } finally {
      clearTimeout(timeout);
      busyRef.current = false;
      setBusy(null);
    }
  }
  async function apply() {
    if (
      busyRef.current ||
      !preview ||
      !file ||
      preview.counts.conflicts ||
      (preview.counts.identityChanges && !identityAccepted) ||
      (calendarDiffers && !calendarAccepted) ||
      (!!preview?.placements?.length && !repeatersAccepted)
    )
      return;
    busyRef.current = true;
    setBusy('confirm');
    setError('');
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 150000);
    try {
      const value = await send<ImportCounts>(
        {
          action: 'confirm',
          ...(repeaters.length
            ? {
                repeaters: repeaters.map(
                  ({ enrollmentId, sheetName, version }) => ({
                    enrollmentId,
                    sheetName,
                    version,
                  }),
                ),
              }
            : {}),
          acceptRepeaterPlacements: repeatersAccepted,
          mode,
          contexts,
          fileBase64: file.base64,
          token: preview.token,
          confirmed: true,
          acceptIdentityChanges: identityAccepted,
          acceptCalendarDifferences: calendarAccepted,
        },
        controller,
      );
      setResult(value);
      setImported(contexts);
      setClassNotice('');
      setAction(null);
      setPreview(null);
      setFile(null);
      setInspection(null);
      setContexts([]);
      setRepeaters([]);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      setError(
        e instanceof ImportRequestError
          ? e.message
          : 'Resultado não confirmado. Mantenha a prévia e repita a confirmação: o mesmo envio não será aplicado duas vezes.',
      );
    } finally {
      clearTimeout(timeout);
      busyRef.current = false;
      setBusy(null);
    }
  }
  return (
    <section
      className={`document-page ${styles.page}`}
      aria-labelledby="import-title"
    >
      <p className={styles.eyebrow}>
        SECRETARIA · ALUNOS DO {modeLabel.toUpperCase()}
      </p>
      <h1 id="import-title" ref={heading} tabIndex={-1}>
        Importar alunos do {modeLabel}
      </h1>
      <noscript>
        <p className="document-notice">
          Para continuar, ative o JavaScript ou procure a secretaria.
        </p>
      </noscript>
      <p className="document-intro">
        Confira as turmas e as diferenças antes de atualizar os cadastros.
      </p>
      <ol className={styles.steps} aria-label="Etapas da importação">
        {['Arquivo', 'Turmas', 'Conferência', 'Resultado'].map(
          (name, index) => (
            <li
              key={name}
              aria-current={step === index + 1 ? 'step' : undefined}
            >
              <span>{index + 1}</span>
              {name}
            </li>
          ),
        )}
      </ol>
      <div className={styles.feedback} aria-live="polite" role="status">
        {busy
          ? {
              inspect: 'Lendo o arquivo…',
              preview: 'Preparando a prévia…',
              confirm: 'Aplicando a importação…',
            }[busy]
          : ''}
      </div>
      {busy && busy !== 'confirm' && (
        <button
          className={secondary}
          type="button"
          onClick={() => request.current?.abort()}
        >
          Cancelar leitura
        </button>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error} {sessionExpired && <a href="/login">Entrar novamente</a>}
        </p>
      )}
      {validation.error && (
        <p id="import-form-error" className={styles.error} role="alert">
          {validation.error}
        </p>
      )}
      {!inspection && !result && (
        <form
          method="post"
          noValidate
          onSubmit={inspectFile}
          className={styles.upload}
        >
          <label htmlFor="import-file">Planilha de alunos do {modeLabel}</label>
          <p id="file-help">
            Selecione a planilha de alunos no formato .xls, com até 2 MB e 25
            abas. Arquivos .xlsx não são aceitos aqui.
          </p>
          <div
            className={styles.dropZone}
            data-dragging={dragging}
            onDragOver={(event) => {
              if (!validation.ready || busy) return;
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const files = event.dataTransfer.files;
              if (
                !fileRef.current ||
                !files.length ||
                !validation.ready ||
                busy
              )
                return;
              fileRef.current.files = files;
              setChosenName(files[0].name);
              validation.reset();
            }}
          >
            <input
              id="import-file"
              name="file"
              type="file"
              accept=".xls"
              required
              ref={fileRef}
              disabled={!validation.ready || !!busy}
              onChange={(event) => {
                setChosenName(event.target.files?.[0]?.name ?? '');
                validation.reset();
              }}
              {...validation.field('file')}
              aria-describedby={
                validation.field('file')['aria-describedby']
                  ? 'import-form-error file-help'
                  : 'file-help'
              }
            />
            <p aria-hidden="true">
              {chosenName ? (
                <>
                  Planilha escolhida: <strong>{chosenName}</strong>
                </>
              ) : (
                'Ou arraste a planilha do computador para esta área.'
              )}
            </p>
          </div>
          <button
            type="submit"
            className={button}
            disabled={!validation.ready || !!busy}
            aria-busy={!validation.ready || !!busy}
          >
            {validation.ready ? 'Ler arquivo' : 'Carregando…'}
          </button>
        </form>
      )}
      {inspection && !preview && (
        <form method="post" noValidate onSubmit={createPreview}>
          <p className={styles.fileName}>
            Arquivo: <strong>{file?.name}</strong>
          </p>
          <h2>Confira cada aba</h2>
          <p>
            Turma, curso e período foram lidos do arquivo. Confira os dados de
            cada aba antes de continuar.
          </p>
          {subsequent && (
            <p className={styles.notice}>
              O ingresso e a conclusão são estimados pelo módulo e semestre da
              planilha: três módulos em Administração e DS, quatro em
              Enfermagem. Uma referência já cadastrada não será substituída pela
              estimativa. Não é preciso cadastrar calendário antes de importar.
            </p>
          )}
          <fieldset
            disabled={!validation.ready || !!busy}
            className={styles.contexts}
          >
            <legend className={styles.srOnly}>Dados das turmas</legend>
            {contexts.map((context, index) => (
              <fieldset className={styles.context} key={context.sheetName}>
                <legend>
                  Aba {index + 1}: {context.sheetName}
                </legend>
                <p>
                  {context.courseLabel === 'ADM'
                    ? 'Administração'
                    : context.courseLabel === 'ENF'
                      ? 'Enfermagem'
                      : 'Desenvolvimento de Sistemas'}{' '}
                  · {context.stage}
                  {subsequent ? 'º módulo' : 'ª série'} ·{' '}
                  {inspection.sheets[index].rows} linhas
                </p>
                <div className={styles.fields}>
                  <div className={styles.wide}>
                    <label htmlFor={`scope-${index}`}>Lista da turma</label>
                    <select
                      id={`scope-${index}`}
                      name={`scope-${index}`}
                      value={context.scopeId}
                      onChange={(event) =>
                        updateContext(index, {
                          scopeId: event.target.value,
                          sourceChoice:
                            event.target.value ===
                            inspection.sheets[index].scopeId
                              ? 'header'
                              : 'existing',
                          bindings: {},
                        })
                      }
                    >
                      <option value={inspection.sheets[index].scopeId}>
                        Usar turma e período do arquivo
                      </option>
                      {inspection.sources
                        .filter(
                          (source) =>
                            source.courseLabel === context.courseLabel &&
                            source.scopeId !== inspection.sheets[index].scopeId,
                        )
                        .map((source) => (
                          <option key={source.scopeId} value={source.scopeId}>
                            Atualizar lista anterior: {source.label}
                          </option>
                        ))}
                    </select>
                    <p>
                      Use uma lista anterior somente se estes alunos já foram
                      importados nela. A importação não promove alunos. Só
                      enturma os repetentes que você selecionar e confirmar.
                    </p>
                  </div>
                  <div>
                    <label htmlFor={`class-${index}`}>Nome da turma</label>
                    <input
                      id={`class-${index}`}
                      name={`class-${index}`}
                      required
                      maxLength={100}
                      value={context.className}
                      {...validation.field(`class-${index}`)}
                      readOnly
                    />
                  </div>
                  <div>
                    <label htmlFor={`period-${index}`}>Período letivo</label>
                    <input
                      id={`period-${index}`}
                      name={`period-${index}`}
                      required
                      maxLength={60}
                      placeholder={subsequent ? 'Ex.: 2026.2' : 'Ex.: 2026'}
                      value={context.periodLabel}
                      {...validation.field(`period-${index}`)}
                      readOnly
                    />
                  </div>
                </div>
                {inspection.sheets[index].reference && (
                  <p>
                    Ingresso estimado:{' '}
                    <strong>
                      {inspection.sheets[index].reference!.entryPeriod}
                    </strong>{' '}
                    · Conclusão estimada:{' '}
                    <strong>
                      {inspection.sheets[index].reference!.completionPeriod}
                    </strong>
                    . Confira repetências ou correções já registradas.
                  </p>
                )}
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    name={`checked-${index}`}
                    required
                    checked={context.confirmed}
                    {...validation.field(`checked-${index}`)}
                    onChange={(e) =>
                      setContexts((previous) =>
                        previous.map((c, i) =>
                          i === index
                            ? { ...c, confirmed: e.target.checked }
                            : c,
                        ),
                      )
                    }
                  />
                  Conferi turma, ingresso, curso,{' '}
                  {subsequent ? 'módulo' : 'série'} e período desta aba.
                </label>
              </fieldset>
            ))}
          </fieldset>
          <ImportRepeaters
            key={contexts
              .map((c) => `${c.scopeId}:${c.sourceChoice}`)
              .join('|')}
            mode={mode}
            fileBase64={file!.base64}
            contexts={contexts}
            choices={repeaters}
            disabled={!validation.ready || !!busy || sessionExpired}
            onChange={setRepeaters}
          />
          <p>
            Confira a prévia antes de confirmar. Importar a lista não libera o
            acesso ao portal nem autoriza a emissão de declarações. Quem não
            aparecer na planilha não será excluído.
          </p>
          <div className={styles.actions}>
            <button
              className={button}
              disabled={!validation.ready || !!busy || sessionExpired}
            >
              Gerar prévia
            </button>
            <button
              className={secondary}
              type="button"
              disabled={!validation.ready || !!busy}
              onClick={() => openDialog('discard')}
            >
              Trocar arquivo
            </button>
          </div>
        </form>
      )}
      {preview && (
        <ImportPreview
          mode={mode}
          preview={preview}
          contexts={contexts}
          disabled={!validation.ready || !!busy || sessionExpired}
          onBack={() => {
            setPreview(null);
            setError('');
          }}
          onBindMany={(choices) => {
            setRepeaters([]);
            setContexts((previous) =>
              previous.map((context, index) => {
                const selected = choices.filter(
                  (choice) => choice.index === index,
                );
                return selected.length
                  ? {
                      ...context,
                      confirmed: false,
                      bindings: {
                        ...context.bindings,
                        ...Object.fromEntries(
                          selected.map((choice) => [
                            choice.registration,
                            choice.enrollmentId,
                          ]),
                        ),
                      },
                    }
                  : context;
              }),
            );
            setPreview(null);
            setError(
              'Matrículas escolhidas. Confira as turmas e gere outra prévia.',
            );
          }}
          onConfirm={() => openDialog('confirm')}
        />
      )}
      {result && (
        <div role="status" className={styles.result}>
          <h2>Importação concluída</h2>
          {!!result.placedRepeaters && (
            <p>
              {result.placedRepeaters} repetente(s) enturmado(s). Ingresso,
              histórico e bloqueios manuais preservados.
            </p>
          )}
          <p>
            {result.createdStudents} alunos incluídos ·{' '}
            {result.createdEnrollments} matrículas incluídas ·{' '}
            {result.updatedStudents} alunos atualizados ·{' '}
            {result.updatedEnrollments} matrículas atualizadas ·{' '}
            {result.unchanged} sem alteração.
          </p>
          <p>
            {result.absent} matrículas que não aparecem na lista foram mantidas.
            Confira novamente as matrículas alteradas antes de emitir
            declarações.
          </p>
          {!!imported.length && (
            <section
              className={styles.nextSteps}
              aria-labelledby="import-next-title"
            >
              <h3 id="import-next-title">
                Próximo passo: conferir as matrículas
              </h3>
              <p>
                Alunos novos entram como <strong>Matrícula a conferir</strong> e
                só pedem declaração depois da conferência. Confirme cada turma
                de uma vez ou abra a lista para conferir aluno por aluno.
              </p>
              {classNotice && <p role="status">{classNotice}</p>}
              <ul>
                {imported.map((c) => (
                  <li key={c.scopeId}>
                    <span>
                      <strong>{c.className}</strong> · {c.courseLabel} ·{' '}
                      {c.periodLabel}
                    </span>
                    <span className={styles.nextActions}>
                      <button
                        type="button"
                        className={button}
                        onClick={() => setConfirming(c)}
                        aria-label={`Confirmar matrículas da turma ${c.className}`}
                      >
                        Confirmar matrículas
                      </button>
                      <button
                        type="button"
                        className={secondary}
                        onClick={() => {
                          handOffClass({
                            mode,
                            className: c.className,
                            periodLabel: c.periodLabel,
                            courseLabel: c.courseLabel,
                          });
                          router.push('/secretaria/alunos');
                        }}
                        aria-label={`Ver alunos da turma ${c.className} importada`}
                      >
                        Ver alunos
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {confirming && (
            <ClassConfirmation
              target={{
                mode,
                className: confirming.className,
                periodLabel: confirming.periodLabel,
                courseLabel: confirming.courseLabel,
                students: 0,
              }}
              onClose={() => setConfirming(null)}
              onDone={(message) => {
                setConfirming(null);
                setClassNotice(message);
              }}
            />
          )}
          <button type="button" className={button} onClick={reset}>
            Importar outro arquivo
          </button>
        </div>
      )}
      <p className={styles.note}>
        As senhas e os acessos existentes são mantidos. A importação não cria
        contas. Confira as matrículas alteradas antes de emitir declarações.
      </p>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="import-dialog-title"
        onCancel={(e) => {
          if (busyRef.current) e.preventDefault();
          else setAction(null);
        }}
      >
        <h2 id="import-dialog-title">
          {action === 'confirm'
            ? 'Aplicar esta importação?'
            : 'Descartar esta conferência?'}
        </h2>
        {action === 'confirm' ? (
          <>
            <p>
              As {preview?.entries.length} linhas da prévia serão aplicadas nas
              abas conferidas. Ausências não excluem alunos e os dados de acesso
              serão preservados.
            </p>
            {!!preview?.counts.identityChanges && (
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={identityAccepted}
                  disabled={!validation.ready || !!busy}
                  onChange={(e) => setIdentityAccepted(e.target.checked)}
                />
                Conferi as alterações de nome, nascimento ou filiação de{' '}
                {preview.counts.identityChanges}{' '}
                {preview.counts.identityChanges === 1
                  ? 'aluno existente'
                  : 'alunos existentes'}
                . Confira novamente as matrículas desses alunos antes de emitir
                declarações.
              </label>
            )}
            {calendarDiffers && (
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={calendarAccepted}
                  disabled={!validation.ready || !!busy}
                  onChange={(e) => setCalendarAccepted(e.target.checked)}
                />
                Conferi as diferenças de módulo e período nos registros
                escolares. As matrículas com diferenças ficarão sem mudança
                automática de módulo.
              </label>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            {!!preview?.placements?.length && action === 'confirm' && (
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={repeatersAccepted}
                  disabled={!validation.ready || !!busy}
                  onChange={(e) => setRepeatersAccepted(e.target.checked)}
                />
                Conferi os {preview.placements.length} repetente(s) e suas
                turmas de destino. A etapa e os bloqueios manuais serão
                preservados.
              </label>
            )}
            <div className={styles.actions}>
              <button
                ref={cancelButton}
                className={secondary}
                type="button"
                disabled={!validation.ready || !!busy}
                onClick={() => setAction(null)}
              >
                Continuar conferindo
              </button>
              <button
                className={button}
                type="button"
                disabled={
                  !!busy ||
                  sessionExpired ||
                  (!!preview?.counts.identityChanges && !identityAccepted) ||
                  (calendarDiffers && !calendarAccepted) ||
                  (!!preview?.placements?.length && !repeatersAccepted)
                }
                onClick={apply}
              >
                Confirmar importação
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              O arquivo e a prévia serão retirados desta tela. Isso não desfaz
              uma importação já confirmada.
            </p>
            <div className={styles.actions}>
              <button
                ref={cancelButton}
                className={secondary}
                type="button"
                onClick={() => setAction(null)}
              >
                Continuar conferindo
              </button>
              <button
                className={button}
                type="button"
                onClick={() => {
                  const destination =
                    typeof action === 'object' ? action?.href : null;
                  dirtyRef.current = false;
                  reset();
                  if (destination) window.location.assign(destination);
                }}
              >
                Descartar conferência
              </button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
