import { describe, expect, it } from 'vitest';
import { dailyJobsFor, eventsOn, earnedSpeedBonus, kidsOnDuty, payHistory, streakFor, summarizeKid, timerState } from './calc';
import { addDays, localParts, weekStart } from './time';
import { DEFAULT_SETTINGS, type FamilyData, type Job, type Kid } from './types';

const settings = { ...DEFAULT_SETTINGS, treats_from: '2099-01-01' };
const kid: Kid = { id: 'k1', name: 'Louie', age: 7, color: '#2EE6D6', weekly_pocket_money: 8, weekly_tech_minutes: 210, sort: 1 };

function job(id: string, kind: 'daily' | 'bonus', stars = 10, days = [1, 2, 3, 4, 5, 6, 7], extra: Partial<Job> = {}): Job {
  return { id, kid_ids: ['k1'], title: id, icon: 'star', kind, period: 'morning', assign_mode: 'each', rotation_offset: 0, stars, max_per_week: 3, days, active: true, sort: 0, ...extra };
}

const jobs = [job('bed', 'daily'), job('teeth', 'daily'), job('dish', 'bonus', 15)];

// Wednesday 12 Nov 2025 07:40 in Melbourne (UTC+11) = Tuesday 20:40 UTC.
const wedMorning = new Date('2025-11-11T20:40:00Z');
const today = '2025-11-12';

function data(partial: Partial<FamilyData>): FamilyData {
  return { settings, kids: [kid], jobs, completions: [], bonusLogs: [], adjustments: [], payouts: [], techSessions: [], ...partial };
}

function done(jobId: string, day: string, atUtc: string) {
  return { id: `${jobId}-${day}`, job_id: jobId, kid_id: 'k1', day, stars: 10, created_at: atUtc };
}

describe('time helpers', () => {
  it('uses the family time zone for today', () => {
    expect(localParts(wedMorning, 'Australia/Melbourne').day).toBe(today);
    expect(localParts(wedMorning, 'Australia/Melbourne').weekday).toBe(3);
  });
  it('weeks start on Monday', () => {
    expect(weekStart(today)).toBe('2025-11-10');
    expect(weekStart('2025-11-16')).toBe('2025-11-10');
    expect(weekStart('2025-11-17')).toBe('2025-11-17');
  });
});

function allDone(from: string, n: number) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i);
    out.push(done('bed', d, `${addDays(d, -1)}T22:00:00Z`), done('teeth', d, `${addDays(d, -1)}T22:00:00Z`));
  }
  return out;
}

describe('pocket money (all or nothing)', () => {
  it('is on track mid-week but only earned once every day of the week is done', () => {
    const s = summarizeKid(kid, data({ completions: allDone('2025-11-10', 2) }), wedMorning);
    expect(s.onTrack).toBe(true);
    expect(s.weekDone).toBe(false);
    expect(s.money).toBe(0);
    const sundayNight = new Date('2025-11-16T10:00:00Z'); // Sun 9pm
    const full = summarizeKid(kid, data({ completions: allDone('2025-11-10', 7) }), sundayNight);
    expect(full.weekDone).toBe(true);
    expect(full.money).toBe(8);
    const withLoss = summarizeKid(
      kid,
      data({ completions: allDone('2025-11-10', 7), adjustments: [{ id: 'a', kid_id: 'k1', kind: 'money', amount: -0.5, reason: 'rude', day: today, created_at: '' }] }),
      sundayNight,
    );
    expect(withLoss.money).toBe(7.5);
    expect(withLoss.moneyTaken).toHaveLength(1);
  });
  it('is lost for the week once a day is missed', () => {
    const completions = allDone('2025-11-10', 1); // Tuesday missed
    const s = summarizeKid(kid, data({ completions }), wedMorning);
    expect(s.onTrack).toBe(false);
    expect(s.missedDays).toEqual(['2025-11-11']);
    expect(s.money).toBe(0);
  });
});

