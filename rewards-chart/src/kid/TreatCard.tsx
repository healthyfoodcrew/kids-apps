import type { CSSProperties } from 'react';

const COOKIE = (filled: boolean, size = 34) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="13" fill={filled ? '#D99A55' : 'none'} stroke={filled ? '#A8682C' : 'rgba(255,255,255,0.35)'} strokeWidth="2.2" strokeDasharray={filled ? undefined : '4 3'} />
    {filled && (
      <g fill="#5A3317">
        <circle cx="11" cy="12" r="2" /><circle cx="19" cy="10" r="1.6" /><circle cx="21" cy="18" r="2.1" /><circle cx="13" cy="20" r="1.7" /><circle cx="16" cy="15" r="1.2" />
      </g>
    )}
  </svg>
);

/** Weekly allowance version: 7 cookies count down, bonus minutes count up, extras cost minutes. */
export function TreatStrip({ used, minutes, today, color, busy, onAdd }: { used: number; minutes: number; today: number; color: string; busy?: boolean; onAdd(): void }) {
  const left = Math.max(0, 7 - used);
  const extra = Math.max(0, used - 7);
  return (
    <section className="panel treats tr-card area-treats" style={{ '--kid': color } as CSSProperties} aria-label={`Treats: ${left} of 7 left this week`}>
      <div className="tr-top">
        <div>
          <h2>TREATS</h2>
          <small>{extra ? `${extra} extra: −${extra * 5} min` : left === 0 ? 'all 7 used!' : `${left} of 7 left`}{today ? ` · ${today} today` : ''}</small>
          <small className="tr-rule">No treat = +10 · 1 treat = +5</small>
        </div>
        <span className={`tr-mins ${minutes >= 0 ? 'up' : 'down'}`}>
          <b>{minutes >= 0 ? `+${minutes}` : `−${-minutes}`}</b>
          <small>MIN</small>
        </span>
      </div>
      <div className="tr-cookies">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={`tr-c ${i < left ? 'left' : 'eaten'}`}>{COOKIE(i < left, 30)}</span>
        ))}
        {Array.from({ length: Math.min(extra, 4) }, (_, i) => (
          <span key={`x${i}`} className="tr-c extra">{COOKIE(true, 30)}</span>
        ))}
      </div>
      <button className="tr-add" onClick={onAdd} disabled={busy}>+ TREAT</button>
    </section>
  );
}

