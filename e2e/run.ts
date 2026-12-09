// End-to-end browser test: real Chromium against the real app on a temporary DB.
import { serve } from '@hono/node-server';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { createApp } from '../src/app';
import { createNodeD1, NodeD1 } from '../src/db/node-d1';
import { FakeTelegramApi } from '../src/telegram/api';
import type { Ctx, Env } from '../src/ctx';
import * as apps from '../src/domain/applications';
import { one } from '../src/lib/db';

const out = process.env.SHOTS ?? '/tmp';
const db = createNodeD1(':memory:');
const env: Env = { DB: db, APP_ENV: 'development', PUBLIC_BASE_URL: 'http://localhost:8799', TELEGRAM_ADMIN_IDS: '111', TELEGRAM_WEBHOOK_SECRET: 's' };
const ai = { name: 'fake', async complete() { return { text: JSON.stringify({ criteria: { task: 6, coherence: 6, lexical: 6, grammar: 6, fluency: 6 }, band: 6, strengths: ['ok'], improvements: ['more'] }), tokens: 1 }; } };
const ctx: Ctx = { db, env, now: () => Date.now(), tg: new FakeTelegramApi(), ai };
const server = serve({ fetch: (r) => createApp(() => ctx).fetch(r, env), port: 8799 });
const results: [string, 'PASSED' | 'FAILED', string?][] = [];
const check = (name: string, cond: boolean, info = '') => { results.push([name, cond ? 'PASSED' : 'FAILED', info]); };

const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('http://localhost:8799/');
  await page.screenshot({ path: `${out}/e2e-home-mobile.png`, fullPage: true });
  await page.goto('http://localhost:8799/apply');
  await page.fill('#name', 'E2E Student'); await page.fill('#contact', 'e2e@example.com');
  await page.selectOption('#target_band', '7'); await page.selectOption('#product_id', 'full-60'); await page.check('input[name=consent]');
  await page.click('form button');
  await page.waitForURL(/apply\/done/);
  const appId = new URL(page.url()).searchParams.get('id')!;
  check('apply form creates application', !!(await apps.getApplication(ctx, appId)));

  await apps.requestPayment(ctx, appId, 'tg:111'); await apps.confirmPayment(ctx, appId, 'tg:111');
  const ap = await apps.approve(ctx, appId, 'tg:111');
  // Link preview simulation: plain GET must not consume the token
  await fetch(ap.activationUrl!.split('#')[0]);
  await page.goto(ap.activationUrl!);
  await page.waitForSelector('#act-form:not([hidden])');
  check('token removed from address bar', !page.url().includes('#t='), page.url());
  await page.fill('#act-contact', 'E2E@example.com'); await page.click('#act-form button');
  await page.waitForURL(/dashboard/);
  check('activation → dashboard', (await page.textContent('h1'))!.includes('E2E Student'));
  await page.screenshot({ path: `${out}/e2e-dashboard-mobile.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('no horizontal overflow on mobile dashboard', !overflow);

  await page.goto('http://localhost:8799/exams');
  await page.click('form[action="/exams/academic-01/start"] button');
  await page.waitForURL(/attempt\//);
  const attemptId = page.url().split('/').pop()!;
  await page.waitForSelector('#a-L1');
  await page.fill('#a-L1', '7.15');
  await page.waitForFunction(() => document.querySelector('#save-status')!.textContent === 'Saved', null, { timeout: 5000 });
  check('autosave shows Saved', true);
  // offline during exam
  await page.context().setOffline(true);
  await page.fill('#a-L2', '35');
  await page.waitForTimeout(1500);
  const offTxt = await page.textContent('#save-status');
  check('offline indicator', /Offline|Reconnecting/.test(offTxt!), offTxt!);
  check('draft kept locally', (await page.evaluate((id) => localStorage.getItem('br_draft_' + id), attemptId))!.includes('35'));
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => document.querySelector('#save-status')!.textContent === 'Saved', null, { timeout: 8000 });
  const saved = JSON.parse((await one<{ answers: string }>(ctx.db, 'SELECT answers FROM exam_attempts WHERE id=?', attemptId))!.answers);
  check('offline answer synced after reconnect', saved.L2?.v === '35');
  // reload resumes the same attempt with answers
  await page.reload(); await page.waitForSelector('#a-L1');
  check('reload restores answers', (await page.inputValue('#a-L2')) === '35');
  await page.screenshot({ path: `${out}/e2e-exam-mobile.png` });
  page.on('dialog', (d) => d.accept());
  await page.click('#submit'); await page.click('#submit').catch(() => {});
  await page.waitForURL(/results\//);
  await page.waitForTimeout(300);
  check('results page', (await page.textContent('body'))!.includes('Listening: 2/10'));
  check('local draft cleaned after submit', (await page.evaluate((id) => localStorage.getItem('br_draft_' + id), attemptId)) === null);
  await page.screenshot({ path: `${out}/e2e-results-mobile.png`, fullPage: true });

  await page.goto('http://localhost:8799/academy/grammar/grammar-articles');
  await page.check('form[data-item$="/g1"] input[value="—"]'); await page.click('form[data-item$="/g1"] button.secondary');
  await page.waitForFunction(() => (document.querySelector('form[data-item$="/g1"] [data-msg]')?.textContent ?? '').length > 0, null, { timeout: 5000 }).catch(() => {});
  const fb = await page.textContent('form[data-item$="/g1"] [data-msg]');
  check('lesson practice feedback', /Верно/.test(fb ?? ''), fb ?? '(empty)');
  await page.goto('http://localhost:8799/academy');
  check('academy page renders', (await page.textContent('h1')) === 'BANDROOM Academy');

  check('no JS/CSP errors', errors.length === 0, errors.join(' | '));
  // second browser activates via recovery → first is logged out
  const link = (await import('../src/domain/auth')).issueRecoveryLink;
  const r = await link(ctx, ap.userId, 'tg:111');
  const p2 = await (await browser.newContext()).newPage();
  await p2.goto(r!.url); await p2.waitForSelector('#act-form:not([hidden])');
  await p2.fill('#act-contact', 'e2e@example.com'); await p2.click('#act-form button'); await p2.waitForURL(/dashboard/);
  const res = await page.goto('http://localhost:8799/dashboard');
  check('first browser logged out after second activation', res!.status() === 401);
} catch (e) { check('e2e run', false, String(e)); }
finally { await browser.close(); server.close(); }
for (const [n, s, i] of results) console.log(`${s.padEnd(7)} ${n}${i && s === 'FAILED' ? ' — ' + i : ''}`);
void NodeD1;
process.exit(results.every((r) => r[1] === 'PASSED') ? 0 : 1);
