# База данных (Cloudflare D1)

## Создание (один раз на каждую среду)
```bash
npx wrangler login
```
```bash
npx wrangler d1 create bandroom-staging
```
```bash
npx wrangler d1 create bandroom-prod
```
Каждая команда печатает `database_id`. Вставьте его в `wrangler.toml` в соответствующий раздел (`env.staging` / `env.production`) вместо нулей.

## Миграции
```bash
npx wrangler d1 migrations apply bandroom-staging --remote --env staging
```
```bash
npx wrangler d1 migrations apply bandroom-prod --remote --env production
```
Локально: `npm run db:migrate:local`.

## Цены
`migrations/0002_seed_products.sql` содержит **условные цены** (в тиынах: 1500000 = 15 000 KZT). Перед запуском измените их новой миграцией, например `0003_prices.sql` с `UPDATE products SET price_minor=... WHERE id='full-60';`. Уже созданные заявки сохраняют свою цену.

## Таблицы (кратко)
users, applications, payments, entitlements (подписки и попытки), activation_tokens, sessions, recovery_requests, security_events, audit_log, outbox, tg_updates, tg_ops, tg_admin_state, support_tickets, exam_versions, exam_attempts, lesson_progress, practice_results, error_notebook, vocabulary, ai_messages, ai_usage, rate_limits, settings, products.

## Хранение данных (предложение, требует юридической проверки)
| Данные | Срок |
|---|---|
| Аккаунт, прогресс, результаты | пока аккаунт существует + 12 мес. после окончания последней подписки, затем удаление по запросу или вручную |
| Платежи, audit_log | столько, сколько требует законодательство РК (уточнить у бухгалтера/юриста) |
| security_events | 12 месяцев |
| tg_updates / tg_ops / rate_limits | 7 дней / 1 день / 2 дня (очищаются cron) |
| ai_messages | пока аккаунт существует; удаление по запросу |
| Голосовые записи | не хранятся (Speaking — текстовая расшифровка) |
