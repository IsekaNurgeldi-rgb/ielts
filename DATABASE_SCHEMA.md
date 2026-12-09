# Как устроена база BANDROOM

- `clients`, `payments`, `access_keys`, `browser_sessions`, `entitlements` хранят коммерческий доступ, платежи и сессии.
- `exams`, `exam_sources`, `scoring_profiles`, `exam_sections`, `passages`, `questions`, `question_options`, `private_answer_keys` описывают экзамен и материалы.
- `profiles`, `exam_attempts`, `exam_answers`, `exam_results`, `writing_submissions`, `speaking_submissions` сохраняют выполнение заданий.
- `ai_conversations`, `ai_assessments`, `ai_usage_events`, `request_limits`, `admin_audit_logs` хранят оценивание, историю, лимиты и аудит.
- `platform_settings` хранит настройки сайта.

Материалы и записи хранятся в приватных бакетах `bandroom-materials` и `bandroom-recordings`. Полный список полей, ограничений и прав содержится в SQL-миграциях.

Миграция 0003 добавляет диагностическую функцию `br_foundation_health`, доступную только серверной роли. Она проверяет ключевые таблицы, наличие RPC активации и флаги приватности двух бакетов.
