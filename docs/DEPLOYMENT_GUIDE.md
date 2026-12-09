# Публикация

> Публичный деплой и изменение production — только после вашего подтверждения. Ниже — шаги, которые выполняете вы (или я после вашего «да»).

## Что нужно один раз
1. Аккаунт Cloudflare (бесплатный тариф подходит для MVP).
2. Базы D1: см. DATABASE_SETUP.md.
3. Секреты для каждой среды (`--env staging` и `--env production`):
```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN --env production
```
```bash
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --env production
```
```bash
npx wrangler secret put TELEGRAM_ADMIN_IDS --env production
```
```bash
npx wrangler secret put ANTHROPIC_API_KEY --env production
```
(AI-ключ необязателен: без него AI Tutor и оценка Writing/Speaking честно показывают «не настроено», а Listening/Reading работают.)
4. В `wrangler.toml` укажите `PUBLIC_BASE_URL` для production (ваш домен с https).

## Порядок выпуска
1. Проверки:
```bash
npm run typecheck && npm run lint && npm test && npm run build
```
2. Staging (отдельный тестовый бот и база):
```bash
npx wrangler deploy --env staging
```
3. Пройдите сценарий из TELEGRAM_SETUP.md, шаг 10, на staging.
4. Резервная копия production перед изменениями схемы (BACKUP_AND_RECOVERY.md).
5. Production:
```bash
npx wrangler d1 migrations apply bandroom-prod --remote --env production
```
```bash
npx wrangler deploy --env production
```
6. Webhook: `scripts/set-webhook.mjs` (см. TELEGRAM_SETUP.md, шаг 8).

## Откат
```bash
npx wrangler rollback --env production
```
Миграции только добавляют данные; при ошибке в данных — восстановление из резервной копии в отдельную базу и ручной перенос.

## Перед коммерческим запуском (не техническое)
- Проверка требований законодательства РК о персональных данных, договора-оферты и работы с несовершеннолетними — с квалифицированным юристом и ответственным взрослым.
- Проверка условий использования AI-провайдера для пользователей младше 18 лет.
- Установка реальных цен.