describe('Bonus Pass: bonus jobs pay their own share of pocket money', () => {
  const sundayNight = new Date('2025-11-16T10:00:00Z');
  const log = (id: string, day: string, status: 'approved' | 'pending' = 'approved', job_id = 'dish') =>
    ({ id, job_id, kid_id: 'k1', day, stars: 15, tech_minutes: 0, status, created_at: `${day}T01:00:00Z` });
  const gk = { ...kid, bonus_goal: 4 };
  it('pays a share of the weekly amount for each bonus job, even if a daily job was missed', () => {
    const bonusLogs = [log('b1', '2025-11-11'), log('b2', '2025-11-12'), log('b3', '2025-11-13', 'pending')];
    const s = summarizeKid(gk, data({ bonusLogs }), sundayNight); // no daily jobs done
    expect(s.pass.points).toBe(2);
    expect(s.pass.pending).toBe(1);
    expect(s.pass.dollars).toBe(4); // $8 x 2/4
    expect(s.weekDone).toBe(false);
    expect(s.money).toBe(4);
  });
  it('doubles pocket money at the goal, then Overdrive earns a trophy every 5 extra', () => {
    const bonusLogs = Array.from({ length: 10 }, (_, i) => log(`b${i}`, '2025-11-12'));
    const s = summarizeKid(gk, data({ completions: allDone('2025-11-10', 7), bonusLogs }), sundayNight);
    expect(s.pass.chestOpen).toBe(true);
    expect(s.money).toBe(16);
    expect(s.pass.overdrive).toBe(6);
    expect(s.pass.trophies).toBe(1);
    expect(s.pass.nextTrophyIn).toBe(4);
    expect(s.pass.gems).toBe(3);
  });
  it('no longer lets "needed" bonus jobs block the daily-job money', () => {
    const needJobs = jobs.map((j) => (j.id === 'dish' ? { ...j, money_min: 2 } : j));
    const s = summarizeKid(kid, data({ jobs: needJobs, completions: allDone('2025-11-10', 7) }), sundayNight);
    expect(s.weekDone).toBe(true);
    expect(s.money).toBe(8);
  });
  it('remembers the best week so far', () => {
    const bonusLogs = [log('o1', '2025-11-04'), log('o2', '2025-11-05'), log('o3', '2025-11-06'), log('n1', '2025-11-11')];
    expect(summarizeKid(gk, data({ bonusLogs }), sundayNight).pass.best).toBe(3);
  });
});

describe('Power-Ups add tech time', () => {
  const t = (id: string, day: string) => ({ id, kid_id: 'k1', day, created_at: `${day}T01:00:00Z` });
  const on = { ...settings, treats_from: '2025-01-01' };
  const tk = { ...kid, treats_on: true };
  const train = job('train', 'bonus', 0, [1, 2, 3, 4, 5, 6, 7], { tech_minutes: 10, title: '20min Training' });
  const pjobs = [...jobs, train];
  const tlog = (id: string, day: string, status: 'approved' | 'pending' = 'approved') =>
    ({ id, job_id: 'train', kid_id: 'k1', day, stars: 0, tech_minutes: 0, status, created_at: `${day}T01:00:00Z` });
  const friMorning = new Date('2025-11-13T21:00:00Z'); // Fri 14 Nov
  it('training adds 10 min each (approved), and does not count on the Bonus Pass', () => {
    const s = summarizeKid({ ...tk, weekly_tech_minutes: 150 }, data({ jobs: pjobs, bonusLogs: [tlog('a', '2025-11-10'), tlog('b', '2025-11-12'), tlog('c', '2025-11-13', 'pending')], treatLogs: [t('x', '2025-11-09'), t('y', '2025-11-10'), t('z', '2025-11-11'), t('w', '2025-11-12'), t('v', '2025-11-13')], settings: on }), friMorning);
    expect(s.tech.training).toBe(20);
    expect(s.tech.trainingPending).toBe(1);
    expect(s.pass.points).toBe(0);
    expect(s.bonusJobs.find((b) => b.job.id === 'train')?.powerUp).toBe(true);
    expect(s.tech.total).toBe(150 + 20);
  });
  it('a Power-Up every day of the week adds a 10 minute streak bonus', () => {
    // Sun 9 - Fri 14 treat-free; Saturday 15 trains -> all 7 days
    const satNight = new Date('2025-11-15T09:00:00Z');
    const s = summarizeKid(tk, data({ jobs: pjobs, bonusLogs: [tlog('a', '2025-11-15')], settings: on }), satNight);
    expect(s.powerUps.allWeek).toBe(true);
    expect(s.powerUps.allWeek).toBe(true);
    expect(s.treats.jar).toBe(6 * 5);
    expect(s.powerUps.streak).toBeGreaterThanOrEqual(7);
  });
  it('Power-Ups stop at 3 hr 30 min for the week', () => {
    const k150 = { ...tk, weekly_tech_minutes: 150 };
    const satNight = new Date('2025-11-15T09:00:00Z');
    const bonusLogs = [tlog('a', '2025-11-10'), tlog('b', '2025-11-12'), tlog('c', '2025-11-15')];
    const s = summarizeKid(k150, data({ jobs: pjobs, bonusLogs, settings: on }), satNight);
    // 150 + 30 training + 30 treat-free (Sun-Fri) + 10 streak = 220, capped at 210
    expect(s.tech.total).toBe(210);
    expect(s.tech.maxed).toBe(true);
    expect(s.tech.training + s.tech.treats + s.tech.streakBonus).toBe(60);
  });
  it('a treat breaks the streak but takes nothing away', () => {
    const s = summarizeKid(tk, data({ jobs: pjobs, treatLogs: [t('a', '2025-11-12')], settings: on }), friMorning);
    expect(s.powerUps.streak).toBe(1); // Thursday only
    expect(s.powerUps.days.find((d) => d.day === '2025-11-12')?.state).toBe('missed');
    expect(s.treats.jar).toBe(4 * 5); // Sun, Mon, Tue, Thu
  });
});

