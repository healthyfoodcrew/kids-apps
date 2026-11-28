import type { CSSProperties } from 'react';
import type { TreatWeek } from '../lib/calc';

/** The minute jar: fills to `fraction` (0..1). */
function Jar({ fraction }: { fraction: number }) {
  const f = Math.max(0, Math.min(1, fraction));
  const top = 30 + (1 - f) * 62; // liquid surface between y=30 (full) and y=92 (empty)
  return (
    <svg className="tj-jar" viewBox="0 0 80 100" aria-hidden="true">
      <defs>
        <clipPath id="jar-inside"><path d="M18 26 h44 q8 0 8 10 v50 q0 10 -10 10 h-40 q-10 0 -10 -10 v-50 q0 -10 8 -10z" /></clipPath>
        <linearGradient id="jar-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7CF27C" /><stop offset="1" stopColor="#2FBF4F" /></linearGradient>
      </defs>
      <g clipPath="url(#jar-inside)">
        <rect x="0" y="0" width="80" height="100" fill="rgba(255,255,255,0.06)" />
        <path d={`M0 ${top} q20 -5 40 0 t40 0 V100 H0z`} fill="url(#jar-fill)" style={{ transition: 'd 0.6s' }} />
        <circle cx="30" cy={top + 14} r="3" fill="#fff" opacity="0.35" />
        <circle cx="50" cy={top + 26} r="2" fill="#fff" opacity="0.3" />
      </g>
      <path d="M18 26 h44 q8 0 8 10 v50 q0 10 -10 10 h-40 q-10 0 -10 -10 v-50 q0 -10 8 -10z" fill="none" stroke="#CFE6FF" strokeWidth="3" />
      <rect x="20" y="12" width="40" height="12" rx="4" fill="#FF8CC0" />
      <path d="M24 34 v40" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Treat jar: the week's bonus minutes start full and drain with every treat; shields show each day. */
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
  const todayState = t.today === 0 ? 'Treat-free so far today: +10' : t.today === 1 ? '1 treat today: +5 instead of +10' : `${t.today} treats today: no bonus today`;
  return (
    <section className="panel treats tj-card area-treats" style={{ '--kid': color } as CSSProperties} aria-label={`Treat jar: ${t.jarLeft} of ${t.jarFull} minutes left`}>
      <div className="tj-top">
        <Jar fraction={t.jarFull ? t.jarLeft / t.jarFull : 0} />
        <div className="tj-text">
          <h2>TREAT JAR</h2>
          <span className="tj-big"><b>{t.jarLeft}</b> MIN</span>
          <small>still in your jar{t.jarLeft < t.jarFull ? ` (treats drained ${t.jarFull - t.jarLeft})` : ''}</small>
        </div>
      </div>
      <small className="tj-today">{todayState}</small>
      <button className="tr-add" onClick={onAdd} disabled={busy}>I HAD A TREAT (−5 MIN)</button>
    </section>
  );
}
