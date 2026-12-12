import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { addDays, localParts } from './time';
import {
  DEFAULT_SETTINGS,
  type AdjustmentKind,
  type AssignMode,
  type JobPeriod,
  type BonusStatus,
  type FamilyData,
  type Job,
  type Kid,
  type Role,
  type Settings,
} from './types';

// ─────────────────────────────── Auth ───────────────────────────────

export interface AuthState {
  ready: boolean;
  session: Session | null;
  role: Role | null; // null = signed in but not added to the family yet
  unlockedUntil: number; // tablet: parent mode open until (ms), 0 = locked
  signIn(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
  unlock(pin: string): Promise<'ok' | 'wrong' | 'locked' | 'error'>;
  lock(): Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [unlockedUntil, setUnlockedUntil] = useState(0);

  const loadAccess = useCallback(async (s: Session | null) => {
    if (!supabase || !s) {
      setRole(null);
      setUnlockedUntil(0);
      return;
    }
    const { data } = await supabase.rpc('my_access');
    const row = Array.isArray(data) ? data[0] : null;
    setRole((row?.role as Role) ?? null);
    const until = row?.parent_unlocked_until ? Date.parse(row.parent_unlocked_until) : 0;
    setUnlockedUntil(until > Date.now() ? until : 0);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadAccess(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      void loadAccess(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadAccess]);

  // Parent mode on the iPad closes itself when its time runs out.
  useEffect(() => {
    if (!unlockedUntil) return;
    const t = window.setTimeout(() => setUnlockedUntil(0), Math.max(0, unlockedUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [unlockedUntil]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      session,
      role,
      unlockedUntil,
      async signIn(email, password) {
        if (!supabase) return 'The app is not connected to Supabase yet.';
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return error ? error.message : null;
      },
      async signOut() {
        await supabase?.auth.signOut();
      },
      async unlock(pin) {
        if (!supabase) return 'error';
        const { data, error } = await supabase.rpc('unlock_parent_mode', { pin });
        if (error) return 'error';
        if (data === 'ok') {
          await loadAccess(session);
          return 'ok';
        }
        return data === 'locked' ? 'locked' : 'wrong';
      },
      async lock() {
        await supabase?.rpc('lock_parent_mode');
        setUnlockedUntil(0);
      },
    }),
    [ready, session, role, unlockedUntil, loadAccess],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

/** True for a parent login, or the iPad while the PIN has parent mode open. */
export function useCanManage(): boolean {
  const { role, unlockedUntil } = useAuth();
  return role === 'parent' || (role === 'tablet' && unlockedUntil > Date.now());
}

// ─────────────────────────────── Family data ───────────────────────────────

const EMPTY: FamilyData = {
  settings: DEFAULT_SETTINGS,
  kids: [],
  jobs: [],
  completions: [],
  bonusLogs: [],
  adjustments: [],
  payouts: [],
  techSessions: [],
  techApprovals: [],
  events: [],
  payOverrides: [],
  countdowns: [],
  treatLogs: [],
};

export interface CountdownInput {
  id?: string;
  title: string;
  day: string;
  theme: import('./types').CountdownTheme;
  note: string | null;
  show_days: number;
}

export interface EventInput {
  id?: string;
  title: string;
  icon: string;
  kid_ids: string[];
  day: string;
  end_day: string | null;
  start_time: string | null;
  repeat: 'none' | 'weekly';
  note: string | null;
}

export interface JobInput {
  id?: string;
  kid_ids: string[];
  title: string;
  icon: string;
  kind: 'daily' | 'bonus';
  period: JobPeriod;
  assign_mode: AssignMode;
  rotation_offset: number;
  category?: 'quest' | 'pet';
  stars: number;
  max_per_week: number;
  money_min?: number | null;
  tech_minutes?: number;
  days: number[];
  active: boolean;
}

/** Jobs are listed together by type: morning, evening, bonus. */
const sameGroup = (a: { kind: string; period?: string }, b: { kind: string; period?: string }) =>
  a.kind === b.kind && (a.kind === 'bonus' || (a.period ?? 'morning') === (b.period ?? 'morning'));

export interface FamilyState {
  data: FamilyData;
  loading: boolean;
  error: string | null;
  refresh(): Promise<void>;
  today(): string;
  toggleJob(job: Job, kidId: string, completionId?: string): Promise<string | null>;
  logBonus(job: Job, kidId: string): Promise<string | null>;
  undoBonus(logId: string): Promise<string | null>;
  reviewBonus(logId: string, status: BonusStatus): Promise<string | null>;
  addAdjustment(kidId: string, kind: AdjustmentKind, amount: number, reason: string): Promise<string | null>;
  removeAdjustment(id: string): Promise<string | null>;
  saveJob(job: JobInput): Promise<string | null>;
  deleteJob(id: string): Promise<string | null>;
  moveJob(job: Job, dir: -1 | 1): Promise<string | null>;
  saveKid(kid: Partial<Kid> & { id?: string }): Promise<string | null>;
  saveSettings(patch: Partial<Settings>): Promise<string | null>;
  setPin(pin: string): Promise<string | null>;
  recordPayout(kidId: string, weekStart: string, amount: number): Promise<string | null>;
  undoPayout(id: string): Promise<string | null>;
  startTech(kidId: string, seconds: number): Promise<string | null>;
  stopTech(kidId: string): Promise<string | null>;
  resetTech(kidId: string, sessionIds: string[]): Promise<string | null>;
  requestTech(kidId: string): Promise<string | null>;
  approveTech(kidId: string): Promise<string | null>;
  revokeTech(kidId: string): Promise<string | null>;
  saveEvent(ev: EventInput): Promise<string | null>;
  setPayDay(kidId: string, day: string, counts: boolean | null): Promise<string | null>;
  saveCountdown(c: CountdownInput): Promise<string | null>;
  addTreat(kidId: string): Promise<string | null>;
  removeTreat(id: string): Promise<string | null>;
  deleteCountdown(id: string): Promise<string | null>;
  deleteEvent(id: string): Promise<string | null>;
  makeAvatar(kidId: string, photo: string, style: string): Promise<{ path?: string; url?: string | null; error?: string }>;
}

export const FamilyContext = createContext<FamilyState | null>(null);

function friendly(message: string): string {
  if (message.includes('Weekly limit')) return 'That job is all done for this week!';
  if (message.includes('row-level security')) return 'Only a parent can do that.';
  if (message.includes('duplicate key')) return 'Already done!';
  if (message.includes('needs a parent to approve')) return 'Ask Mum or Dad to say yes first!';
  if (message.includes('weekends only')) return 'Tech time is for weekends only!';
  if (message.includes('not assigned to this child')) return "That job isn't yours today.";
  if (message.includes('Failed to send a request')) return 'Could not reach the server. Check the internet and try again.';
  return message;
}

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { session, role } = useAuth();
  const [data, setData] = useState<FamilyData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const tzRef = useRef(DEFAULT_SETTINGS.timezone);

  const today = useCallback(() => localParts(new Date(), tzRef.current).day, []);

  const refresh = useCallback(async () => {
    if (!supabase || !session || !role) return;
    const since = addDays(today(), -120);
    const [settings, kids, jobs, completions, bonusLogs, adjustments, payouts, techSessions, techApprovals, events, payOverrides, countdowns, treatLogs] = await Promise.all([
      supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('kids').select('*').order('sort'),
      supabase.from('jobs').select('*').order('sort'),
      supabase.from('completions').select('*').gte('day', since),
      supabase.from('bonus_logs').select('*').gte('day', since),
      supabase.from('adjustments').select('*').gte('day', since).order('created_at', { ascending: false }),
      supabase.from('payouts').select('*').gte('week_start', since),
      supabase.from('tech_sessions').select('*').gte('started_at', `${addDays(today(), -14)}T00:00:00Z`),
      supabase.from('tech_approvals').select('*').gte('day', addDays(today(), -7)),
      supabase.from('events').select('*').order('day'),
      supabase.from('pay_overrides').select('*').gte('day', addDays(today(), -70)),
      supabase.from('countdowns').select('*').order('day'),
      supabase.from('treat_logs').select('*').gte('day', addDays(today(), -14)),
    ]);
    const firstError = [settings, kids, jobs, completions, bonusLogs, adjustments, payouts, techSessions, techApprovals, events, payOverrides, countdowns, treatLogs].find((r) => r.error)?.error;
    if (firstError) {
      setError(firstError.message);
      setLoading(false);
      return;
    }
    const s = (settings.data as Settings | null) ?? DEFAULT_SETTINGS;
    tzRef.current = s.timezone;
    setData({
      settings: s,
      kids: (kids.data ?? []) as Kid[],
      jobs: (jobs.data ?? []) as Job[],
      completions: completions.data ?? [],
      bonusLogs: bonusLogs.data ?? [],
      adjustments: (adjustments.data ?? []).map((a) => ({ ...a, amount: Number(a.amount) })),
      payouts: (payouts.data ?? []).map((p) => ({ ...p, amount: Number(p.amount) })),
      techSessions: techSessions.data ?? [],
      techApprovals: techApprovals.data ?? [],
      events: events.data ?? [],
      payOverrides: payOverrides.data ?? [],
      countdowns: countdowns.data ?? [],
      treatLogs: treatLogs.data ?? [],
    } as FamilyData);
    setError(null);
    setLoading(false);
  }, [session, role, today]);

  // Load, then stay in sync: any change on any device triggers a quick reload.
  useEffect(() => {
    if (!supabase || !session || !role) return;
    void refresh();
    let pending: number | undefined;
    const soon = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(() => void refresh(), 250);
    };
    const channel = supabase.channel('family');
    for (const table of ['settings', 'kids', 'jobs', 'completions', 'bonus_logs', 'adjustments', 'payouts', 'tech_sessions', 'tech_approvals', 'events', 'pay_overrides', 'countdowns', 'treat_logs']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, soon);
    }
    channel.subscribe();
    // Catch up when the iPad wakes up or the app comes back to the front, and at midnight.
    const onVisible = () => document.visibilityState === 'visible' && soon();
    document.addEventListener('visibilitychange', onVisible);
    const poll = window.setInterval(soon, 60_000);
    return () => {
      window.clearTimeout(pending);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase?.removeChannel(channel);
    };
  }, [session, role, refresh]);

  const run = useCallback(
    async (op: () => PromiseLike<{ error: { message: string } | null }>): Promise<string | null> => {
      if (!supabase) return 'Not connected';
      const { error: e } = await op();
      await refresh();
      return e ? friendly(e.message) : null;
    },
    [refresh],
  );

  const value = useMemo<FamilyState>(() => {
    const db = supabase!;
    return {
      data,
      loading,
      error,
      refresh,
      today,
      toggleJob: (job, kidId, completionId) =>
        run(() =>
          completionId
            ? db.from('completions').delete().eq('id', completionId)
            : db.from('completions').insert({ job_id: job.id, kid_id: kidId, day: today() }),
        ),
      logBonus: (job, kidId) => run(() => db.from('bonus_logs').insert({ job_id: job.id, kid_id: kidId, day: today() })),
      undoBonus: (id) => run(() => db.from('bonus_logs').delete().eq('id', id)),
      reviewBonus: (id, status) =>
        run(() => db.from('bonus_logs').update({ status, reviewed_at: new Date().toISOString() }).eq('id', id)),
      addAdjustment: (kidId, kind, amount, reason) =>
        run(() => db.from('adjustments').insert({ kid_id: kidId, kind, amount, reason, day: today() })),
      removeAdjustment: (id) => run(() => db.from('adjustments').delete().eq('id', id)),
      saveJob: (job) =>
        run(() => {
          const { id, ...rest } = job;
          if (id) return db.from('jobs').update(rest).eq('id', id);
          const siblings = data.jobs.filter((j) => sameGroup(j, job));
          const sort = siblings.reduce((m, j) => Math.max(m, j.sort), 0) + 1;
          return db.from('jobs').insert({ ...rest, sort });
        }),
      deleteJob: (id) => run(() => db.from('jobs').delete().eq('id', id)),
      moveJob: async (job, dir) => {
        const list = data.jobs
          .filter((j) => sameGroup(j, job))
          .sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
        const i = list.findIndex((j) => j.id === job.id);
        const other = list[i + dir];
        if (!other) return null;
        // Re-number the whole list so equal sort values can't get stuck.
        const order = [...list];
        [order[i], order[i + dir]] = [order[i + dir], order[i]];
        return run(async () => {
          for (let n = 0; n < order.length; n++) {
            const res = await db.from('jobs').update({ sort: n + 1 }).eq('id', order[n].id);
            if (res.error) return res;
          }
          return { error: null };
        });
      },
      saveKid: (kid) =>
        run(() => {
          const { id, ...rest } = kid;
          return id ? db.from('kids').update(rest).eq('id', id) : db.from('kids').insert(rest);
        }),
      saveSettings: (patch) => run(() => db.from('settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1)),
      setPin: (pin) => run(() => db.rpc('set_parent_pin', { new_pin: pin })),
      recordPayout: (kidId, weekStart, amount) =>
        run(() => db.from('payouts').upsert({ kid_id: kidId, week_start: weekStart, amount }, { onConflict: 'kid_id,week_start' })),
      undoPayout: (id) => run(() => db.from('payouts').delete().eq('id', id)),
      startTech: (kidId, seconds) => run(() => db.rpc('start_tech', { p_kid: kidId, p_seconds: Math.floor(seconds) })),
      stopTech: (kidId) => run(() => db.rpc('stop_tech', { p_kid: kidId })),
      resetTech: (kidId, sessionIds) =>
        run(async () => {
          const stop = await db.rpc('stop_tech', { p_kid: kidId });
          if (stop.error) return stop;
          if (sessionIds.length === 0) return { error: null };
          return db.from('tech_sessions').delete().in('id', sessionIds);
        }),
      requestTech: (kidId) => run(() => db.rpc('request_tech', { p_kid: kidId })),
      approveTech: (kidId) =>
        run(() =>
          db.from('tech_approvals').upsert(
            { kid_id: kidId, day: today(), status: 'approved', approved_at: new Date().toISOString() },
            { onConflict: 'kid_id,day' },
          ),
        ),
      revokeTech: (kidId) =>
        run(async () => {
          const stop = await db.rpc('stop_tech', { p_kid: kidId });
          if (stop.error) return stop;
          return db.from('tech_approvals').delete().eq('kid_id', kidId).eq('day', today());
        }),
      saveEvent: (ev) =>
        run(() => {
          const { id, ...rest } = ev;
          return id ? db.from('events').update(rest).eq('id', id) : db.from('events').insert(rest);
        }),
      deleteEvent: (id) => run(() => db.from('events').delete().eq('id', id)),
      addTreat: (kidId) => run(() => db.from('treat_logs').insert({ kid_id: kidId, day: today() })),
      removeTreat: (id) => run(() => db.from('treat_logs').delete().eq('id', id)),
      saveCountdown: (c) =>
        run(() => {
          const { id, ...rest } = c;
          return id ? db.from('countdowns').update(rest).eq('id', id) : db.from('countdowns').insert(rest);
        }),
      deleteCountdown: (id) => run(() => db.from('countdowns').delete().eq('id', id)),
      setPayDay: (kidId, day, counts) =>
        run(() =>
          counts === null
            ? db.from('pay_overrides').delete().eq('kid_id', kidId).eq('day', day)
            : db.from('pay_overrides').upsert({ kid_id: kidId, day, counts }, { onConflict: 'kid_id,day' }),
        ),
      makeAvatar: async (kidId, photo, style) => {
        const { data: res, error: e } = await db.functions.invoke('make-avatar', { body: { kid_id: kidId, image: photo, style } });
        if (e) {
          // The function's own message is in the response body.
          let message = /Failed to send a request/i.test(e.message)
            ? 'The picture took too long or the connection dropped. Please try again.'
            : e.message;
          try {
            const body = await (e as { context?: Response }).context?.json();
            if (body?.error) message = body.error;
          } catch {
            /* keep the generic message */
          }
          return { error: message };
        }
        return res as { path: string; url: string | null };
      },
    };
  }, [data, loading, error, refresh, today, run]);

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily(): FamilyState {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error('useFamily outside FamilyProvider');
  return ctx;
}

/** Re-renders every `ms` so clocks and countdowns stay live. */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}