describe('treat jar', () => {
  const t = (id: string, day: string) => ({ id, kid_id: 'k1', day, created_at: `${day}T01:00:00Z` });
  const on = { ...settings, treats_from: '2025-01-01' };
  const tk = { ...kid, treats_on: true };
  const friMorning = new Date('2025-11-13T21:00:00Z'); // Fri 14 Nov
  it('starts empty and fills overnight: +5 for a treat-free day, nothing with a treat', () => {
    // Sun 9 (last week) 0, Mon 0, Tue 1, Wed 3, Thu 1, Fri (today) 0
    const treatLogs = [t('a', '2025-11-11'), t('b', '2025-11-12'), t('c', '2025-11-12'), t('d', '2025-11-12'), t('e', '2025-11-13')];
    const s = summarizeKid(tk, data({ treatLogs, settings: on }), friMorning);
    expect(s.treats.jar).toBe(5 + 5); // Sun, Mon
    expect(s.treats.tonight).toBe(5);
    expect(s.treats.used).toBe(5);
    expect(s.tech.total).toBe(210);
  });
  it('past 7 treats the lid goes on: nothing more goes in, nothing is taken out', () => {
    // one a day Sun..Thu (5), then 3 on Fri -> 8
    const treatLogs = [...['09', '10', '11', '12', '13'].map((d, i) => t(`x${i}`, `2025-11-${d}`)), t('y1', '2025-11-14'), t('y2', '2025-11-14'), t('y3', '2025-11-14')];
    const satMorning = new Date('2025-11-14T21:00:00Z');
    const s = summarizeKid(tk, data({ treatLogs, settings: on }), satMorning);
    expect(s.treats.lidOn).toBe(true);
    expect(s.treats.jar).toBe(0); // a treat every day: nothing
    expect(s.treats.tonight).toBe(0);
  });
  it('free weekend treats cost nothing and skip the weekly limit', () => {
    // Sun 9 Nov: 2 treats with 2 free on weekends -> still +10; Mon 1 treat -> +5
    const treatLogs = [t('a', '2025-11-09'), t('b', '2025-11-09'), t('c', '2025-11-10')];
    const s = summarizeKid(tk, data({ treatLogs, settings: { ...on, treats_free_weekend: 2 } }), friMorning);
    expect(s.treats.jar).toBe(5 + 0 + 5 + 5 + 5);
    expect(s.treats.used).toBe(1);
  });
  it('uses the weekly limit from settings', () => {
    const treatLogs = [t('a', '2025-11-10'), t('b', '2025-11-11'), t('c', '2025-11-12')];
    const s = summarizeKid(tk, data({ treatLogs, settings: { ...on, treats_per_week: 2 } }), friMorning);
    expect(s.treats.lidOn).toBe(true);
    expect(s.treats.jar).toBe(5); // Sun only; lid on from Wed
  });
  it("doesn't count days before the tracker started", () => {
    const s = summarizeKid(tk, data({ settings: { ...settings, treats_from: '2025-11-12' } }), friMorning);
    expect(s.treats.jar).toBe(10); // Wed + Thu only
  });
  it('adds nothing and shows as off when switched off for a child', () => {
    const s = summarizeKid(kid, data({ treatLogs: [t('a', '2025-11-10')], settings: on }), wedMorning);
    expect(s.treats.on).toBe(false);
    expect(s.treats.minutes).toBe(0);
    expect(s.tech.total).toBe(210);
  });
});

