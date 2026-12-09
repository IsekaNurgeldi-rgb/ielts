# Подключение Supabase

В Dashboard своего проекта откройте **Connect** для Project URL и **Settings → API Keys** для Publishable Key и Secret Key. Скопируйте `.env.example` в `.env.local` и внесите URL, публичный ключ и секретный ключ в соответствующие поля. В хостинге задайте их в настройках окружения. Secret Key остаётся на сервере. Установите `BANDROOM_LOCAL_PREVIEW=0` и задайте действительный адрес сайта в `APP_URL`.

Выберите один способ установки для пустой базы.

1. Через CLI выполните `supabase login`, `supabase link --project-ref ВАШ_ID`, `supabase db push --dry-run` и затем `supabase db push`. Перед подтверждением проверьте имя проекта и список миграций.
2. В SQL Editor выполните `supabase/install.sql` один раз. Файл объединяет миграции 0001–0003 в порядке их номеров.

Если BANDROOM уже установлен вручную, сначала сопоставьте схему с миграциями и историю применения. Пропускать или повторно применять миграции вслепую опасно для рабочей базы.

Загрузите авторские варианты и аудио через `npm run seed:exams`. Маршрут `/api/health` отвечает HTTP 200 и показывает `reachable` после успешного запроса к базе. Эта проверка подтверждает доступ к таблице экзаменов. Вход и выдачу платного доступа проверьте отдельно по ADMIN_GUIDE.md.

[Ключи Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Проверка фундамента 3.0

Для базы с уже применёнными 0001 и 0002 примените только `supabase/migrations/0003_foundation_health.sql`. Совмещённый `supabase/install.sql` предназначен для пустой базы. Через CLI сначала проверьте историю командой `supabase migration list`.

После применения миграций запустите приложение. Выполните `curl --fail-with-body http://localhost:3000/api/health`. Готовый фундамент отвечает HTTP 200 и `"ready":true`. Для развёрнутого приложения подставьте HTTPS-адрес. Войдите своим администратором через `/account`. В `/admin` откройте Settings → System Health. Там видно состояние таблиц, функции выдачи доступа, версии схемы и приватных бакетов.

Этот запрос ничего не записывает. После него необходимо проверить вход администратора и реальное сохранение пробной попытки в своём проекте. Только после этой приёмки переходите к этапу 2.

[Документация Supabase CLI](https://supabase.com/docs/guides/cli) · [Supabase Auth](https://supabase.com/docs/guides/auth) · [Supabase Storage](https://supabase.com/docs/guides/storage)
