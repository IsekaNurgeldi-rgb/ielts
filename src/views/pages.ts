import { html, raw } from 'hono/html';
import type { Product } from '../domain/applications';
import { fmtMoney } from '../domain/applications';
import type { PlanItem, Mastery } from '../domain/learning';
import { topicTitle } from '../domain/learning';
import { COURSES, LESSONS, type Lesson } from '../content/academy';

const ts = (ms: number | null) => ms ? html`<time data-ts="${ms}">${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC</time>` : '—';

export const home = (products: Product[], open: boolean) => html`
<section><p class="pill">IELTS Academic · подготовка</p>
<h1>Персональная подготовка к IELTS с честной обратной связью</h1>
<p class="muted">Пробный экзамен в формате IELTS, курсы по четырём навыкам, журнал ошибок и учебный план, который строится только по вашим реальным результатам.</p>
<p><a class="btn" href="/apply">Оставить заявку</a> <a class="btn secondary" href="#how">Как это работает</a></p></section>
<section id="how" class="grid">
<div class="card"><h3>1. Заявка</h3><p>Выберите тариф и оставьте контакт. Администратор свяжется с вами.</p></div>
<div class="card"><h3>2. Оплата</h3><p>Оплата подтверждается вручную. Мы не запрашиваем данные карт и пароли.</p></div>
<div class="card"><h3>3. Персональная ссылка</h3><p>Вы получаете одноразовую ссылку для входа в личный кабинет.</p></div>
</section>
<h2 id="pricing">Тарифы</h2>
${open ? '' : html`<p class="notice">Приём заявок временно приостановлен. Попробуйте позже.</p>`}
<div class="grid">${products.map((p) => html`<div class="card"><h3>${p.name}</h3><p><strong>${fmtMoney(p.price_minor, p.currency)}</strong></p><p class="muted">${p.access_days} дней доступа · ${p.exam_attempts} попыт. экзамена</p><p class="muted">Курсы: ${(JSON.parse(p.courses) as string[]).map((c) => COURSES.find((x) => x.id === c)?.title ?? c).join(', ')}</p></div>`)}</div>
<p class="muted">Важно: баллы на платформе — учебные оценки, а не официальный результат IELTS. Мы не обещаем конкретный балл за определённый срок.</p>`;

export const apply = (products: Product[]) => html`
<h1>Заявка на доступ</h1>
<form class="card" data-api="/api/applications" data-redirect="/apply/done?id=:id">
<label for="name">Имя</label><input id="name" name="name" required minlength="2" maxlength="80" autocomplete="name">
<label for="contact">E-mail или телефон</label><input id="contact" name="contact" required minlength="5" maxlength="120" autocomplete="email">
<p class="muted">Этот контакт понадобится для активации и восстановления доступа.</p>
<label for="target_band">Целевой балл IELTS (необязательно)</label>
<select id="target_band" name="target_band"><option value="">—</option>${[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5].map((b) => html`<option>${b}</option>`)}</select>
<label for="product_id">Тариф</label><select id="product_id" name="product_id" required>${products.map((p) => html`<option value="${p.id}">${p.name} — ${fmtMoney(p.price_minor, p.currency)}</option>`)}</select>
<label for="comment">Комментарий (необязательно)</label><input id="comment" name="comment" maxlength="500">
<label class="opts"><input type="checkbox" name="consent" required> Я согласен(на) с <a href="/privacy">обработкой данных</a>. Если мне меньше 18 лет, заявку оформляет или подтверждает родитель/опекун.</label>
<p><button>Отправить заявку</button></p><div data-msg aria-live="polite"></div></form>`;

export const applyDone = (id: string) => html`<h1>Заявка отправлена</h1><div class="card"><p>Номер заявки: <strong>${id}</strong></p><p>Администратор свяжется с вами по указанному контакту с инструкцией по оплате. После подтверждения вы получите персональную ссылку для входа.</p></div>`;

export const activate = () => html`
<h1>Активация доступа</h1>
<div id="activate" class="card">
<p id="act-state" aria-live="polite">Проверяем ссылку…</p>
<form id="act-form" hidden>
<p>Для защиты аккаунта подтвердите контакт, который вы указали в заявке. Вход будет выполнен только в этом браузере; предыдущая сессия (если была) завершится.</p>
<label for="act-contact">E-mail или телефон из заявки</label><input id="act-contact" required autocomplete="email">
<p><button>Активировать</button></p></form></div>`;

