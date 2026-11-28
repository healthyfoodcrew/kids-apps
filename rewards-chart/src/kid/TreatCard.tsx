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
export function TreatStrip({ used, minutes, color, onAdd }: { used: number; minutes: number; color: string; onAdd(): void }) {
  const left = Math.max(0, 7 - used);
  const extra = Math.max(0, used - 7);
  return (
    <section className="panel treats tr-strip tr-jar area-treats" style={{ '--kid': color } as CSSProperties} aria-label={`Treats: ${left} of 7 left this week`}>
      <div className="tr-strip-left">
        <div>
          <h2>TREATS</h2>
          <small>{extra ? `${extra} extra this week` : left === 0 ? 'all 7 used!' : `${left} of 7 left this week`}</small>
        </div>
      </div>
      <div className="tr-cookies">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={`tr-c ${i < left ? 'left' : 'eaten'}`}>{COOKIE(i < left, 34)}</span>
        ))}
        {Array.from({ length: Math.min(extra, 4) }, (_, i) => (
          <span key={`x${i}`} className="tr-c extra">{COOKIE(true, 34)}</span>
        ))}
      </div>
      <span className={`tr-mins ${minutes >= 0 ? 'up' : 'down'}`}>
        <b>{minutes >= 0 ? `+${minutes}` : `−${-minutes}`}</b>
        <small>MIN</small>
      </span>
      <button className="tr-add" onClick={onAdd}>+ TREAT</button>
    </section>
  );
}

export type TreatDay = { day: string; count: number; status: 'good' | 'over' | 'today' | 'future' };

/** Treat tracker: one treat a day earns +5 min tech, every extra loses 5 min. */
export function TreatCard({ days, todayCount, earned, lost, onAdd, color, variant = 'tile' }: { days: TreatDay[]; todayCount: number; earned: number; lost: number; onAdd(): void; color: string; variant?: 'tile' | 'strip' | 'compact' }) {
  const net = earned - lost;
  const week = (
    <div className="tr-week">
      {days.map((d, i) => (
        <span key={d.day} className={`tr-day ${d.status}`} title={d.day}>
          <i>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</i>
          <b>{d.status === 'good' ? '+5' : d.status === 'over' ? `−${(d.count - 1) * 5}` : d.status === 'today' ? `${d.count}` : ''}</b>
        </span>
      ))}
    </div>
  );
  const netChip = <span className={`tr-net ${net >= 0 ? 'up' : 'down'}`}>{net >= 0 ? `+${net}` : `−${-net}`} MIN</span>;
  if (variant === 'strip') {
    return (
      <section className="panel treats tr-strip area-treats" style={{ '--kid': color } as CSSProperties} aria-label="Treat tracker">
        <div className="tr-strip-left">
          {COOKIE(todayCount >= 1, 40)}
          <div>
            <h2>TREATS</h2>
            <small>{todayCount}/1 today · 1 a day = +5 min · extras −5</small>
          </div>
        </div>
        {week}
        {netChip}
        <button className="tr-add" onClick={onAdd}>+ TREAT</button>
      </section>
    );
  }
  if (variant === 'compact') {
    return (
      <section className="panel treats tr-compact area-treats" style={{ '--kid': color } as CSSProperties} aria-label="Treat tracker">
        <div className="tr-head"><h2>TREATS</h2>{netChip}</div>
        <div className="tr-today">
          {COOKIE(todayCount >= 1, 30)}
          <span className="tr-today-text"><b>{todayCount}/1</b><small>1 a day = +5 · extras −5</small></span>
        </div>
        {week}
        <button className="tr-add" onClick={onAdd}>+ I HAD A TREAT</button>
      </section>
    );
  }
  return (
    <section className="panel treats area-treats" style={{ '--kid': color } as CSSProperties} aria-label="Treat tracker">
      <div className="tr-head">
        <h2>TREATS</h2>
        <span className={`tr-net ${net >= 0 ? 'up' : 'down'}`}>{net >= 0 ? `+${net}` : `−${-net}`} MIN</span>
      </div>
      <div className="tr-today">
        {COOKIE(todayCount >= 1)}
        {todayCount > 1 && Array.from({ length: todayCount - 1 }, (_, i) => <span key={i} className="tr-extra">{COOKIE(true, 28)}</span>)}
        <span className="tr-today-text">
          <b>{todayCount}/1</b>
          <small>{todayCount === 0 ? 'none yet today' : todayCount === 1 ? 'that’s your one!' : `${todayCount - 1} extra: −${(todayCount - 1) * 5} min`}</small>
        </span>
      </div>
      <div className="tr-week">
        {days.map((d, i) => (
          <span key={d.day} className={`tr-day ${d.status}`} title={d.day}>
            <i>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</i>
            <b>{d.status === 'good' ? '+5' : d.status === 'over' ? `−${(d.count - 1) * 5}` : d.status === 'today' ? '•' : ''}</b>
          </span>
        ))}
      </div>
      <div className="tr-rules">
        <span><b className="g">+5 MIN</b> for each day with just 1 treat (or none)</span>
        <span><b className="r">−5 MIN</b> for every extra treat</span>
      </div>
      <button className="tr-add" onClick={onAdd}>+ I HAD A TREAT</button>
    </section>
  );
}