describe('parent pay-day overrides', () => {
  it('a parent can mark a missed day as paid, or a done day as no pay', () => {
    const completions = allDone('2025-11-10', 1); // Tuesday missed
    const fixed = summarizeKid(kid, data({ completions, payOverrides: [{ kid_id: 'k1', day: '2025-11-11', counts: true }] }), wedMorning);
    expect(fixed.onTrack).toBe(true);
    expect(fixed.moneyDays[1]).toMatchObject({ status: 'done', override: true });
    const docked = summarizeKid(kid, data({ completions: allDone('2025-11-10', 2), payOverrides: [{ kid_id: 'k1', day: '2025-11-10', counts: false }] }), wedMorning);
    expect(docked.onTrack).toBe(false);
  });
});

describe('stars and tech time', () => {
  it('only bonus jobs earn stars; stars turn into tech minutes on a track sized to the bonus jobs', () => {
    const completions = allDone('2025-11-10', 3); // regular jobs: no stars
    const s = summarizeKid(kid, data({ completions }), wedMorning);
    expect(s.weekStars).toBe(0);
    // One bonus job (15 x 3 = 45) + speed bonus (5 school days x 20 = 100) = 145 max
    expect(s.milestones.map((m) => m.stars)).toEqual([30, 60, 85, 115, 145]);
    expect(s.milestones.map((m) => m.minutes)).toEqual([30, 60, 85, 115, 145]);
    const bonusLogs = [{ id: 'b1', job_id: 'dish', kid_id: 'k1', day: today, stars: 15, tech_minutes: 0, status: 'approved' as const, created_at: '' }];
    const more = summarizeKid(kid, data({ completions, bonusLogs }), wedMorning);
    expect(more.weekStars).toBe(15);
    expect(more.starMinutes).toBe(15);
    expect(more.milestonesReached).toBe(0);
    // Changing the rate re-labels the track by itself.
    const half = summarizeKid(kid, data({ completions, bonusLogs, settings: { ...settings, minutes_per_10_stars: 5 } }), wedMorning);
    expect(half.starMinutes).toBe(7);
    expect(half.milestones.map((m) => m.minutes)).toEqual([15, 30, 42, 57, 72]);
  });
  it('counts only approved bonus jobs; pending ones show separately', () => {
    const bonusLogs = [
      { id: 'b1', job_id: 'dish', kid_id: 'k1', day: today, stars: 15, tech_minutes: 10, status: 'approved' as const, created_at: '2025-11-11T20:00:00Z' },
      { id: 'b2', job_id: 'dish', kid_id: 'k1', day: today, stars: 15, tech_minutes: 10, status: 'pending' as const, created_at: '2025-11-11T20:10:00Z' },
    ];
    const s = summarizeKid(kid, data({ bonusLogs }), wedMorning);
    expect(s.weekStars).toBe(15);
    expect(s.pendingStars).toBe(15);
    expect(s.bonusJobs[0].remaining).toBe(1);
    expect(s.tech.earned).toBe(0); // stars no longer add tech time
  });
  it('parent changes count all week, then it starts again on Monday', () => {
    const adjustments = [
      { id: 'a1', kid_id: 'k1', kind: 'tech' as const, amount: -10, reason: 'screens after bedtime', day: today, created_at: '' },
      { id: 'a3', kid_id: 'k1', kind: 'tech' as const, amount: 5, reason: 'helpful', day: today, created_at: '' },
      { id: 'a4', kid_id: 'k1', kind: 'tech' as const, amount: -60, reason: 'last week', day: '2025-11-09', created_at: '' },
    ];
    const s = summarizeKid(kid, data({ adjustments }), wedMorning);
    expect(s.tech.taken).toBe(10);
    expect(s.tech.given).toBe(5);
    expect(s.tech.total).toBe(210 + 5 - 10);
  });
});

