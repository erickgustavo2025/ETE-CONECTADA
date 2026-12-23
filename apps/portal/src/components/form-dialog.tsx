'use client';

import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './form-dialog.module.css';

// Janela para um formulário curto, aberta por cima da tela em que a pessoa está.
export default function FormDialog({
  title,
  subtitle,
  busy,
  onClose,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  // No layout effect a janela fecha antes de sair da página, e o navegador
  // devolve o foco ao botão que a abriu.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={id}>{title}</h2>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      {children}
    </dialog>
  );
}