export const recover = () => html`
<h1>Восстановление доступа</h1>
<p class="muted">Подходит, если вы потеряли телефон, сменили ноутбук, очистили cookies, вышли из аккаунта или потеряли ссылку.</p>
<form class="card" data-api="/api/recovery" data-reset>
<label for="client_id">Client ID (указан в кабинете и в сообщении администратора, например BR-ABC123)</label><input id="client_id" name="client_id" required maxlength="20">
<label for="contact">E-mail или телефон из заявки</label><input id="contact" name="contact" required maxlength="120">
<label for="reason">Что случилось?</label><input id="reason" name="reason" maxlength="300">
<p><button>Отправить запрос</button></p><div data-msg aria-live="polite"></div></form>
<p class="muted">После одобрения администратор передаст вам новую одноразовую ссылку. Прогресс, подписка и неиспользованные попытки сохраняются.</p>`;

export const privacy = () => html`<h1>Данные и конфиденциальность</h1><div class="card">
<p>Мы собираем только необходимое: имя, контакт, целевой балл, учебные ответы и прогресс, технические события безопасности входа (время, тип события). Мы не собираем ИИН, документы, биометрию, геолокацию и не используем скрытый fingerprinting.</p>
<p>Голосовые записи не загружаются на сервер; для Speaking используется текстовая расшифровка, которую вы вводите сами.</p>
<p>Ответы для AI-оценки и AI Tutor передаются поставщику AI только для образовательного анализа.</p>
<p>Сроки хранения и порядок удаления описаны в документации проекта; для удаления данных обратитесь в поддержку.</p>
<p class="notice">Перед коммерческим запуском требуется проверка требований законодательства Республики Казахстан (в том числе о персональных данных и несовершеннолетних) квалифицированным специалистом. Этот текст не является юридическим заключением.</p></div>`;

