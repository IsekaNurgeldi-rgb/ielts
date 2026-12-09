# BANDROOM — правила проекта

Платформа подготовки к IELTS: один сайт, один backend (Cloudflare Worker + Hono), одна база (D1), один Telegram-бот администратора.

## Команды
- `npm test` — unit + integration (vitest, D1-совместимый адаптер на node:sqlite)
- `npm run typecheck` · `npm run lint` · `npm run build` (wrangler dry-run)
- `npx tsx e2e/run.ts` — браузерный e2e (Chromium, мобильный вьюпорт)
- `npm run local` — локальный сервер на Node (`.local.sqlite`)
- `npm run dev` — wrangler dev (настоящий D1 локально; перед этим `npm run db:migrate:local`)

## Неизменные правила
- Все изменения состояния — через CAS (`UPDATE … WHERE status=? AND version=?`) и атомарный `db.batch()`; в D1 нет интерактивных транзакций.
- Уведомления в Telegram — только через outbox (`enqueueStmt` в том же batch).
- Токены (активация, сессии) хранятся только как SHA-256. Токен активации — во фрагменте URL (`#t=`), активация — только POST.
- Ключи ответов экзамена никогда не уходят на клиент во время попытки (`publicContent`).
- Не выдавать оценки платформы за официальный IELTS; не выдумывать результаты и калибровку.
- Не логировать секреты и токены (`src/lib/log.ts` редактирует чувствительные поля).
- `src/views/client.gen.ts` генерируется из `public/app.js` (`node scripts/embed.mjs`).
- Никаких inline-стилей/скриптов: CSP `script-src 'self'; style-src 'self'`.

## Документация
docs/ARCHITECTURE.md (ADR-001) · docs/PROJECT_PROGRESS.md · docs/AUDIT_REPORT.md · docs/QUALITY_REPORT.md · docs/SECURITY_REPORT.md · docs/TEST_REPORT.md · docs/DATABASE_SETUP.md · docs/TELEGRAM_SETUP.md · docs/ADMIN_GUIDE.md · docs/DEPLOYMENT_GUIDE.md · docs/BACKUP_AND_RECOVERY.md
