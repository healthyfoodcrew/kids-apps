import { useEffect, useState, type CSSProperties } from 'react';
import type { TreatWeek } from '../lib/calc';

/** Where the k-th coin sits inside the jar (three per row, rows staggered). */
function coinSpot(k: number): { x: number; y: number } {
  const row = Math.floor(k / 3);
  const x = [23, 40, 57][k % 3] + (row % 2 ? 2 : -1);
  return { x, y: 83 - row * 18 };
}

/**
 * The minute jar: a gold coin for every treat-free day (+10) and a silver one
 * for a one-treat day (+5). Tonight's coin waits as a dashed outline, and a
 * coin that landed since the jar was last seen drops in from the top.
 */
function Jar({ drops = [], tonight = 0, lid, dropNew = 0 }: { drops?: number[]; tonight?: number; lid?: boolean; dropNew?: number }) {
  const ghost = coinSpot(drops.length);
  return (
    <svg className="tj-jar" viewBox="0 0 80 100" aria-hidden="true">
      <defs>
        <clipPath id="jar-inside"><path d="M18 26 h44 q8 0 8 10 v50 q0 10 -10 10 h-40 q-10 0 -10 -10 v-50 q0 -10 8 -10z" /></clipPath>
        <radialGradient id="coin-gold" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#FFF3B0" /><stop offset="0.5" stopColor="#FFC94A" /><stop offset="1" stopColor="#D98E04" /></radialGradient>
        <radialGradient id="coin-silver" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#FFFFFF" /><stop offset="0.55" stopColor="#CFE0F2" /><stop offset="1" stopColor="#8FA6C2" /></radialGradient>
      </defs>
      <g clipPath="url(#jar-inside)">
        <rect x="0" y="0" width="80" height="100" fill="rgba(255,255,255,0.06)" />
        {drops.map((n, k) => {
          const { x, y } = coinSpot(k);
          const r = n >= 10 ? 9 : 7;
          const isNew = k >= drops.length - dropNew;
          return (
            <g key={k} className={isNew ? 'tj-coin new' : 'tj-coin'} style={{ animationDelay: `${(k - (drops.length - dropNew)) * 0.35}s` }}>
              <circle cx={x} cy={y} r={r} fill={`url(#coin-${n >= 10 ? 'gold' : 'silver'})`} stroke={n >= 10 ? '#B87300' : '#6F86A3'} strokeWidth="1.2" />
              <text x={x} y={y + (n >= 10 ? 3.2 : 2.6)} textAnchor="middle" fontSize={n >= 10 ? 9 : 7.5} fontWeight="900" fill={n >= 10 ? '#8A5600' : '#4D6380'}>{n}</text>
            </g>
          );
        })}
        {tonight > 0 && !lid && (
          <circle className="tj-ghost" cx={ghost.x} cy={ghost.y} r={tonight >= 10 ? 9 : 7} fill="none" stroke={tonight >= 10 ? '#FFC94A' : '#CFE0F2'} strokeWidth="1.6" strokeDasharray="3 2.5" />
        )}
      </g>
      <path d="M18 26 h44 q8 0 8 10 v50 q0 10 -10 10 h-40 q-10 0 -10 -10 v-50 q0 -10 8 -10z" fill="none" stroke="#CFE6FF" strokeWidth="3" />
      <rect x="20" y="12" width="40" height="12" rx="4" fill={lid ? '#FF6B6B' : '#FF8CC0'} />
      {lid && <path d="M33 18 h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />}
      <path d="M24 34 v40" stroke="#fff" strokeOpacity="0.3" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** How many coins landed since this iPad last showed the jar (remembered per child). */
function useNewCoins(kidKey: string, count: number): number {
  const [fresh] = useState(() => {
    try {
      const seen = Number(localStorage.getItem(`jar-seen-${kidKey}`) ?? -1);
      return seen >= 0 && count > seen ? count - seen : 0;
    } catch {
      return 0;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`jar-seen-${kidKey}`, String(count));
    } catch {
      /* private mode: just skip the animation next time */
    }
  }, [kidKey, count]);
  return fresh;
}

/** Treat jar: starts empty, and every finished day drops minutes in. It never goes down. */
export function TreatJar({ t, color, busy, onAdd, kidId = '' }: { t: TreatWeek; color: string; busy?: boolean; onAdd(): void; kidId?: string }) {
  const fresh = useNewCoins(kidId, t.on ? t.drops.length : -1);
  if (!t.on) {
    return (
      <section className="panel treats tj-card tj-off area-treats" aria-label="Treat jar: switched off">
        <div className="tj-top">
          <Jar />
          <div className="tj-text">
            <h2>TREAT JAR</h2>
            <span className="tj-big"><b>OFF</b></span>
            <small>Not switched on yet</small>
          </div>
        </div>
        <small className="tj-today">Mum or Dad can turn this on</small>
        <button className="tr-add" disabled>I HAD A TREAT</button>
      </section>
    );
  }
  const tonight = t.lidOn ? <>Over {t.limit} treats: lid's on until next week</> :
    t.freeLeft > 0 ? <>{t.freeLeft} free treat{t.freeLeft === 1 ? '' : 's'} today · still <b>+{t.tonight}</b> tonight</> :
    t.todayCounted === 0 ? <>Treat-free today = <b>+10</b> tonight</> : t.todayCounted === 1 ? <>Just 1 treat: still <b>+5</b> tonight</> : <>No drop tonight. New day tomorrow!</>;
  return (
    <section className="panel treats tj-card area-treats" style={{ '--kid': color } as CSSProperties} aria-label={`Treat jar: ${t.jar} minutes saved, ${t.tonight} more tonight`}>
      <div className="tj-top">
        <Jar drops={t.drops} tonight={t.tonight} lid={t.lidOn} dropNew={fresh} />
        {fresh > 0 && <span className="tj-pop">+{t.drops.slice(-fresh).reduce((a, n) => a + n, 0)}!</span>}
        <div className="tj-text">
          <h2>TREAT JAR</h2>
          <span className="tj-big"><b>{t.jar}</b> MIN</span>
          <small>saved · <b className={t.used >= t.limit ? 'tj-warn' : ''}>{t.used}/{t.limit}</b> treats</small>
        </div>
      </div>
      <small className={`tj-today${t.tonight ? ' up' : ''}`}>{tonight}</small>
      <button className="tr-add" onClick={onAdd} disabled={busy}>I HAD A TREAT</button>
    </section>
  );
}