describe('pay day', () => {
  const sundayEvening = new Date('2025-11-16T08:00:00Z'); // Sun 16 Nov, 7pm Melbourne
  const kidSince = { ...kid, created_at: '2025-10-27T00:00:00Z' };
  it('lists each week, newest first, as due on Sunday and missed after that', () => {
    const payouts = [{ id: 'p1', kid_id: 'k1', week_start: '2025-10-27', amount: 3, paid_at: '' }];
    const completions = [...allDone('2025-11-03', 7), ...allDone('2025-11-10', 7)];
    const hist = payHistory(kidSince, data({ kids: [kidSince], payouts, completions }), sundayEvening);
    expect(hist.map((w) => [w.weekStart, w.status, w.amount])).toEqual([
      ['2025-11-10', 'due', 8],
      ['2025-11-03', 'missed', 8],
      ['2025-10-27', 'paid', 0],
    ]);
  });
  it('does not count a week with nothing earned as missed', () => {
    const hist = payHistory(kidSince, data({ kids: [kidSince] }), sundayEvening);
    expect(hist[1].status).toBe('none');
  });
  it('shows the current week as in progress before Sunday', () => {
    const hist = payHistory(kidSince, data({ kids: [kidSince] }), wedMorning);
    expect(hist[0].status).toBe('in-progress');
  });
});

describe('speed bonus and streak', () => {
  it('awards the speed bonus when everything is done 15+ minutes before leaving', () => {
    // Done at 7:50am local (20:50Z previous day): leave 8:15, deadline 8:00 → yes
    const early = [done('bed', today, '2025-11-11T20:45:00Z'), done('teeth', today, '2025-11-11T20:50:00Z')];
    expect(earnedSpeedBonus('k1', today, jobs, early, settings)).toBe(true);
    // Teeth at 8:05am local → no
    const late = [done('bed', today, '2025-11-11T20:45:00Z'), done('teeth', today, '2025-11-11T21:05:00Z')];
    expect(earnedSpeedBonus('k1', today, jobs, late, settings)).toBe(false);
    // Saturday isn't a school day → no bonus
    const sat = '2025-11-15';
    const satDone = [done('bed', sat, '2025-11-14T20:00:00Z'), done('teeth', sat, '2025-11-14T20:00:00Z')];
    expect(earnedSpeedBonus('k1', sat, jobs, satDone, settings)).toBe(false);
  });

  it('counts days in a row, and today only once it is finished', () => {
    const completions = [] as ReturnType<typeof done>[];
    for (const d of [addDays(today, -1), addDays(today, -2)]) {
      completions.push(done('bed', d, `${d}T00:00:00Z`), done('teeth', d, `${d}T00:00:00Z`));
    }
    completions.push(done('bed', addDays(today, -4), 'x'), done('teeth', addDays(today, -4), 'x'));
    expect(streakFor('k1', today, jobs, completions)).toBe(2);
    completions.push(done('bed', today, 'x'), done('teeth', today, 'x'));
    expect(streakFor('k1', today, jobs, completions)).toBe(3);
  });
});

