import { historyStats, type PieceProgress } from './progress';

const ago = (t: number): string => {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'acum';
  if (min < 60) return `acum ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `acum ${h} h`;
  return new Date(t).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
};

/** How this piece has gone: tries, best, the trend and the latest runs. */
export function PieceHistory({ progress }: { progress: PieceProgress | undefined }) {
  const stats = historyStats(progress);
  if (!stats || !progress) return <p className="hint">Încă n-ai cântat această piesă până la capăt.</p>;
  const trend =
    stats.earlierAverage === null
      ? null
      : stats.recentAverage - stats.earlierAverage >= 3
        ? `↗ mai bine decât înainte (${stats.earlierAverage}% → ${stats.recentAverage}%)`
        : stats.earlierAverage - stats.recentAverage >= 3
          ? `↘ mai slab decât înainte (${stats.earlierAverage}% → ${stats.recentAverage}%)`
          : '→ la fel ca înainte';
  return (
    <section className="piece-history" aria-label="Istoricul piesei">
      <p>
        <b>Încercări: {stats.runs}</b> · cel mai bun: <b>{stats.best}%</b> · media ultimelor {Math.min(5, progress.history.length)}:{' '}
        <b>{stats.recentAverage}%</b>
        {trend && <> · {trend}</>}
      </p>
      <ol className="history-list" reversed>
        {[...progress.history].reverse().slice(0, 8).map((r) => (
          <li key={r.t}>
            {r.p}% · {r.m === 'wait' ? 'fără grabă' : 'cu tempo'} · {r.h === 'both' ? 'ambele mâini' : r.h === 'right' ? 'dreapta' : 'stânga'} · {ago(r.t)}
          </li>
        ))}
      </ol>
    </section>
  );
}