export interface DashData {
  user: { id: string; name: string; target_band: number | null; weekly_minutes: number };
  access: { active: boolean; courses: string[]; attemptsLeft: number; endsAt: number | null };
  results: { id: string; submitted_at: number | null; status: string; result: string | null }[];
  plan: { items: PlanItem[]; skillBands: Record<string, number | null>; note: string };
  mastery: Mastery[]; errors: number; vocab: { word: string; note: string | null }[]; aiCount: number;
}
export const dashboard = (d: DashData) => html`
<h1>Здравствуйте, ${d.user.name}</h1>
<p class="muted">Client ID: <strong>${d.user.id}</strong> — сохраните его для восстановления доступа.</p>
${d.access.active ? html`<div class="card">Подписка активна до ${ts(d.access.endsAt)} · Осталось попыток экзамена: <strong>${d.access.attemptsLeft}</strong></div>`
    : html`<div class="alert">Подписка неактивна. Прогресс сохранён — обратитесь к администратору для продления.</div>`}
<div class="grid">
${(['listening', 'reading', 'writing', 'speaking'] as const).map((s) => html`<div class="card"><h3>${s[0].toUpperCase() + s.slice(1)}</h3><p class="big">${d.plan.skillBands[s] ?? '—'}</p><p class="muted">${d.plan.skillBands[s] === null ? 'Пока нет результата' : 'последний результат (учебная оценка)'}</p></div>`)}
</div>
<div class="card"><h2>Ваш учебный план</h2><p class="muted">${d.plan.note}</p>
<ol>${d.plan.items.map((i) => html`<li><a href="${i.href}">${i.title}</a> <span class="muted">· ~${i.minutes} мин</span><br><small class="muted">Почему: ${i.why}</small></li>`)}</ol>
<form data-api="/api/profile"><div class="grid"><div><label for="tb">Целевой балл</label><select id="tb" name="target_band">${[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5].map((b) => html`<option ${b === d.user.target_band ? 'selected' : ''}>${b}</option>`)}</select></div>
<div><label for="wm">Минут в неделю на учёбу</label><input id="wm" name="weekly_minutes" type="number" min="30" max="3000" step="10" value="${d.user.weekly_minutes}"></div></div>
<p><button class="secondary">Обновить план</button></p><div data-msg aria-live="polite"></div></form></div>
<div class="card"><h2>Освоение тем</h2>${d.mastery.length ? html`<table><tr><th>Тема</th><th>Статус</th><th>Пояснение</th></tr>${d.mastery.map((m) => html`<tr><td>${topicTitle(m.topic)}</td><td><span class="pill">${m.status}</span></td><td class="muted">${m.reason}</td></tr>`)}</table>` : html`<p class="muted">Пока нет данных. Начните с диагностики или урока.</p>`}<p class="muted">Внутренний показатель BANDROOM, не балл IELTS.</p></div>
<div class="grid">
<div class="card"><h3>Купленные курсы</h3><ul>${d.access.courses.map((c) => html`<li><a href="/academy#${c}">${COURSES.find((x) => x.id === c)?.title ?? c}</a></li>`)}</ul></div>
<div class="card"><h3>Журнал ошибок</h3><p>Неисправленных: <strong>${d.errors}</strong></p><a href="/notebook">Открыть</a></div>
<div class="card"><h3>AI Tutor</h3><p>Сообщений в истории: ${d.aiCount}</p><a href="/tutor">Открыть чат</a></div>
</div>
<div class="card"><h2>Результаты экзаменов</h2>${d.results.length ? html`<table><tr><th>Дата</th><th>Статус</th><th>Overall</th><th></th></tr>${d.results.map((r) => html`<tr><td>${ts(r.submitted_at)}</td><td>${r.status}</td><td>${r.result ? JSON.parse(r.result).overall ?? '—' : '—'}</td><td><a href="/results/${r.id}">Открыть</a></td></tr>`)}</table>` : html`<p class="muted">Экзаменов пока не было.</p>`}</div>
<div class="card"><h2>Личный словарь</h2>
<form data-api="/api/vocab" data-reset><div class="grid"><div><label for="w">Слово/коллокация</label><input id="w" name="word" required maxlength="80"></div><div><label for="n">Пример/заметка</label><input id="n" name="note" maxlength="300"></div></div><p><button class="secondary">Добавить</button></p><div data-msg aria-live="polite"></div></form>
<ul>${d.vocab.map((v) => html`<li><strong>${v.word}</strong> ${v.note ? html`— <span class="muted">${v.note}</span>` : ''}</li>`)}</ul></div>
<div class="card"><h3>Поддержка</h3><form data-api="/api/support" data-reset><label for="st">Тема</label><input id="st" name="topic" required maxlength="80"><label for="sm">Сообщение</label><textarea id="sm" name="message" required maxlength="2000" class="short"></textarea><p><button class="secondary">Отправить</button></p><div data-msg aria-live="polite"></div></form></div>`;

export const examsList = (attemptsLeft: number, active: boolean) => html`<h1>Экзамены</h1>
<div class="card"><h2>BANDROOM Academic Mock 01</h2>
<p>Сокращённый пробный экзамен в формате IELTS Academic: Listening, Reading, Writing (Task 1 и 2), Speaking (текстом). 120 минут.</p>
<p class="muted">Повторное открытие страницы продолжает ту же попытку и не расходует новую. Таймер ведёт сервер.</p>
<p>Доступно попыток: <strong>${attemptsLeft}</strong></p>
${active ? html`<form method="post" action="/exams/academic-01/start"><button>Начать или продолжить</button></form>` : html`<p class="alert">Нет активной подписки.</p>`}</div>`;

export const attempt = (id: string) => html`<div class="status" role="status"><span id="timer" aria-live="off">…</span><span id="save-status" class="pill" aria-live="polite">Загрузка…</span></div>
<div id="exam" data-attempt="${id}"><p>Загрузка экзамена…</p></div>
<noscript><p class="alert">Для экзамена нужен JavaScript.</p></noscript>`;

