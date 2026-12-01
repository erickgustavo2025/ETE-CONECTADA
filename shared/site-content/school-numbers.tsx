import type { ReactNode } from 'react';
import styles from './school-numbers.module.css';

// Faixa "A escola em números" do site. A prévia da Personalização usa os
// mesmos componentes; o site acrescenta os totais ao vivo e a animação.
export function SchoolNumbersBand({
  children,
  listClassName,
}: {
  children: ReactNode;
  listClassName?: string;
}) {
  return (
    <section className={styles.band} aria-label="A escola em números">
      <ul className={[styles.grid, listClassName].filter(Boolean).join(' ')}>
        {children}
      </ul>
    </section>
  );
}

export function SchoolNumber({
  value,
  label,
  main = false,
}: {
  value: ReactNode;
  label: string;
  main?: boolean;
}) {
  return (
    <li className={main ? styles.main : undefined}>
      <strong>{value}</strong>
      <span>{label}</span>
    </li>
  );
}
