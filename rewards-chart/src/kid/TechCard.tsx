import { useEffect, useRef, useState } from 'react';
import { playTimesUp, playWarning, unlockSound } from '../lib/sound';
import { Icon, UI_ICONS } from '../components/Icon';
import type { KidSummary } from '../lib/calc';
import { banEndText, localParts } from '../lib/time';
import type { Settings } from '../lib/types';

function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const PLAY = 'M7 4l13 8-13 8z';
const PAUSE = 'M7 4h4v16H7z M13 4h4v16h-4z';

/**
 * Tech time: locked on school days; on weekends a start/pause countdown of the week's minutes.
 * Morning jobs have to be done, then Mum or Dad says yes (once each day), before it can start.
 */
export function TechCard({
  s,
  settings,
  busy,
  onStart,
  onStop,
  onAsk,
}: {
  s: KidSummary;
  settings: Settings;
  busy: boolean;
  onStart(seconds: number): void;
  onStop(): void;
  onAsk(): void;
}) {
  const t = s.tech;
  const mins = Math.floor(t.remainingSeconds / 60);
  const [picking, setPicking] = useState(false);

  // Sounds: a chime at 1 minute left, and a jingle when the chosen time runs out (not when paused).
  const last = useRef(t.sessionLeft);
  useEffect(() => {
    const prev = last.current;
    const now = t.running ? t.sessionLeft : 0;
    if (prev > 60 && now <= 60 && now > 0) playWarning();
    if (prev > 0 && prev <= 3 && now === 0) playTimesUp();
    last.current = now;
  }, [t.sessionLeft, t.running]);
  if (t.ban) {
    return (
      <section className="panel tech dead area-tech" aria-label="Tech time banned">
        <div className="row">
          <span className="title"><Icon d={UI_ICONS.gamepad} size={24} strokeWidth={1.9} />TECH TIME</span>
          <span className="status">BANNED</span>
        </div>
        <div className="dead-title">TECH TIME DEAD</div>
        <div className="log">
          <span className="until">Banned {banEndText(t.ban.until, settings.timezone)}</span>
          {t.ban.reason && <span className="minus">Reason: {t.ban.reason}</span>}
        </div>
      </section>
    );
  }

  if (!t.weekend) {
    const wd = localParts(new Date(), settings.timezone).weekday;
    const nextFree = [6, 7, 1, 2, 3, 4, 5].find((d) => !settings.school_days.includes(d) && d > wd) ?? 6;
    const dayName = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][nextFree - 1];
    return (
      <section className="panel tech t-locked t2 area-tech" aria-label="Tech time, weekends only">
        <div className="row">
          <span className="title"><Icon d={UI_ICONS.gamepad} size={26} strokeWidth={1.9} />TECH TIME</span>
          <span className="t2-opens"><Icon d={UI_ICONS.lock} size={14} strokeWidth={2.6} />OPENS {dayName.slice(0, 3).toUpperCase()}</span>
        </div>
        <TechMeter t={t} mins={mins} label="SAVED FOR THE WEEKEND" />
      </section>
    );
  }

  if (t.running) {
    return (
      <section className="panel tech t-running area-tech" aria-label="Tech time running">
        <div className="row">
          <span className="title">TECH TIME</span>
          <span className="status"><span className="live-dot" />ON NOW</span>
        </div>
        <div className="countdown" role="timer" aria-label={`${Math.ceil(t.sessionLeft / 60)} minutes left of this go`}>{clock(t.sessionLeft)}</div>
        <div className="note">{mins} min left this week</div>
        <button className="t-btn pause" onClick={onStop} disabled={busy}><Icon d={PAUSE} size={22} filled />PAUSE</button>
      </section>
    );
  }

  if (t.remainingSeconds <= 0) {
    return (
      <section className="panel tech t-locked area-tech" aria-label="Tech time used up">
        <div className="row">
          <span className="title">TECH TIME</span>
          <span className="status">ALL USED</span>
        </div>
        <div className="dead-title" style={{ color: '#FFC94A', textShadow: 'none' }}>TIME'S UP!</div>
        <div className="note">Starts again on Monday. Power-Ups earn extra minutes!</div>
      </section>
    );
  }

  const morningLeft = s.totalCount - s.doneCount;
  const paused = t.usedSeconds > 0;
  return (
    <section className={`panel tech ${paused ? 't-paused' : 't-ready'} area-tech`} aria-label="Tech time ready">
      <div className="row">
        <span className="title">TECH TIME</span>
        <span className="status">{t.approval !== 'approved' && morningLeft === 0 ? 'NEEDS A YES' : paused ? 'PAUSED' : 'READY'}</span>
      </div>
      {paused ? (
        <>
          <div className="countdown">{clock(t.remainingSeconds)}</div>
          <div className="note">left this week</div>
        </>
      ) : (
        <TechMeter t={t} mins={mins} label="READY TO PLAY" compact />
      )}
      {morningLeft > 0 ? (
        <button className="t-btn wait" disabled>
          <Icon d={UI_ICONS.lock} size={20} />DO {morningLeft} MORNING {morningLeft === 1 ? 'JOB' : 'JOBS'} FIRST
        </button>
      ) : t.approval === 'none' ? (
        <button className="t-btn ask" onClick={onAsk} disabled={busy}>
          <Icon d={UI_ICONS.lock} size={20} />ASK MUM OR DAD
        </button>
      ) : t.approval === 'requested' ? (
        <button className="t-btn wait asked" disabled>
          <span className="live-dot" />WAITING FOR A YES…
        </button>
      ) : (
        <button className={`t-btn ${paused ? 'resume' : 'start'}`} onClick={() => { unlockSound(); setPicking(true); }} disabled={busy}>
          <Icon d={PLAY} size={22} filled />{paused ? 'PLAY MORE' : 'START'}
        </button>
      )}
      {picking && (
        <TimePicker
          maxSeconds={t.remainingSeconds}
          onPick={(secs) => {
            setPicking(false);
            onStart(secs);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}

function niceTime(mins: number): string {
  if (mins < 60) return `${mins} MIN`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} HR ${m} MIN` : `${h} ${h === 1 ? 'HOUR' : 'HOURS'}`;
}

const UP = 'M6 15l6-6 6 6';
const DOWN = 'M6 9l6 6 6-6';

/** "How long do you want to play?": hours and minutes dials, up to what's left this week. */
function TimePicker({ maxSeconds, onPick, onClose }: { maxSeconds: number; onPick(seconds: number): void; onClose(): void }) {
  const maxMins = Math.floor(maxSeconds / 60);
  const [total, setTotal] = useState(Math.min(30, maxMins));
  const clamp = (m: number) => Math.max(Math.min(5, maxMins), Math.min(maxMins, m));
  const hours = Math.floor(total / 60);
  const mins = total % 60;

  const dial = (label: string, value: number, up: () => void, down: () => void, canUp: boolean, canDown: boolean) => (
    <div className="tp-dial">
      <button onClick={up} disabled={!canUp} aria-label={`More ${label.toLowerCase()}`}><Icon d={UP} size={34} strokeWidth={3.2} /></button>
      <span className="tp-num">{String(value).padStart(label === 'MINUTES' ? 2 : 1, '0')}</span>
      <span className="tp-unit">{label}</span>
      <button onClick={down} disabled={!canDown} aria-label={`Less ${label.toLowerCase()}`}><Icon d={DOWN} size={34} strokeWidth={3.2} /></button>
    </div>
  );

  return (
    <div className="tp-overlay" role="dialog" aria-label="How long do you want to play?" onClick={onClose}>
      <div className="tp-card" onClick={(e) => e.stopPropagation()}>
        <h3>HOW LONG DO YOU WANT TO PLAY?</h3>
        <p className="tp-sub">You have {niceTime(maxMins).toLowerCase()} left this week</p>
        <div className="tp-dials">
          {dial('HOURS', hours, () => setTotal(clamp(total + 60)), () => setTotal(clamp(total - 60)), total + 60 <= maxMins, total - 60 >= 5)}
          <span className="tp-colon">:</span>
          {dial(
            'MINUTES',
            mins,
            () => setTotal(clamp(total + 5)),
            () => setTotal(clamp(total - 5)),
            total + 5 <= maxMins,
            total - 5 >= 5,
          )}
        </div>
        <div className="tp-bar" aria-hidden="true">
          <span className="tp-bar-fill" style={{ width: `${maxMins ? Math.round((total / maxMins) * 100) : 0}%` }} />
        </div>
        <div className="tp-bar-key">
          <span className="now"><i />PLAYING NOW: {niceTime(total)}</span>
          <span className="later"><i />{maxMins - total > 0 ? `SAVED FOR LATER: ${niceTime(maxMins - total)}` : 'NOTHING LEFT AFTER THIS'}</span>
        </div>
        <button className="tp-go" onClick={() => onPick(total * 60)}>
          <Icon d={PLAY} size={24} filled />PLAY {niceTime(total)}
        </button>
        {total < maxMins && (
          <button className="tp-all" onClick={() => onPick(maxSeconds)}>
            ALL MY TIME ({niceTime(maxMins)})
          </button>
        )}
        <button className="tp-cancel" onClick={onClose}>NOT NOW</button>
      </div>
    </div>
  );
}

function hm(mins: number): { h: number; m: number } {
  return { h: Math.floor(mins / 60), m: mins % 60 };
}

/** Big "4 HR 15 MIN" plus a coloured bar showing where the minutes came from. */
function TechMeter({ t, mins, label, compact }: { t: KidSummary['tech']; mins: number; label: string; compact?: boolean }) {
  const treatsPlus = Math.max(0, t.treats);
  const lost = t.taken + Math.max(0, -t.treats);
  const parts = [
    { key: 'week', n: t.base, label: 'Weekend', color: '#4FB8FF' },
    { key: 'treats', n: treatsPlus, label: '🛡 Treat-free', color: '#7CF27C' },
    { key: 'training', n: t.training, label: '⚡ Training', color: '#FFE14A' },
    { key: 'streak', n: t.streakBonus, label: '🔥 Streak', color: '#FF8A3D' },
    { key: 'given', n: t.given, label: 'Mum & Dad', color: '#C792FF' },
  ].filter((p) => p.n > 0);
  const gross = parts.reduce((a, p) => a + p.n, 0) || 1;
  const { h, m } = hm(mins);
  return (
    <div className={`t2-meter${compact ? ' compact' : ''}`}>
      <div className="t2-big">
        {h > 0 && <><b>{h}</b><span>HR</span></>}
        {(m > 0 || h === 0) && <><b>{m}</b><span>MIN</span></>}
      </div>
      <div className="t2-label">{label}{t.maxed && <span className="t2-maxed">MAXED OUT!</span>}</div>
      {!compact && (
        <>
          <div className="t2-bar" aria-hidden="true">
            {parts.map((p) => (
              <span key={p.key} style={{ flexGrow: p.n, background: p.color }} />
            ))}
            {lost > 0 && <i className="t2-lost" style={{ width: `${Math.min(100, (lost / gross) * 100)}%` }} />}
          </div>
          <div className="t2-key">
            {parts.map((p) => (
              <span key={p.key}><i style={{ background: p.color }} />{p.label} <b>+{p.n}</b></span>
            ))}
            {lost > 0 && (
              <span className="lost"><i />Taken away <b>−{lost}</b></span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
