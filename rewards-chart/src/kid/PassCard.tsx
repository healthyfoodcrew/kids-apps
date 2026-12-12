import type { KidSummary } from '../lib/calc';
import { TROPHIES, TROPHY_EVERY } from '../lib/calc';
import { formatMoneyShort } from '../lib/time';

const GEM_COLORS = ['#5BD45B', '#4FB8FF', '#C084FC'];
const TROPHY_COLORS = ['#CD7F32', '#D8DEE9', '#FFC94A', '#FF8CC0'];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** The treasure chest at the end of the Bonus Pass: locked, or open with gold spilling out. */
function Chest({ open }: { open: boolean }) {
  return (
    <svg className={`bp-chest${open ? ' open' : ''}`} viewBox="0 0 84 64" aria-hidden="true">
      {open ? (
        <>
          <path d="M10 22 Q42 -4 74 14 L74 18 Z" fill="#C084FC" stroke="#4C1D95" strokeWidth="3" transform="rotate(-16 10 22)" />
          <circle cx="28" cy="27" r="8" fill="#FFC94A" stroke="#B87300" strokeWidth="2" />
          <circle cx="44" cy="23" r="8" fill="#FFC94A" stroke="#B87300" strokeWidth="2" />
          <circle cx="58" cy="28" r="8" fill="#FFC94A" stroke="#B87300" strokeWidth="2" />
        </>
      ) : (
        <path d="M10 30 Q42 6 74 30 Z" fill="#C084FC" stroke="#4C1D95" strokeWidth="3" />
      )}
      <rect x="10" y="30" width="64" height="32" rx="6" fill="#9333EA" stroke="#4C1D95" strokeWidth="3" />
      <rect x="10" y="38" width="64" height="5" fill="#FFC94A" />
      {!open && (
        <>
          <path d="M38 34 v-4 a4 4 0 0 1 8 0 v4" fill="none" stroke="#FFC94A" strokeWidth="3" />
          <rect x="35" y="34" width="14" height="14" rx="3" fill="#FFC94A" stroke="#8A5600" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function passMessage(s: KidSummary): string {
  const p = s.pass;
  if (p.chestOpen) return '';
  if (p.progress >= 0.75) return 'So close! Keep going to open the';
  if (p.progress >= 0.5) return 'Halfway there! Keep going to open the';
  if (p.progress >= 0.25) return 'Gem unlocked! Every bonus job fills your pass to the';
  return 'Every bonus job fills your pass. Fill it to open the';
}

/** Pocket money: the daily-jobs base, plus the Bonus Pass that can double it. */
export function PassCard({ s }: { s: KidSummary }) {
  const p = s.pass;
  const lastLoss = s.moneyTaken[0];
  const totalLoss = -s.moneyTaken.reduce((a, b) => a + Number(b.amount), 0);
  const overdriveSpan = TROPHY_EVERY * TROPHIES.length;
  const bestOver = p.best - p.goal;

  return (
    <section className={`panel bp area-money${p.chestOpen ? ' chest-open' : ''}${p.trophies > 0 ? ' overdrive' : ''}`} aria-label="Pocket money and Bonus Pass">
      <div className="bp-top">
        <h2>POCKET MONEY</h2>
        <span className="bp-total">{formatMoneyShort(s.payout ? s.payout.amount : s.projected)}</span>
      </div>

      <div className="bp-days" aria-label="Daily jobs this week">
        {s.moneyDays.map((d, i) => (
          <span key={d.day} className={`md ${d.status}`} title={d.day}>
            <i>{d.status === 'done' ? '✓' : d.status === 'missed' ? '✕' : DAY_LETTERS[i]}</i>
          </span>
        ))}
        <span className={`bp-base${s.onTrack ? '' : ' lost'}`}>
          {formatMoneyShort(s.target)}
          {p.chestOpen && s.onTrack && <b className="bp-x2">×2</b>}
        </span>
      </div>

      {!p.chestOpen ? (
        <>
          <div className="bp-label">
            BONUS PASS
            {p.pending > 0 && <span className="bp-wait">+{p.pending} waiting for 👍</span>}
          </div>
          <div className="bp-track">
            <div className="bp-bar"><div style={{ width: `${Math.round(p.progress * 100)}%` }} /></div>
            {[0.25, 0.5, 0.75].map((f, i) => (
              <span key={f} className={`bp-gem${i < p.gems ? ' on' : ''}`} style={{ left: `calc(${f * 100}% * 0.8 - 16px)`, background: i < p.gems ? GEM_COLORS[i] : undefined }}>
                <i>{i < p.gems ? '✓' : ''}</i>
              </span>
            ))}
            <Chest open={false} />
          </div>
          <div className="bp-msg">
            {passMessage(s)} <b>LEGENDARY CHEST</b>
          </div>
        </>
      ) : (
        <>
          <div className="bp-label od">
            CHEST OPEN · ×2 MONEY · 🔥 OVERDRIVE
            {p.pending > 0 && <span className="bp-wait">+{p.pending} waiting for 👍</span>}
          </div>
          <div className="bp-od">
            <div className="bp-od-bar">
              <div style={{ width: `${Math.min(100, (p.overdrive / overdriveSpan) * 100)}%` }} />
              {bestOver > 0 && bestOver < overdriveSpan && <span className="bp-best" style={{ left: `${(bestOver / overdriveSpan) * 100}%` }} />}
            </div>
            <Chest open />
          </div>
          <div className="bp-trophies">
            {TROPHIES.map((t, i) => (
              <span key={t} className={`bp-trophy${i < p.trophies ? ' on' : ''}`} style={i < p.trophies ? { background: TROPHY_COLORS[i] } : undefined}>
                {t}
              </span>
            ))}
            <span className="bp-next">
              {p.nextTrophyIn > 0 ? `Next trophy: ${p.nextTrophyIn} more` : 'ALL TROPHIES!'}
              {bestOver > 0 && <><br />▲ your best week</>}
            </span>
          </div>
        </>
      )}

      {s.payout && <div className="bp-msg">Pocket money paid: {formatMoneyShort(s.payout.amount)}</div>}
      {!s.payout && !s.onTrack && <div className="bp-msg lost">Daily jobs missed this week, but bonus jobs still pay!</div>}
      {lastLoss && (
        <div className="loss">
          −{formatMoneyShort(totalLoss)} taken away{lastLoss.reason ? `: ${lastLoss.reason}` : ''}
          {s.moneyTaken.length > 1 ? ` (+${s.moneyTaken.length - 1} more)` : ''}
        </div>
      )}
    </section>
  );
}
