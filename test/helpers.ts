import { createNodeD1, NodeD1 } from '../src/db/node-d1';
import { FakeTelegramApi } from '../src/telegram/api';
import type { AiProvider } from '../src/domain/ai';
import type { Ctx, Env } from '../src/ctx';
import { createApp } from '../src/app';
import { logSink } from '../src/lib/log';
import * as apps from '../src/domain/applications';

logSink.capture = true;
export const ADMIN = '111';
export class FakeAi implements AiProvider {
  name = 'fake'; replies: (string | Error)[] = []; calls = 0;
  async complete() { this.calls++; const r = this.replies.shift() ?? 'Hello from tutor'; if (r instanceof Error) throw r; return { text: r, tokens: 10 }; }
}
export const GOOD_WRITING = JSON.stringify({ criteria: { task: 6, coherence: 6.5, lexical: 6, grammar: 6 }, band: 6, strengths: ['Ясная позиция'], improvements: ['Больше примеров'] });
export const GOOD_SPEAKING = JSON.stringify({ criteria: { fluency: 6, lexical: 6, grammar: 6 }, band: 6, strengths: ['ok'], improvements: ['больше деталей'] });

export function setup(envOver: Partial<Env> = {}) {
  const db = createNodeD1(':memory:');
  let t = Date.UTC(2026, 0, 10, 12);
  const tg = new FakeTelegramApi(); const ai = new FakeAi();
  const env: Env = { DB: db, APP_ENV: 'test', PUBLIC_BASE_URL: 'https://br.test', TELEGRAM_WEBHOOK_SECRET: 'whsecret-123', TELEGRAM_ADMIN_IDS: ADMIN, ...envOver };
  const ctx: Ctx = { db, env, now: () => t, tg, ai };
  const app = createApp(() => ctx);
  const raw = db as unknown as NodeD1;
  return {
    ctx, tg, ai, app, raw,
    advance(ms: number) { t += ms; },
    async req(method: string, path: string, body?: unknown, cookie?: string, headers: Record<string, string> = {}) {
      const r = await app.request(`https://br.test${path}`, { method, headers: { 'content-type': 'application/json', 'x-br': '1', ...(cookie ? { cookie: `br_s=${cookie}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }, env);
      const setC = r.headers.get('set-cookie') ?? '';
      const m = /br_s=([^;]*)/.exec(setC);
      const text = await r.text();
      let json: any = null; try { json = JSON.parse(text); } catch { /* html */ }
      return { status: r.status, json, text, cookie: m ? m[1] : undefined, headers: r.headers };
    },
  };
}
export type T = ReturnType<typeof setup>;

/** Create an application, confirm payment, approve → returns activation token and user id. */
export async function paidUser(t: T, contact = 'student@example.com', product = 'full-60') {
  const { id } = await apps.createApplication(t.ctx, { name: 'Test Student', contact, product_id: product, consent: true });
  await apps.requestPayment(t.ctx, id, 'tg:111');
  await apps.confirmPayment(t.ctx, id, 'tg:111');
  const r = await apps.approve(t.ctx, id, 'tg:111');
  const token = r.activationUrl!.split('#t=')[1];
  return { appId: id, userId: r.userId, token, contact };
}
export async function loggedIn(t: T, contact?: string, product?: string) {
  const u = await paidUser(t, contact, product);
  const r = await t.req('POST', '/api/activate', { token: u.token, contact: u.contact });
  if (r.status !== 200) throw new Error('activation failed ' + r.text);
  return { ...u, cookie: r.cookie! };
}
