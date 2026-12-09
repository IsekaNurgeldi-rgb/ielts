import { one, run, type Db } from '../lib/db';

export const DEFAULTS = {
  applications_open: true,
  sales_open: true,
  exams_open: true,
  ai_enabled: true,
  disabled_courses: [] as string[],
  activation_ttl_hours: 72,
  session_days: 90,              // sliding: extended on each daily rotation
  ai_daily_limit: 30,
  ai_monthly_limit: 400,
  mastery_min_items: 8,
  mastery_threshold: 0.8,
  review_after_days: 14,
  extra_admin_ids: [] as string[],
};
export type Settings = typeof DEFAULTS;
export type SettingKey = keyof Settings;

export async function getSetting<K extends SettingKey>(db: Db, key: K): Promise<Settings[K]> {
  const r = await one<{ value: string }>(db, 'SELECT value FROM settings WHERE key=?', key);
  if (!r) return DEFAULTS[key];
  try { return JSON.parse(r.value); } catch { return DEFAULTS[key]; }
}
export async function setSetting<K extends SettingKey>(db: Db, key: K, value: Settings[K], now: number) {
  await run(db, 'INSERT INTO settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at',
    key, JSON.stringify(value), now);
}
export async function getAll(db: Db): Promise<Settings> {
  const out = { ...DEFAULTS } as Record<string, unknown>;
  for (const k of Object.keys(DEFAULTS)) out[k] = await getSetting(db, k as SettingKey);
  return out as Settings;
}
