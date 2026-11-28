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

const SHIELD = 'M12 2 L20 5 V11 C20 16.5 16.5 20.5 12 22 C7.5 20.5 4 16.5 4 11 V5 Z';

function Shield({ state }: { state: TreatWeek['shields'][number]['state'] }) {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
      <path d={SHIELD} className={`sh-${state}`} strokeWidth="1.8" strokeLinejoin="round" />
      {state === 'cracked' && <path d="M12 4 L10.5 9 L13.5 12 L11 18" stroke="#5a3a00" strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      {state === 'broken' && <path d="M12 3 L10 9 L14 12 L10.5 21 M5 9 L10 9 M14 12 L19.5 10" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />}
      {state === 'full' && <path d="M8.5 12 l2.4 2.4 L15.8 9.6" stroke="#5a3a00" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

/** Treat jar: the week's bonus minutes start full and drain with every treat; shields show each day. */
export function TreatJar({ t, color, busy, onAdd }: { t: TreatWeek; color: string; busy?: boolean; onAdd(): void }) {
  const todayState = t.today === 0 ? 'Treat-free so far today: +10' : t.today === 1 ? '1 treat today: shield cracked, +5' : `${t.today} treats today: shield broken, +0`;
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
      <div className="tj-shields" aria-label="This week's shields">
        {t.shields.map((s, i) => (
          <span key={s.day} className={`tj-day ${s.state}`} title={`${s.count} treat${s.count === 1 ? '' : 's'}`}>
            <Shield state={s.state} />
            <i>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</i>
          </span>
        ))}
      </div>
      <small className="tj-today">{todayState}</small>
      <button className="tr-add" onClick={onAdd} disabled={busy}>I HAD A TREAT (−5 MIN)</button>
    </section>
  );
}