export const results = (a: { id: string; status: string; result: string | null }) => {
  const r = a.result ? JSON.parse(a.result) : null;
  const sec = (k: string) => r?.[k];
  return html`<h1>Результат попытки</h1>
<p class="notice">${r?.disclaimer ?? 'Учебная оценка, не официальный результат IELTS.'}</p>
${a.status === 'ASSESSMENT_PENDING' ? html`<p class="notice">Writing и Speaking оцениваются. ${r?.assessmentError ?? 'Обновите страницу через минуту.'}</p>` : ''}
${r?.overall !== undefined ? html`<div class="card"><h2>Overall (приблизительно): ${r.overall}</h2></div>` : ''}
${['listening', 'reading'].map((k) => sec(k) ? html`<div class="card"><h2>${k[0].toUpperCase() + k.slice(1)}: ${sec(k).raw}/${sec(k).total} → ~${sec(k).band}</h2>
<table>${sec(k).items.map((i: { id: string; ok: boolean; given: string; correct: string; explain: string }) => html`<tr><td>${i.id}</td><td class="${i.ok ? 'ok' : 'bad'}">${i.ok ? '✓' : '✗'} ${i.given || '—'}</td><td>${i.ok ? '' : html`Ответ: ${i.correct}. `}<span class="muted">${i.explain}</span></td></tr>`)}</table></div>` : '')}
${['writing', 'speaking'].map((k) => sec(k)?.tasks ? html`<div class="card"><h2>${k[0].toUpperCase() + k.slice(1)}: ~${sec(k).band ?? '—'}</h2>
${Object.entries(sec(k).tasks as Record<string, { band?: number; criteria?: Record<string, number>; strengths?: string[]; improvements?: string[]; skipped?: boolean }>).map(([t, v]) => v.skipped ? html`<p>${t}: нет ответа</p>` : html`<h3>${t}: ~${v.band}</h3><p class="muted">${Object.entries(v.criteria ?? {}).map(([c, b]) => `${c}: ${b}`).join(' · ')}${k === 'speaking' ? ' · pronunciation: не оценивается по тексту' : ''}</p><p><strong>Сильные стороны:</strong></p><ul>${(v.strengths ?? []).map((s) => html`<li>${s}</li>`)}</ul><p><strong>Что улучшить:</strong></p><ul>${(v.improvements ?? []).map((s) => html`<li>${s}</li>`)}</ul>`)}
<p class="muted">AI-оценка по публичным дескрипторам. Калибровка на работах, проверенных преподавателем, пока не проводилась — оценка может отличаться от экзаменатора.</p></div>` : '')}
<p><a class="btn secondary" href="/notebook">Журнал ошибок</a> <a class="btn secondary" href="/dashboard">В кабинет</a></p>`;
};

export const academy = (owned: string[], disabled: string[], done: Set<string>) => html`<h1>BANDROOM Academy</h1>
<p class="muted">Уровни Foundation / Intermediate / Advanced / Exam Preparation — внутренние уровни сложности, а не баллы IELTS. Урок засчитывается только после контрольной (≥ 70%).</p>
${COURSES.map((c) => html`<section class="card" id="${c.id}"><h2>${c.title} ${owned.includes(c.id) ? '' : html`<span class="pill">не входит в тариф</span>`} ${disabled.includes(c.id) ? html`<span class="pill">временно недоступен</span>` : ''}</h2>
<ul>${LESSONS.filter((l) => l.course === c.id).map((l) => html`<li>${owned.includes(c.id) && !disabled.includes(c.id) ? html`<a href="/academy/${c.id}/${l.id}">${l.title}</a>` : l.title} <span class="pill">${l.level}</span> ${done.has(l.id) ? html`<span class="ok">✓ пройден</span>` : ''}</li>`)}</ul></section>`)}`;

