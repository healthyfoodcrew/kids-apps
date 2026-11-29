import type { CSSProperties } from 'react';
import type { TreatWeek } from '../lib/calc';

/** The minute jar: fills to `fraction` (0..1). */
function Jar({ fraction, pending = 0, lid }: { fraction: number; pending?: number; lid?: boolean }) {
  const f = Math.max(0, Math.min(1, fraction));
  const top = 30 + (1 - f) * 62; // liquid surface between y=30 (full) and y=92 (empty)
  const ptop = 30 + (1 - Math.min(1, f + Math.max(0, pending))) * 62; // tonight's drop, shown faintly
  return (
    <svg className="tj-jar" viewBox="0 0 80 100" aria-hidden="true">
      <defs>
        <clipPath id="jar-inside"><path d="M18 26 h44 q8 0 8 10 v50 q0 10 -10 10 h-40 q-10 0 -10 -10 v-50 q0 -10 8 -10z" /></clipPath>
        <linearGradient id="jar-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7CF27C" /><stop offset="1" stopColor="#2FBF4F" /></linearGradient>
      </defs>
      <g clipPath="url(#jar-inside)">
        <rect x="0" y="0" width="80" height="100" fill="rgba(255,255,255,0.06)" />
        {ptop < top && <rect className="tj-pending" x="0" y={ptop} width="80" height={100 - ptop} fill="#FFC94A" opacity="0.35" />}
        <path d={`M0 ${top} q20 -5 40 0 t40 0 V100 H0z`} fill="url(#jar-fill)" style={{ transition: 'd 0.6s' }} />
        <circle cx="30" cy={top + 14} r="3" fill="#fff" opacity="0.35" />
        <circle cx="50" cy={top + 26} r="2" fill="#fff" opacity="0.3" />
      </g>
      <path d="M18 26 h44 q8 0 8 10 v50 q0 10 -10 10 h-40 q-10 0 -10 -10 v-50 q0 -10 8 -10z" fill="none" stroke="#CFE6FF" strokeWidth="3" />
      <rect x="20" y="12" width="40" height="12" rx="4" fill={lid ? '#FF6B6B' : '#FF8CC0'} />
      {lid && <path d="M33 18 h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />}
      <path d="M24 34 v40" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Treat jar: starts empty, and every finished day drops minutes in. It never goes down. */
export function TreatJar({ t, color, busy, onAdd }: { t: TreatWeek; color: string; busy?: boolean; onAdd(): void }) {
  if (!t.on) {
    return (
      <section className="panel treats tj-card tj-off area-treats" aria-label="Treat jar: switched off">
        <div className="tj-top">
          <Jar fraction={0} />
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
    t.today === 0 ? <>Treat-free today = <b>+10</b> tonight</> : t.today === 1 ? <>Just 1 treat: still <b>+5</b> tonight</> : <>No drop tonight. New day tomorrow!</>;
  return (
    <section className="panel treats tj-card area-treats" style={{ '--kid': color } as CSSProperties} aria-label={`Treat jar: ${t.jar} minutes saved, ${t.tonight} more tonight`}>
      <div className="tj-top">
        <Jar fraction={t.jar / t.max} pending={t.tonight / t.max} lid={t.lidOn} />
        <div className="tj-text">
          <h2>TREAT JAR</h2>
          <span className="tj-big"><b>{t.jar}</b> MIN</span>
          <small>saved · <b className={t.used >= t.limit ? 'tj-warn' : ''}>{t.used} of {t.limit}</b> treats used</small>
        </div>
      </div>
      <small className={`tj-today${t.tonight ? ' up' : ''}`}>{tonight}</small>
      <button className="tr-add" onClick={onAdd} disabled={busy}>I HAD A TREAT</button>
    </section>
  );
}
