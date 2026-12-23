'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

type Question = {
  title: string;
  message?: ReactNode;
  // O botão diz o que vai acontecer: "Publicar", não "OK".
  action: string;
  danger?: boolean;
};

// Substitui o window.confirm: `ask` abre a janela e devolve a resposta.
// Quem usa só precisa renderizar `confirmation` em qualquer ponto da tela.
export function useConfirm() {
  const [open, setOpen] = useState<{
    question: Question;
    answer: (accepted: boolean) => void;
  } | null>(null);
  const ask = useCallback(
    (question: Question) =>
      new Promise<boolean>((resolve) => {
        setOpen({
          question,
          answer: (accepted) => {
            setOpen(null);
            resolve(accepted);
          },
        });
      }),
    [],
  );
  return {
    ask,
    confirmation: open && (
      <ConfirmDialog {...open.question} onAnswer={open.answer} />
    ),
  };
}

function ConfirmDialog({
  title,
  message,
  action,
  danger,
  onAnswer,
}: Question & { onAnswer: (accepted: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    dialog.current?.showModal();
    // Enter por engano não confirma nada.
    cancel.current?.focus();
  }, []);

  function answer(accepted: boolean) {
    // Fechar antes de sair da página devolve o foco ao botão de origem.
    dialog.current?.close();
    onAnswer(accepted);
  }

  // No body, o estilo da tela que chamou não muda o da janela.
  return createPortal(
    <dialog
      ref={dialog}
      role="alertdialog"
      className="registration-dialog confirm-dialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={message ? `${id}-message` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        answer(false);
      }}
    >
      <div className="dialog-inner">
        <h2 id={`${id}-title`}>{title}</h2>
        {message && <p id={`${id}-message`}>{message}</p>}
        <div className="confirm-dialog-actions">
          <button
            ref={cancel}
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => answer(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={`ete-button ${danger ? 'ete-button--danger' : 'ete-button--primary'}`}
            onClick={() => answer(true)}
          >
            {action}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
