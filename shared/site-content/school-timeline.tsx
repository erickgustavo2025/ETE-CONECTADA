import type { TimelineEntry } from './site-content';
import styles from './school-timeline.module.css';

export function SchoolTimeline({
  entries,
}: {
  entries: readonly TimelineEntry[];
}) {
  if (entries.length === 0) return null;

  return (
    <ol className={styles.timeline} role="list">
      {entries.map((entry, index) => (
        <li key={index}>
          <span className={styles.date}>{entry.date}</span>
          <div>
            <h3>{entry.title}</h3>
            <p>{entry.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
