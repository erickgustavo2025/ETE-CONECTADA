'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  declarationModelImageLimit,
  declarationPage,
  defaultDeclarationModel,
  defaultModelStudentFields,
  defaultSignaturePlacement,
  modelBlockKeys,
  modelBlocks,
  modelImageKeys,
  modelLayoutError,
  modelStudentFieldKeys,
  modelStudentFields,
  modelTextFields,
  modelTextKeys,
  signatureImageHeightLimit,
  type DeclarationModelLayout,
  type DeclarationModelMode,
  type ModelBlock,
  type ModelBox,
  type ModelImageKey,
  type SignatureOptions,
} from '@/lib/declaration-model-layout';
import { useConfirm } from '@/components/confirm-dialog';
import styles from './model-editor.module.css';
import SignatureImage from './signature-image';

type EditorState = {
  version: number;
  layout: DeclarationModelLayout;
  hasImage: Record<ModelImageKey, boolean>;
  imagePreviews: Partial<Record<ModelImageKey, string | null>>;
  updatedAt: string | null;
};
type ImageChanges = Partial<Record<ModelImageKey, File | null>>;
const measurementLabels = [
  'Distância da esquerda',
  'Distância do topo',
  'Largura',
  'Altura',
];

function imageData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}

async function modelRequest(
  mode: DeclarationModelMode,
  input: Record<string, unknown>,
  signal?: AbortSignal,
) {
  const response = await fetch('/api/secretaria/declaracoes/modelo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, ...input }),
    signal,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'Não foi possível acessar o modelo.');
  }
  return response;
}