export const lesson = (l: Lesson, status: { best_score: number; completed_at: number | null } | null) => {
  const item = (block: string, i: { id: string; prompt: string; options?: string[]; hint?: string }, withHint: boolean) => html`
<form class="q" data-item="/api/lessons/${l.course}/${l.id}/${block}/${i.id}"><p>${i.prompt}</p>
${i.options ? html`<div class="opts">${i.options.map((o) => html`<label><input type="radio" name="a" value="${o}"> ${o}</label>`)}</div>` : html`<input type="text" name="a" aria-label="Ответ" autocomplete="off">`}
${withHint && i.hint ? html`<button type="button" class="link" data-hint>Подсказка</button><p class="muted" hidden>${i.hint}</p>` : ''}
<p><button class="secondary">Проверить</button></p><div data-msg aria-live="polite"></div></form>`;
  return html`<p><a href="/academy">← Academy</a></p><h1>${l.title}</h1><p><span class="pill">${l.level}</span> <span class="muted">~${l.minutes} мин</span> ${status?.completed_at ? html`<span class="ok">✓ пройден (${Math.round(status.best_score * 100)}%)</span>` : ''}</p>
<div class="card"><h2>Цель урока</h2><p>${l.objective}</p></div>
<div class="card"><h2>Теория</h2><p>${l.theory}</p></div>
<div class="card"><h2>Стратегия</h2><p>${l.strategy}</p></div>
<div class="card"><h2>Разобранный пример</h2><p>${l.example}</p></div>
<div class="card"><h2>Практика с подсказками</h2>${l.guided.map((i) => item('guided', i, true))}</div>
<div class="card"><h2>Самостоятельная практика</h2>${l.independent.map((i) => item('independent', i, false))}</div>
<form class="card" data-check="/api/lessons/${l.course}/${l.id}/check"><h2>Проверка знаний</h2>
${l.check.map((i) => html`<div class="q"><p>${i.prompt}</p>${i.options ? html`<div class="opts">${i.options.map((o) => html`<label><input type="radio" name="${i.id}" value="${o}"> ${o}</label>`)}</div>` : html`<input type="text" name="${i.id}" aria-label="Ответ" autocomplete="off">`}</div>`)}
<p><button>Проверить и завершить урок</button></p><div data-msg aria-live="polite"></div></form>
<div class="card"><h2>Итоговое задание</h2><p>${l.finalTask}</p><p class="muted">${l.next}</p></div>`;
};

export const notebook = (rows: { skill: string; task_type: string; user_answer: string; correct_answer: string | null; explanation: string | null; topic: string; lesson_id: string | null; repeat_count: number; fixed: number }[]) => {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) groups.set(r.topic, [...(groups.get(r.topic) ?? []), r]);
  return html`<h1>Журнал ошибок</h1>${rows.length ? '' : html`<p class="muted">Ошибок пока нет.</p>`}
${[...groups.entries()].map(([t, rs]) => {
    const lid = rs[0].lesson_id; const l = LESSONS.find((x) => x.id === lid);
    return html`<div class="card"><h2>${topicTitle(t)}</h2>${l ? html`<p>Рекомендованный урок: <a href="/academy/${l.course}/${l.id}">${l.title}</a></p>` : ''}
<table><tr><th>Навык</th><th>Ваш ответ</th><th>Правильный</th><th>Пояснение</th><th>Повторов</th><th>Статус</th></tr>${rs.map((r) => html`<tr><td>${r.skill}/${r.task_type}</td><td>${r.user_answer}</td><td>${r.correct_answer ?? '—'}</td><td class="muted">${r.explanation ?? ''}</td><td>${r.repeat_count}</td><td>${r.fixed ? html`<span class="ok">исправлено</span>` : 'открыто'}</td></tr>`)}</table></div>`;
  })}`;
};

export const tutor = (msgs: { role: string; content: string }[], enabled: boolean) => html`<h1>AI Tutor</h1>
<p class="muted">AI помогает с английским и IELTS. Ответы AI могут содержать ошибки; оценки — приблизительные и не являются официальными.</p>
${enabled ? '' : html`<p class="notice">AI Tutor временно отключён.</p>`}
<div class="card chat" id="chat" aria-live="polite">${msgs.map((m) => html`<div class="msg ${m.role}">${m.content}</div>`)}</div>
<form id="tutor-form" class="card"><label for="tm">Ваш вопрос</label><textarea id="tm" maxlength="4000" class="short"></textarea><p><button ${enabled ? '' : 'disabled'}>Отправить</button></p></form>`;

export const message = (title: string, text: string, link?: [string, string]) => html`<h1>${title}</h1><div class="card"><p>${text}</p>${link ? html`<p><a class="btn" href="${link[0]}">${link[1]}</a></p>` : ''}</div>`;
export { raw };