describe('school countdown', () => {
  it('moves through the zones as leave time gets closer', () => {
    expect(timerState(settings, new Date('2025-11-11T20:40:00Z')).phase).toBe('bonus'); // 7:40, 35 min left
    expect(timerState(settings, new Date('2025-11-11T21:05:00Z')).phase).toBe('move'); // 8:05
    expect(timerState(settings, new Date('2025-11-11T21:12:00Z')).phase).toBe('closing'); // 8:12
    expect(timerState(settings, new Date('2025-11-11T21:20:00Z')).phase).toBe('go'); // 8:20
    expect(timerState(settings, new Date('2025-11-11T23:00:00Z')).phase).toBe('none'); // 10:00
    expect(timerState(settings, new Date('2025-11-14T20:40:00Z')).schoolDay).toBe(false); // Saturday
  });
});

describe('shared jobs, turns and evening jobs', () => {
  it('gives an "everyone" job to every assigned kid', () => {
    const j = job('teeth', 'daily', 10, [1, 2, 3, 4, 5, 6, 7], { kid_ids: ['k1', 'k2'] });
    expect(kidsOnDuty(j, today)).toEqual(['k1', 'k2']);
  });

  it('takes turns each time the job comes round, skipping days it is off', () => {
    const j = job('bins', 'daily', 10, [1, 2, 3, 4, 5], { kid_ids: ['k1', 'k2'], assign_mode: 'rotate_daily' });
    // Mon 10 Nov 2025 → Fri 14 Nov, then Mon 17 Nov carries on alternating.
    const seq = ['2025-11-10', '2025-11-11', '2025-11-12', '2025-11-13', '2025-11-14', '2025-11-17'].map((d) => kidsOnDuty(j, d)[0]);
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
  });

  it('takes turns weekly, and the offset changes whose turn it is', () => {
    const j = job('bath', 'daily', 10, [1, 2, 3, 4, 5, 6, 7], { kid_ids: ['k1', 'k2'], assign_mode: 'rotate_weekly' });
    const a = kidsOnDuty(j, '2025-11-10')[0];
    expect(kidsOnDuty(j, '2025-11-16')[0]).toBe(a); // same week
    expect(kidsOnDuty(j, '2025-11-17')[0]).not.toBe(a); // next week
    expect(kidsOnDuty({ ...j, rotation_offset: 1 }, '2025-11-10')[0]).not.toBe(a);
  });

  it('keeps evening jobs separate from morning quests (which unlock tech time)', () => {
    const jobs2 = [job('bed', 'daily'), job('dishes', 'daily', 10, [1, 2, 3, 4, 5, 6, 7], { period: 'evening' })];
    expect(dailyJobsFor('k1', jobs2, today, 'morning').map((x) => x.id)).toEqual(['bed']);
    expect(dailyJobsFor('k1', jobs2, today, 'evening').map((x) => x.id)).toEqual(['dishes']);
    const s = summarizeKid(kid, data({ jobs: jobs2, completions: [done('bed', today, '2025-11-11T20:00:00Z')] }), wedMorning);
    expect(s.allDone).toBe(true);
    expect(s.eveningJobs).toHaveLength(1);
    expect(s.eveningDone).toBe(0);
  });
});

describe('tech time dead', () => {
  it('zeroes tech time while banned and ends by itself when the time is up', () => {
    const banned = { ...kid, tech_banned: true, tech_ban_until: '2025-11-14T00:00:00Z', tech_ban_reason: 'Lied about homework' };
    const s = summarizeKid(banned, data({ kids: [banned] }), wedMorning);
    expect(s.tech.ban?.reason).toBe('Lied about homework');
    expect(s.tech.total).toBe(0);
    const later = summarizeKid(banned, data({ kids: [banned] }), new Date('2025-11-15T00:00:00Z'));
    expect(later.tech.ban).toBeNull();
    expect(later.tech.total).toBe(210);
  });
  it('stays banned until lifted when there is no end time', () => {
    const banned = { ...kid, tech_banned: true, tech_ban_until: null };
    expect(summarizeKid(banned, data({ kids: [banned] }), new Date('2030-01-01T00:00:00Z')).tech.ban).not.toBeNull();
  });
});