export default function DeclarationModelEditor() {
  const [mode, setMode] = useState<DeclarationModelMode>('INTEGRADO');
  const [active, setActive] = useState<EditorState>();
  const { ask, confirmation } = useConfirm();
  const [layout, setLayout] = useState(defaultDeclarationModel);
  const [images, setImages] = useState<ImageChanges>({});
  const [selection, setSelection] = useState<ModelBlock>('qr');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [confirmActivation, setConfirmActivation] = useState(false);
  const [pdf, setPdf] = useState('');
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    key: ModelBlock;
    x: number;
    y: number;
    box: ModelBox;
  } | null>(null);
  const invalid = modelLayoutError(layout);
  const disabled = !active || busy;
  const dirty =
    active &&
    (JSON.stringify(layout) !== JSON.stringify(active.layout) ||
      Object.keys(images).length > 0);

  useEffect(() => {
    const controller = new AbortController();
    modelRequest(mode, { operation: 'read' }, controller.signal)
      .then((response) => response.json() as Promise<EditorState>)
      .then((value) => {
        if (controller.signal.aborted) return;
        setActive(value);
        setLayout(value.layout);
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [mode, reload]);

  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf);
    },
    [pdf],
  );

  function clearPreview() {
    setPdf('');
    setConfirmActivation(false);
  }

  function replaceBox(key: ModelBlock, box: ModelBox) {
    setLayout((previous) => ({
      ...previous,
      blocks: { ...previous.blocks, [key]: box },
    }));
    clearPreview();
  }

  function updateSignature(
    key: ModelImageKey,
    changes: Partial<SignatureOptions>,
  ) {
    setLayout((previous) => ({
      ...previous,
      signatures: {
        ...previous.signatures,
        [key]: {
          hideLine: false,
          ...previous.signatures?.[key],
          ...changes,
        },
      },
    }));
    clearPreview();
  }

  async function loadMode(value: DeclarationModelMode) {
    if (
      dirty &&
      !(await ask({
        title: 'Descartar as alterações?',
        message: 'O que você mudou neste editor e não ativou será perdido.',
        action: 'Descartar',
        danger: true,
      }))
    )
      return;
    setActive(undefined);
    setImages({});
    clearPreview();
    setError('');
    setStatus('');
    setNotice('');
    if (value === mode) setReload((previous) => previous + 1);
    else setMode(value);
  }

  async function submit(operation: 'preview' | 'activate') {
    if (!active || invalid || busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const updates = Object.fromEntries(
        await Promise.all(
          Object.entries(images).map(async ([key, value]) => [
            key,
            value && (await imageData(value)),
          ]),
        ),
      );
      const response = await modelRequest(mode, {
        operation,
        layout,
        version: active.version,
        images: updates,
      });
      if (operation === 'preview') {
        setPdf(URL.createObjectURL(await response.blob()));
        setStatus('Prévia A4 pronta para abrir.');
      } else {
        const value: EditorState = await response.json();
        setActive(value);
        setLayout(value.layout);
        setImages({});
        setConfirmActivation(false);
        setStatus(`Versão ${value.version} ativada para novas emissões.`);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível concluir a operação.',
      );
    } finally {
      setBusy(false);
    }
  }

  const selected = layout.blocks[selection];
  return (
    <section
      className={styles.editor}
      aria-labelledby="declaration-model-title"
    >
      <Link href="/secretaria/declaracoes">Voltar para Declarações</Link>
      <h1 id="declaration-model-title">Configurar modelo de declaração</h1>
      <p>
        Edite o A4 de cada modalidade e confira o PDF com dados fictícios antes
        de ativar a versão.
      </p>
      <div className={styles.toolbar}>
        <div>
          <label htmlFor="declaration-model-mode">Modalidade</label>
          <select
            id="declaration-model-mode"
            value={mode}
            onChange={(event) =>
              void loadMode(event.target.value as DeclarationModelMode)
            }
            disabled={busy}
          >
            <option value="INTEGRADO">Integrado</option>
            <option value="SUBSEQUENTE">Subsequente</option>
          </select>
        </div>
        <p>
          {active
            ? active.version
              ? `Versão ativa ${active.version}${active.updatedAt ? ` · ${new Date(active.updatedAt).toLocaleDateString('pt-BR')}` : ''}`
              : 'Modelo padrão em uso'
            : error
              ? 'Modelo indisponível'
              : 'Carregando modelo…'}
        </p>
        {error && (
          <button
            className="ete-button"
            type="button"
            disabled={busy}
            onClick={() => void loadMode(mode)}
          >
            Recarregar versão
          </button>
        )}
      </div>
      {active && (
        <>
          <div className={styles.workspace}>
            <div>
              <h2>Posição na folha</h2>
              <p>
                Arraste um bloco para movê-lo na folha. Arraste a imagem da
                assinatura para posicioná-la dentro do bloco.
              </p>
              <div
                ref={sheet}
                className={styles.sheet}
                aria-label="Diagrama do modelo A4"
              >
                {modelBlockKeys.map((key) => {
                  const [x, y, width, height] = layout.blocks[key];
                  return (
                    <button
                      className={styles.block}
                      key={key}
                      type="button"
                      disabled={disabled}
                      aria-pressed={selection === key}
                      style={{
                        left: `${(x / declarationPage.width) * 100}%`,
                        top: `${(y / declarationPage.height) * 100}%`,
                        width: `${(width / declarationPage.width) * 100}%`,
                        height: `${(height / declarationPage.height) * 100}%`,
                      }}
                      onClick={() => setSelection(key)}
                      onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        setSelection(key);
                        event.currentTarget.setPointerCapture(event.pointerId);
                        drag.current = {
                          key,
                          x: event.clientX,
                          y: event.clientY,
                          box: layout.blocks[key],
                        };
                      }}
                      onPointerMove={(event) => {
                        const start = drag.current;
                        const bounds = sheet.current?.getBoundingClientRect();
                        if (
                          !start ||
                          start.key !== key ||
                          !bounds?.width ||
                          !bounds.height
                        )
                          return;
                        const [left, top, w, h] = start.box;
                        const movedX = Math.round(
                          left +
                            ((event.clientX - start.x) *
                              declarationPage.width) /
                              bounds.width,
                        );
                        const movedY = Math.round(
                          top +
                            ((event.clientY - start.y) *
                              declarationPage.height) /
                              bounds.height,
                        );
                        replaceBox(key, [
                          Math.min(
                            declarationPage.width - 16 - w,
                            Math.max(16, movedX),
                          ),
                          Math.min(
                            declarationPage.height - 14 - h,
                            Math.max(44, movedY),
                          ),
                          w,
                          h,
                        ]);
                      }}
                      onLostPointerCapture={() => {
                        drag.current = null;
                      }}
                    >
                      {modelBlocks[key].label}
                    </button>
                  );
                })}
                {modelImageKeys.map((key) => (
                  <SignatureImage
                    key={key}
                    label={modelBlocks[key].label}
                    image={
                      images[key] === undefined
                        ? (active.imagePreviews?.[key] ?? null)
                        : images[key]
                    }
                    block={layout.blocks[key]}
                    placement={layout.signatures?.[key]?.placement}
                    disabled={disabled}
                    onSelect={() => setSelection(key)}
                    onMove={(placement) => updateSignature(key, { placement })}
                  />
                ))}
              </div>
              <fieldset className={styles.dimensions} disabled={disabled}>
                <legend>
                  {modelBlocks[selection].label} · medidas em pontos
                </legend>
                {measurementLabels.map((label, index) => (
                  <label key={label}>
                    {label}
                    <input
                      type="number"
                      value={selected[index]}
                      min="0"
                      max="842"
                      step="1"
                      onChange={(event) => {
                        const next: ModelBox = [...selected];
                        next[index] = event.target.valueAsNumber || 0;
                        replaceBox(selection, next);
                      }}
                    />
                  </label>
                ))}
              </fieldset>
              <button
                className="ete-button ete-button--secondary"
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = defaultDeclarationModel();
                  setLayout((previous) => ({
                    ...previous,
                    blocks: next.blocks,
                  }));
                  clearPreview();
                }}
              >
                Restaurar posições padrão
              </button>
            </div>
            <div>
              <h2>Texto e assinaturas</h2>
              <p>
                Use {'{{vinculo}}'} para o texto da escola. Para escrever o seu,
                inclua {'{{aluno}}'}, {'{{matricula}}'} e {'{{atividades}}'} uma
                vez cada. Esses campos são preenchidos na emissão.
              </p>
              <fieldset className={styles.text} disabled={disabled}>
                <legend>Conteúdo do modelo</legend>
                {modelTextKeys.map((key) => (
                  <label key={key}>
                    {modelTextFields[key].label}
                    <textarea
                      rows={['header', 'body', 'footer'].includes(key) ? 3 : 1}
                      maxLength={modelTextFields[key].max}
                      value={layout.text[key]}
                      onChange={(event) => {
                        const value = event.target.value;
                        setLayout((previous) => ({
                          ...previous,
                          text: { ...previous.text, [key]: value },
                        }));
                        clearPreview();
                      }}
                    />
                  </label>
                ))}
              </fieldset>
              <fieldset className={styles.signatures} disabled={disabled}>
                <legend>Dados do aluno no PDF</legend>
                {modelStudentFieldKeys.map((key) => (
                  <label key={key} className={styles.lineToggle}>
                    <input
                      type="checkbox"
                      checked={
                        (layout.studentFields ?? defaultModelStudentFields)[key]
                      }
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setLayout((previous) => ({
                          ...previous,
                          studentFields: {
                            ...(previous.studentFields ??
                              defaultModelStudentFields),
                            [key]: checked,
                          },
                        }));
                        clearPreview();
                      }}
                    />
                    {modelStudentFields[key]}
                  </label>
                ))}
              </fieldset>
              <fieldset className={styles.signatures} disabled={disabled}>
                <legend>Imagens de assinatura</legend>
                <p>
                  PNG ou JPEG de até 600 KB por assinatura. A substituição vale
                  a partir da ativação.
                </p>
                {modelImageKeys.map((key) => {
                  const options = layout.signatures?.[key];
                  const placement =
                    options?.placement ?? defaultSignaturePlacement;
                  const hasImage =
                    images[key] === undefined
                      ? active.hasImage[key]
                      : images[key] !== null;
                  const heightLimit = Math.max(
                    8,
                    signatureImageHeightLimit(layout.blocks[key]),
                  );
                  const measurements = [
                    {
                      field: 'height',
                      label: 'Altura da imagem (pt)',
                      min: 8,
                      max: heightLimit,
                    },
                    {
                      field: 'left',
                      label: 'Posição horizontal (%)',
                      min: 0,
                      max: 100,
                    },
                    {
                      field: 'top',
                      label: 'Posição vertical (%)',
                      min: 0,
                      max: 100,
                    },
                  ] as const;
                  return (
                    <fieldset className={styles.signatureControls} key={key}>
                      <legend>
                        {key === 'director' ? 'Gestão' : 'Secretaria'}
                      </legend>
                      <label>
                        {modelBlocks[key].label}
                        <input
                          type="file"
                          key={`${mode}-${active.version}-${images[key] === null}`}
                          accept="image/png,image/jpeg"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            if (file.size > declarationModelImageLimit) {
                              setError('Escolha uma imagem de até 600 KB.');
                              event.target.value = '';
                              return;
                            }
                            setError('');
                            setImages((previous) => ({
                              ...previous,
                              [key]: file,
                            }));
                            clearPreview();
                          }}
                        />
                      </label>
                      <p>
                        {images[key] === null
                          ? 'Remoção pendente'
                          : (images[key]?.name ??
                            (active.hasImage[key]
                              ? 'Imagem na versão ativa'
                              : 'Sem imagem'))}
                      </p>
                      <label className={styles.lineToggle}>
                        <input
                          type="checkbox"
                          checked={options?.hideLine ?? false}
                          onChange={(event) =>
                            updateSignature(key, {
                              hideLine: event.target.checked,
                            })
                          }
                        />
                        Ocultar a linha de assinatura do PDF
                      </label>
                      {hasImage && (
                        <div className={styles.signatureMeasurements}>
                          {measurements.map(({ field, label, min, max }) => (
                            <label key={field}>
                              {label}
                              <input
                                type={field === 'height' ? 'range' : 'number'}
                                min={min}
                                max={max}
                                value={Math.min(placement[field], max)}
                                onChange={(event) => {
                                  const value = event.target.valueAsNumber;
                                  if (Number.isFinite(value))
                                    updateSignature(key, {
                                      placement: {
                                        ...placement,
                                        [field]: Math.min(
                                          max,
                                          Math.max(min, value),
                                        ),
                                      },
                                    });
                                }}
                              />
                              {field === 'height' && (
                                <output>
                                  {Math.min(placement.height, heightLimit)} pt
                                </output>
                              )}
                            </label>
                          ))}
                        </div>
                      )}
                      {images[key] !== null &&
                        (images[key] || active.hasImage[key]) && (
                          <button
                            className="ete-button ete-button--secondary"
                            type="button"
                            onClick={() => {
                              setImages((previous) => ({
                                ...previous,
                                [key]: null,
                              }));
                              clearPreview();
                            }}
                          >
                            Retirar imagem{' '}
                            {key === 'secretary'
                              ? 'da Secretaria'
                              : 'da Gestão'}
                          </button>
                        )}
                    </fieldset>
                  );
                })}
              </fieldset>
            </div>
          </div>
          <div className={styles.toolbar}>
            <button
              className="ete-button ete-button--secondary"
              type="button"
              disabled={disabled || !!invalid}
              onClick={() => void submit('preview')}
            >
              Gerar prévia A4
            </button>
            {pdf && (
              <a
                className="ete-button ete-button--secondary"
                href={pdf}
                target="_blank"
                rel="noreferrer"
              >
                Abrir prévia em PDF
              </a>
            )}
            {confirmActivation ? (
              <>
                <button
                  className="ete-button"
                  type="button"
                  disabled={disabled}
                  onClick={() => void submit('activate')}
                >
                  Confirmar ativação
                </button>
                <button
                  className="ete-button ete-button--secondary"
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setConfirmActivation(false);
                    setNotice('');
                  }}
                >
                  Cancelar
                </button>
              </>
            ) : (
              <button
                className="ete-button"
                type="button"
                disabled={disabled || !!invalid || !dirty}
                onClick={() => {
                  setNotice(
                    'A ativação passa a valer nas próximas emissões desta modalidade.',
                  );
                  setConfirmActivation(true);
                }}
              >
                Ativar para novas emissões
              </button>
            )}
          </div>
          {confirmActivation && <p>{notice}</p>}
          {invalid && <p role="alert">{invalid}</p>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <p aria-live="polite">{busy ? 'Processando…' : status}</p>
      {confirmation}
    </section>
  );
}
