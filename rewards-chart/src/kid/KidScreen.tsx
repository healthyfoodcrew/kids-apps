import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Icon, UI_ICONS } from '../components/Icon';
import { KidAvatar } from '../components/KidAvatar';
import { summarizeKid, timerState } from '../lib/calc';
import { useFamily, useNow } from '../lib/store';
import { localParts } from '../lib/time';
import type { Job } from '../lib/types';
import { TreatJar } from './TreatCard';
import { Confetti, DogSitting, PawPrint, TILE_COLORS, TimerCard } from './parts';
import { PassCard } from './PassCard';
import { RulesButton } from './Rules';
import { TechCard } from './TechCard';

export function KidScreen() {
  const { kidId } = useParams();
  const { data, loading, toggleJob, logBonus, undoBonus, startTech, stopTech, requestTech, addTreat } = useFamily();
  const now = useNow(1000);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [levelUp, setLevelUp] = useState<{ badge: string; title: string; text: string } | null>(null);
  const prevPass = useRef<{ gems: number; open: boolean; trophies: number } | null>(null);
  const prevAllDone = useRef<boolean | null>(null);

  const kid = data.kids.find((k) => k.id === kidId);
  const s = kid ? summarizeKid(kid, data, now) : null;

  // Celebrate the moment the last morning job is ticked (not when the screen first opens).
  useEffect(() => {
    if (!s) return;
    if (prevAllDone.current === false && s.allDone) setCelebrate(true);
    prevAllDone.current = s.allDone;
  }, [s?.allDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Big celebration the moment a gem, the chest or a trophy is won on the Bonus Pass.
  useEffect(() => {
    if (!s) return;
    const now = { gems: s.pass.gems, open: s.pass.chestOpen, trophies: s.pass.trophies };
    const prev = prevPass.current;
    if (prev) {
      if (now.trophies > prev.trophies) {
        const t = ['BRONZE', 'SILVER', 'GOLD', 'LEGEND'][now.trophies - 1];
        setLevelUp({ badge: 'OVERDRIVE!', title: `${t} TROPHY`, text: `You smashed it! A ${t.toLowerCase()} trophy for going past your Bonus Pass.` });
      } else if (now.open && !prev.open) {
        setLevelUp({ badge: 'LEGENDARY!', title: 'CHEST OPEN', text: 'You filled your Bonus Pass. Your pocket money is DOUBLED this week!' });
      } else if (now.gems > prev.gems) {
        setLevelUp({ badge: 'GEM UNLOCKED!', title: ['GREEN GEM', 'BLUE GEM', 'PURPLE GEM'][now.gems - 1], text: 'Your Bonus Pass is filling up. Keep going for the Legendary Chest!' });
      }
    }
    prevPass.current = now;
  }, [s?.pass.gems, s?.pass.chestOpen, s?.pass.trophies]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  if (loading) return null;
  if (!kid || !s) return <Navigate to="/" replace />;

  const timer = timerState(data.settings, now);
  const color = kid.color;
  // Morning quests in the morning; evening quests from 3pm (or from midday once the morning ones are done).
  const hour = localParts(now, data.settings.timezone).secondsOfDay / 3600;
  const period: 'morning' | 'evening' =
    s.eveningJobs.length > 0 && (hour >= 15 || (hour >= 12 && (s.allDone || s.totalCount === 0))) ? 'evening' : 'morning';
  const all = period === 'morning' ? s.todayJobs : s.eveningJobs;
  const shown = all.filter((t) => t.job.category !== 'pet');
  const petTasks = all.filter((t) => t.job.category === 'pet');
  const petName = data.settings.pet_name || 'Bruno';
  const petDone = petTasks.length > 0 && petTasks.every((t) => t.done);

  async function tapQuest(job: Job, completionId?: string) {
    if (busy) return;
    setBusy(job.id);
    const err = await toggleJob(job, kid!.id, completionId);
    setBusy(null);
    if (err) setToast(err);
  }

  async function tapBonus(job: Job, remaining: number) {
    if (busy) return;
    if (remaining <= 0) {
      setToast('All done for this week!');
      return;
    }
    setBusy(job.id);
    const err = await logBonus(job, kid!.id);
    setBusy(null);
    setToast(
      err ??
        (Number(job.tech_minutes ?? 0) > 0
          ? `Power-Up! +${job.tech_minutes} min tech time once Mum or Dad gives a thumbs up`
          : 'Nice one! +1 on your Bonus Pass once Mum or Dad gives a thumbs up'),
    );
  }

  async function techAction(op: () => Promise<string | null>) {
    if (busy) return;
    setBusy('tech');
    const err = await op();
    setBusy(null);
    if (err) setToast(err);
  }

  async function tapTreat() {
    if (busy) return;
    setBusy('treat');
    const err = await addTreat(kid!.id);
    setBusy(null);
    setToast(
      err ??
        (s!.treats.freeLeft > 0
          ? `Free treat! Still +${s!.treats.tonight} tonight`
          : s!.treats.used + 1 > s!.treats.limit
          ? `That's more than ${s!.treats.limit} this week. The jar lid is on until Monday`
          : s!.treats.todayCounted === 0
          ? 'Got it. No treat-free bonus today. Tomorrow is a new day!'
          : 'Got it. Tomorrow is a new day!'),
        );
  }

  async function tapUndo(id: string) {
    if (busy) return;
    setBusy(id);
    const err = await undoBonus(id);
    setBusy(null);
    setToast(err ?? 'Undone');
  }


  return (
    <main className="kid-screen" style={{ '--kid': color } as CSSProperties}>
      <header className="kid-header">
        <KidAvatar kid={kid} className="avatar" />
        <div className="kid-hello">
          <h1>HEY {kid.name.toUpperCase()}!</h1>
          <div className="chips">
            <span className={`chip streak-chip${s.powerUps.streak > 0 ? ' lit' : ''}`}>{s.powerUps.streak > 0 ? `🔥 ${s.powerUps.streak}-DAY STREAK` : '🔥 START A STREAK!'}</span>
            <span className="pu-days" aria-label="Power-Ups this week">
              {s.powerUps.days.map((d) => (
                <span key={d.day} className={`pu-day ${d.state}`} title={d.day}>
                  {d.training ? '⚡' : d.treatFree ? '🛡' : ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(`${d.day}T00:00:00Z`).getUTCDay()]}
                </span>
              ))}
            </span>
          </div>
        </div>
        <RulesButton s={s} settings={data.settings} />
        <Link to="/kids" className="switch-btn" aria-label="Switch player">
          <Icon d={UI_ICONS.switch} size={22} strokeWidth={2.2} />
          <span>Switch</span>
        </Link>
      </header>

      <div className="kid-grid has-treats">
        <PassCard s={s} />

        <TimerCard timer={timer} settings={data.settings} speedDone={s.speedBonusToday} />

        <section className="area-quests" aria-label="Today's quests">
          <div className="quests-head">
            <h2>{period === 'morning' ? 'MORNING QUESTS' : 'EVENING QUESTS'}</h2>
          </div>
          {shown.length === 0 ? (
            <div className="quests-empty">No {period} quests today. Enjoy!</div>
          ) : (
            <div className={`quest-wrap${period === 'morning' && s.allDone ? ' stamped' : ''}`}>
            {period === 'morning' && s.allDone && (
              <div className="play-stamp" role="status">
                <div className="big">{s.tech.weekend ? 'ALL DONE!' : 'PLAY TIME!'}</div>
                <div className="small">{s.tech.weekend ? 'GREAT JOB · ENJOY YOUR DAY' : 'ALL JOBS DONE · GO PLAY'}</div>
              </div>
            )}
            <div className="quest-grid">
              {shown.map((t, i) => {
                const tile = TILE_COLORS[i % TILE_COLORS.length];
                const turns = t.job.assign_mode !== 'each' && t.job.kid_ids.length > 1;
                return (
                  <button
                    key={t.job.id}
                    className={`quest${t.done ? ' done' : ''}`}
                    style={{ '--tile': tile } as CSSProperties}
                    aria-pressed={t.done}
                    disabled={busy === t.job.id}
                    onClick={() => tapQuest(t.job, t.completion?.id)}
                  >
                    {t.done && (
                      <span className="stamp"><Icon d={UI_ICONS.check} size={20} strokeWidth={3.2} /></span>
                    )}
                    <span className="icon-box"><Icon name={t.job.icon} size={28} /></span>
                    <span className="title">{t.job.title}</span>
                    {turns && !t.done && <span className="turn-tag">YOUR TURN</span>}
                    <span className="foot">{t.done ? 'DONE!' : 'TAP ME'}</span>
                  </button>
                );
              })}
            </div>
            </div>
          )}
        </section>

        <TechCard
          s={s}
          settings={data.settings}
          busy={busy === 'tech'}
          onStart={(secs) => techAction(() => startTech(kid.id, Math.min(secs, s.tech.remainingSeconds)))}
          onStop={() => techAction(() => stopTech(kid.id))}
          onAsk={() => techAction(() => requestTech(kid.id))}
        />

        <section className={`pet2 area-pet${petDone ? ' done' : ''}`} aria-label={`${petName}'s task`}>
          <div className="pet2-head">
            <span className="pet2-face"><DogSitting width={56} happy={petDone} /></span>
            <span className="pet2-name">
              <b>{petName.toUpperCase()}</b>
              <small>{petDone ? 'ALL DONE!' : period === 'morning' ? 'MORNING JOB' : 'AFTERNOON JOB'}</small>
            </span>
          </div>
          <div className="pet2-title">
            {petTasks.length === 0
              ? `${petName} is all sorted!`
              : petDone
                ? `Thanks ${kid.name}! Woof!`
                : petTasks.filter((t) => !t.done).map((t) => t.job.title).join(' + ')}
          </div>
          <div className="pet2-buttons">
            {petTasks.map((t) => (
              <button
                key={t.job.id}
                className={`pet2-btn${t.done ? ' done' : ''}`}
                aria-pressed={t.done}
                aria-label={t.done ? `${t.job.title}: done (tap to undo)` : `I did it: ${t.job.title}`}
                disabled={busy === t.job.id}
                onClick={() => tapQuest(t.job, t.completion?.id)}
              >
                {t.done ? (
                  <><Icon d={UI_ICONS.check} size={18} strokeWidth={3.4} />{petTasks.length > 1 ? t.job.title.split(' ')[0].toUpperCase() : 'DONE!'}</>
                ) : (
                  <><PawPrint size={18} />{petTasks.length > 1 ? t.job.title.split(' ')[0].toUpperCase() : 'I DID IT'}</>
                )}
              </button>
            ))}
          </div>
        </section>

        <TreatJar kidId={kid.id} t={s.treats} color={color} busy={busy === 'treat'} onAdd={tapTreat} />

        <section className="panel bonus area-bonus" aria-label="Bonus jobs">
          <div className="panel-head">
            <h2>BONUS JOBS</h2>
            <span className="panel-note">Do as many as you like! ⚡ Power-Ups add tech time</span>
          </div>
          <div className="bonus-grid">
            {[...s.bonusJobs].sort((x, y) => Number(y.powerUp) - Number(x.powerUp)).map((b) => {
              const full = b.remaining <= 0;
              return (
                <div key={b.job.id} className="bonus-cell">
                  <button
                    className={`bonus-btn${b.powerUp ? ' power' : ''}${full ? ' full' : ''}${b.pendingThisWeek > 0 ? ' waiting-on' : ''}`}
                    onClick={() => tapBonus(b.job, b.remaining)}
                    disabled={busy === b.job.id}
                    aria-label={full ? `${b.job.title}: maxed out this week` : `I did ${b.job.title}`}
                  >
                    {b.powerUp && !full && <span className="pu-badge">⚡ POWER-UP</span>}
                    <Icon name={b.job.icon} size={30} strokeWidth={1.9} />
                    <span className="name">{b.job.title}</span>
                    <span className="reward">
                      {full ? 'MAXED OUT THIS WEEK' : b.powerUp ? `+${b.job.tech_minutes} MIN TECH` : '+1 BONUS PASS'}
                    </span>
                    {b.pendingThisWeek > 0 && <span className="waiting">{b.pendingThisWeek} waiting for 👍</span>}
                  </button>
                  {b.latestPendingId && (
                    <button className="undo-link" onClick={() => tapUndo(b.latestPendingId!)} aria-label={`Undo ${b.job.title}`}>
                      UNDO
                    </button>
                  )}
                </div>
              );
            })}
            {s.treats.on && (
              <div className="bonus-cell">
                <div className={`bonus-btn power treatfree${s.treats.tonight > 0 ? '' : ' off'}`} role="status">
                  <span className="pu-badge">⚡ POWER-UP</span>
                  <span className="tf-shield" aria-hidden="true">🛡</span>
                  <span className="name">No sweet treats today</span>
                  <span className="reward">{s.treats.tonight > 0 ? '+5 MIN TONIGHT' : 'TRY AGAIN TOMORROW'}</span>
                  <span className="waiting">AUTOMATIC</span>
                </div>
              </div>
            )}
            {s.bonusJobs.length === 0 && <div className="panel-note">No bonus jobs yet.</div>}
          </div>
        </section>
      </div>

      {celebrate && (
        <>
          <Confetti />
          <div className="celebrate" role="dialog" aria-modal="true" aria-label="Quests complete">
            <div className="card">
              <Icon d={UI_ICONS.unlock} size={64} />
              <h2>{s.tech.weekend ? 'ALL DONE!' : 'PLAY TIME!'}</h2>
              <p>
                {s.tech.weekend
                    ? 'All morning jobs done. Tech time is ready!'
                    : 'All morning jobs done. Go outside and play!'}
              </p>
              <button onClick={() => setCelebrate(false)}>LET'S GO!</button>
            </div>
          </div>
        </>
      )}
      {levelUp && (
        <>
          <Confetti />
          <div className="celebrate level-up" role="dialog" aria-modal="true" aria-label="Level up">
            <div className="card">
              <div className="lu-badge">{levelUp.badge}</div>
              <h2>{levelUp.title}</h2>
              <p>{levelUp.text}</p>
              <button onClick={() => setLevelUp(null)}>AWESOME!</button>
            </div>
          </div>
        </>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
