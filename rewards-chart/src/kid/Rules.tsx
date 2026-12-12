import { useState } from 'react';
import type { KidSummary } from '../lib/calc';
import { STREAK_BONUS_MINUTES, TECH_MAX_MINUTES } from '../lib/calc';
import { formatMoneyShort } from '../lib/time';
import type { Settings } from '../lib/types';

function hm(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h && m ? `${h} hr ${m} min` : h ? `${h} hr` : `${m} min`;
}

/** The rule book: short, kid-friendly, the same rules for everyone. */
export function RulesButton({ s, settings }: { s: KidSummary; settings: Settings }) {
  const [open, setOpen] = useState(false);
  const base = s.kid.weekly_tech_minutes;
  const training = s.bonusJobs.find((b) => b.powerUp);
  const trainMin = Number(training?.job.tech_minutes ?? 10);
  const trainMax = training?.job.max_per_week ?? 3;
  const limit = Number(settings.treats_per_week ?? 7);
  const max = Math.min(TECH_MAX_MINUTES, base + trainMin * trainMax + 7 * 5 + STREAK_BONUS_MINUTES);

  return (
    <>
      <button className="rules-btn" onClick={() => setOpen(true)} aria-label="The rules">
        <span aria-hidden="true">📖</span>
        <span>RULES</span>
      </button>
      {open && (
        <div className="celebrate rules-pop" role="dialog" aria-modal="true" aria-label="The rules" onClick={() => setOpen(false)}>
          <div className="card rules-card" onClick={(e) => e.stopPropagation()}>
            <h2>THE RULES</h2>
            <p className="rules-sub">Same rules for everyone. Everything starts fresh every Monday.</p>

            <div className="rules-grid">
              <section className="rule r-money">
                <h3>💰 POCKET MONEY</h3>
                <ol>
                  <li><b>Every daily job, every day</b> (Mon to Sun) = <b>{formatMoneyShort(s.target)}</b> on Sunday.</li>
                  <li><b>Bonus jobs</b> fill your <b>Bonus Pass</b>. Every one adds to your pocket money, even if you missed a daily job.</li>
                  <li>Fill the whole pass = <b>Legendary Chest</b> = pocket money <b>DOUBLED</b>.</li>
                  <li>Keep going past it for <b>Overdrive trophies</b>.</li>
                </ol>
              </section>

              <section className="rule r-tech">
                <h3>🎮 TECH TIME</h3>
                <ol>
                  <li>Everyone gets <b>{hm(base)}</b> on the weekend.</li>
                  <li>⚡ <b>20 min training</b> = <b>+{trainMin} min</b> (up to {trainMax} a week).</li>
                  <li>🛡 <b>No sweet treats all day</b> = <b>+5 min</b> that night.</li>
                  <li>🔥 A Power-Up <b>every day for a week</b> (Sun to Sat) = <b>+{STREAK_BONUS_MINUTES} min</b>.</li>
                  <li>The most you can get is <b>{hm(max)}</b> a week.</li>
                </ol>
              </section>

              <section className="rule r-fair">
                <h3>👍 FAIR PLAY</h3>
                <ol>
                  <li>Only tap jobs you really did. Mum or Dad gives a 👍 before they count.</li>
                  <li>Tap <b>I had a treat</b> every time. A treat just means no +5 that day.</li>
                  <li>More than <b>{limit} treats</b> in a week puts the jar lid on until Monday.</li>
                  <li>Mum or Dad says yes before tech time starts each day.</li>
                </ol>
              </section>
            </div>

            <button onClick={() => setOpen(false)}>GOT IT!</button>
          </div>
        </div>
      )}
    </>
  );
}
