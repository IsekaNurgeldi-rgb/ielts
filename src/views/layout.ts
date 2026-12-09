import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';

type H = HtmlEscapedString | Promise<HtmlEscapedString>;
export function page(title: string, body: H, opts: { user?: { name: string } | null; noindex?: boolean } = {}) {
  return html`<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">${opts.noindex ? raw('<meta name="robots" content="noindex,nofollow">') : ''}
<title>${title} · BANDROOM</title>
<link rel="stylesheet" href="/static/style.css">
<script src="/static/app.js" defer></script>
</head><body>
<a class="skip" href="#main">К содержимому</a>
<header class="top"><a class="brand" href="/">BAND<span>ROOM</span></a>
<nav aria-label="Основное меню">${opts.user
    ? html`<a href="/dashboard">Кабинет</a><a href="/exams">Экзамены</a><a href="/academy">Academy</a><a href="/notebook">Ошибки</a><a href="/tutor">AI Tutor</a><form method="post" action="/logout" data-confirm="Выйти из аккаунта? Для повторного входа понадобится восстановление доступа."><button class="link">Выйти</button></form>`
    : html`<a href="/#pricing">Тарифы</a><a href="/apply">Заявка</a><a href="/recover">Восстановить доступ</a>`}</nav></header>
<main id="main">${body}</main>
<footer><p>BANDROOM — платформа подготовки к IELTS. Результаты на платформе являются учебными оценками и не являются официальными результатами IELTS. IELTS — зарегистрированная торговая марка её правообладателей; BANDROOM с ними не связан.</p><p><a href="/privacy">Данные и конфиденциальность</a></p></footer>
</body></html>`;
}
export const STYLE = `
:root{--bg:#0d1321;--panel:#151d30;--ink:#e8ecf4;--muted:#9aa6bf;--accent:#f2b84b;--ok:#4cc38a;--bad:#ef6b6b;--line:#26314a;--r:12px}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink)}
a{color:var(--accent)}:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.skip{position:absolute;left:-999px}.skip:focus{left:8px;top:8px;background:#fff;color:#000;padding:6px;z-index:9}
.top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:14px 20px;border-bottom:1px solid var(--line)}
.brand{font-weight:800;letter-spacing:.08em;text-decoration:none;color:var(--ink);font-size:20px}.brand span{color:var(--accent)}
nav{display:flex;flex-wrap:wrap;gap:14px;align-items:center}nav a{text-decoration:none;color:var(--ink)}nav form{margin:0}
main{max-width:980px;margin:0 auto;padding:24px 18px 60px}
footer{max-width:980px;margin:0 auto;padding:20px 18px;color:var(--muted);font-size:13px;border-top:1px solid var(--line)}
h1{font-size:clamp(26px,5vw,40px);line-height:1.15;margin:.2em 0 .4em}h2{margin-top:1.6em}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:18px;margin:14px 0}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.muted{color:var(--muted)}.ok{color:var(--ok)}.bad{color:var(--bad)}
label{display:block;margin:12px 0 4px;font-weight:600}
input,select,textarea{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:#0b1020;color:var(--ink);font:inherit}
textarea{min-height:180px}
button,.btn{display:inline-block;background:var(--accent);color:#1a1300;border:0;border-radius:10px;padding:11px 18px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;min-height:44px}
button.secondary,.btn.secondary{background:transparent;color:var(--ink);border:1px solid var(--line)}
button.link{background:none;color:var(--ink);padding:0;min-height:0;font-weight:400}
button[disabled]{opacity:.5;cursor:not-allowed}
.pill{display:inline-block;padding:2px 10px;border-radius:99px;border:1px solid var(--line);font-size:13px}
.status{position:sticky;top:0;z-index:5;background:var(--panel);border-bottom:1px solid var(--line);padding:8px 12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
.q{padding:12px 0;border-bottom:1px solid var(--line)}.q:last-child{border:0}
.opts label{font-weight:400;display:flex;gap:8px;align-items:center}.opts input{width:auto}
.passage{white-space:pre-wrap;max-height:60vh;overflow:auto}
.bar{height:8px;background:var(--line);border-radius:9px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--accent)}
.notice{border-left:4px solid var(--accent);padding:10px 14px;background:#1b2440;border-radius:8px}
.alert{border-left:4px solid var(--bad);padding:10px 14px;background:#2a1820;border-radius:8px}
table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid var(--line);text-align:left}
.card>h2:first-child,.card>h3:first-child{margin-top:0}.big{font-size:28px;margin:0}textarea.short{min-height:90px}.pre{white-space:pre-wrap}
.chat{max-height:55vh;overflow:auto}.msg{padding:10px 12px;border-radius:10px;margin:8px 0;white-space:pre-wrap}.msg.user{background:#1b2440}.msg.assistant{background:#12202a}
@media (max-width:600px){main{padding:16px 12px 50px}.top{padding:10px 12px}nav{gap:10px;font-size:15px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;