describe("Bruno's tasks", () => {
  it('gives the two boys different dog jobs each day, swapping the next day', () => {
    const feed = job('feed', 'daily', 10, [1, 2, 3, 4, 5, 6, 7], { kid_ids: ['k1', 'k2'], assign_mode: 'rotate_daily', rotation_offset: 0, category: 'pet' });
    const water = job('water', 'daily', 10, [1, 2, 3, 4, 5, 6, 7], { kid_ids: ['k1', 'k2'], assign_mode: 'rotate_daily', rotation_offset: 1, category: 'pet' });
    for (const d of ['2025-11-10', '2025-11-11', '2025-11-12', '2025-11-16', '2025-11-17']) {
      expect(kidsOnDuty(feed, d)[0]).not.toBe(kidsOnDuty(water, d)[0]);
      expect(kidsOnDuty(feed, d)[0]).not.toBe(kidsOnDuty(feed, addDays(d, 1))[0]);
    }
  });
});

describe('weekend tech timer', () => {
  const sat = new Date('2025-11-14T23:00:00Z'); // Sat 15 Nov 2025, 10am Melbourne
  it('counts down from the weekly allowance and never overruns a session', () => {
    const techSessions = [
      { id: 's1', kid_id: 'k1', started_at: '2025-11-14T22:00:00Z', allowed_seconds: 30 * 60, ended_at: null }, // ran 60 min but only 30 allowed
      { id: 's2', kid_id: 'k1', started_at: '2025-11-07T22:00:00Z', allowed_seconds: 3600, ended_at: '2025-11-07T23:00:00Z' }, // last week
    ];
    const s = summarizeKid(kid, data({ techSessions }), sat);
    expect(s.tech.weekend).toBe(true);
    expect(s.tech.usedSeconds).toBe(30 * 60);
    expect(s.tech.remainingSeconds).toBe(210 * 60 - 30 * 60);
    expect(s.tech.running).toBeNull(); // its allowed time is used up
  });
  it('shows a running timer and is not the weekend on school days', () => {
    const techSessions = [{ id: 's1', kid_id: 'k1', started_at: '2025-11-14T22:50:00Z', allowed_seconds: 3600, ended_at: null }];
    const s = summarizeKid(kid, data({ techSessions }), sat);
    expect(s.tech.running?.id).toBe('s1');
    expect(s.tech.remainingSeconds).toBe(210 * 60 - 600);
    expect(summarizeKid(kid, data({}), wedMorning).tech.weekend).toBe(false);
  });
  it('counts down the time they chose, and the rest carries over', () => {
    // Picked 30 min at 9:50am; it's 10am, so 20 min left of this go.
    const techSessions = [{ id: 's1', kid_id: 'k1', started_at: '2025-11-14T22:50:00Z', allowed_seconds: 30 * 60, ended_at: null }];
    const s = summarizeKid(kid, data({ techSessions }), sat);
    expect(s.tech.sessionLeft).toBe(20 * 60);
    expect(s.tech.remainingSeconds).toBe(200 * 60);
    // Next day (Sunday) the session is over and what's left of the week is still there.
    const sun = summarizeKid(kid, data({ techSessions }), new Date('2025-11-15T23:00:00Z'));
    expect(sun.tech.running).toBeNull();
    expect(sun.tech.sessionLeft).toBe(0);
    expect(sun.tech.remainingSeconds).toBe(180 * 60);
    // Monday: a fresh week, back to the full allowance.
    const mon = summarizeKid(kid, data({ techSessions }), new Date('2025-11-16T23:00:00Z'));
    expect(mon.tech.remainingSeconds).toBe(210 * 60);
  });
});

describe('calendar', () => {
  const ev = (p: object) => ({ id: 'e', title: 'Camp', icon: 'star', kid_ids: [], day: '2026-11-10', end_day: null, start_time: null, repeat: 'none', note: null, created_at: '', ...p }) as any;
  it('shows multi-day events on every day they run', () => {
    const camp = ev({ end_day: '2026-11-12' });
    expect(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((d) => eventsOn([camp], d).length)).toEqual([0, 1, 1, 1, 0]);
  });
  it('stops weekly events after their end date', () => {
    const swim = ev({ repeat: 'weekly', end_day: '2026-11-20' });
    expect(eventsOn([swim], '2026-11-17').length).toBe(1);
    expect(eventsOn([swim], '2026-11-24').length).toBe(0);
  });
});
