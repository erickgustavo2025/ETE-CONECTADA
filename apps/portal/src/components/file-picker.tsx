'use client';

import { useState, type InputHTMLAttributes, type Ref } from 'react';
import styles from './file-picker.module.css';

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'className'
> & {
  inputRef?: Ref<HTMLInputElement>;
  // Texto do botão desenhado; o nome acessível vem do rótulo ou de aria-label.
  action: string;
  fileName?: string;
  hint: string;
};

// O campo de arquivo do navegador corta o texto no celular ("Nenhu…olhido").
// Aqui ele continua sendo o campo de verdade, invisível por cima da área
// inteira: clique, teclado e arrastar funcionam sem código próprio.
export default function FilePicker({
  inputRef,
  action,
  fileName,
  hint,
  ...input
}: Props) {
  const [dragging, setDragging] = useState(false);
  return (
    <div className={styles.area} data-dragging={dragging}>
      <input
        {...input}
        ref={inputRef}
        type="file"
        onDragEnter={() => setDragging(true)}
        onDragLeave={() => setDragging(false)}
        onDrop={() => setDragging(false)}
      />
      <svg
        aria-hidden="true"
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {fileName ? (
          <path d="m5 13 4 4L19 7" />
        ) : (
          <>
            <path d="M12 16V5" />
            <path d="m7 10 5-5 5 5" />
            <path d="M4 16v3h16v-3" />
          </>
        )}
      </svg>
      <span className={styles.button} aria-hidden="true">
        {fileName ? 'Trocar arquivo' : action}
      </span>
      {fileName && <span className={styles.name}>{fileName}</span>}
      <small>{hint}</small>
    </div>
  );
}
