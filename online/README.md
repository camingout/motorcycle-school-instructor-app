# Instructor Pro Online

Окремий Next.js 16 застосунок у монорепозиторії Instructor Pro (Node.js >= 20.9). Він не замінює Android-застосунок і не містить його приватної CRM.

## Склад

- `/` — публічна головна сторінка проєкту.
- `/booking` — публічна сторінка онлайн-запису (поки інформаційна заглушка).
- `/sign-in` — вхід через Google.
- `/private-test` — приватна робоча зона.
- `/private-test/switch-organization` — зміна активної організації для користувача з кількома активними членствами.
- `/private-test/organizations` — керування мотошколами/філіями в межах активної організації; це не сторінка перемикання організації.
- `/api/private/ping` — приклад захищеного API endpoint.
- `/api/mobile/auth/google` — обмін верифікованого Google access token з Android на Bearer-сесію.
- `/api/mobile/session` — перевірка активної мобільної Bearer-сесії та організації.
- `/api/health/db` — серверна перевірка з'єднання з PostgreSQL.

Google sign-in приймає будь-який Google-акаунт із підтвердженим email (`email_verified: true`) та автоматично створює користувача й персональний робочий простір інструктора (`private_instructor`). Поки OAuth consent screen у Google Cloud перебуває в статусі **Testing**, доступ обмежений списком Test users у Google Cloud Console. Серверні приватні API мають самостійно перевіряти сесію й роль; приховування посилання не є контролем доступу.

## Організації та перемикання робочого простору

- Якщо користувач має кілька активних членств, приватна навігація постійно показує посилання «Змінити організацію» (`/private-test/switch-organization`).
- Сторінка вибору надсилає вибраний `organizationId` на `POST /api/organizations`; сервер перевіряє активне членство та записує HttpOnly cookie `instructor_pro_active_org`.
- Після успішного збереження браузер виконує повну навігацію на `/private-test`, щоб серверна сторінка завантажила контекст із нової cookie.
- Cookie є лише селектором активного tenant: кожен приватний API повторно перевіряє членство та доступ. Клієнтський вибір не надає доступу до довільної організації.
- `/private-test/organizations` залишається сторінкою керування мотошколами/філіями активної організації; не використовувати її як сторінку перемикання tenant.

## Локальний запуск

```bash
cd online
npm install
cp .env.example .env.local
npm run dev
```

Потрібні OAuth credentials Google Cloud Console, значення `NEXTAUTH_SECRET` та pooled connection string Neon у `DATABASE_URL`. Redirect URI для локального запуску: `http://localhost:3000/api/auth/callback/google`.

## PostgreSQL / Drizzle

- Доступ до бази реалізований тільки на сервері через `src/lib/db`.
- Використовується pooled Neon connection string із `DATABASE_URL`; секрет не повинен потрапляти у браузер або Git.
- Drizzle schema описує всі 19 таблиць PostgreSQL, включно з обмеженнями, зовнішніми ключами та індексами.
- `online/drizzle/0000_baseline.sql` — baseline без DDL: він перевіряє наявність усіх 19 попередньо створених таблиць і завершується помилкою, якщо хоча б однієї немає. Він не створює, не змінює та не видаляє прикладні таблиці.
- `npm run db:migrate` застосовує міграції та фіксує baseline у `drizzle.__drizzle_migrations`. Для наявної бази цей перший запис лише позначає вже існуючу схему.
- `npm run db:generate` поки не запускати: для коректної генерації наступних міграцій ще потрібно додати початковий Drizzle snapshot, отриманий introspection з реальної схеми, і перевірити diff.
- `GET /api/health/db` виконує read-only `SELECT 1`; endpoint не повертає рядки чи секрети.

Поточна схема всіх 19 таблиць уже створена в Neon окремою міграцією. Baseline перевірено на гілці Neon `drizzle-schema-validation`: усі 19 таблиць збережено, а в `drizzle.__drizzle_migrations` є один запис із SHA-256 baseline-файлу. Перевірка виконувалась на тестовій гілці через SQL з тією самою структурою таблиці історії, яку використовує Drizzle; повний запуск `drizzle-kit migrate` ще не виконувався. Не запускати міграції проти production, доки не буде виконано повний runtime-тест і не підготовлено початковий snapshot.

## Vercel

Для окремого Vercel Project deployment у межах наявного проєкту налаштувати Root Directory = `online`, Framework = Next.js. Перед першим production deploy потрібно додати env vars із `.env.example`. Не вмикати автоматичний production deploy без окремого рішення.

## Важливо

Онлайн-запис поки не приймає заявки, а обмін даними з Android ще не реалізований. Поки що не підключені реальні учні та персональні дані. Наступний етап — перевірити Drizzle schema diff, підготувати baseline migration history, згенерувати lockfile та виконати typecheck/build у CI.


## Графік мотошколи та календарні винятки

- Щотижневий графік мотошколи зберігається окремо від персональних графіків інструкторів.
- Owner/admin можуть задавати винятки на конкретні дати: повне закриття або спеціальні робочі години з перервами.
- Виняток має пріоритет над щотижневим графіком лише для своєї дати. Видалення винятку повертає дію щотижневого графіка.
- Створення та перенесення занять враховують винятки й додають попередження; графік не блокує запис. Реальні перетини занять і активні блокування пропозицій перенесення залишаються блокуючими.
- Додано міграцію `0011_organization_schedule_overrides.sql` та Drizzle snapshot `0011_snapshot.json`.
- Міграції `0009` і `0011` перевірено SQL-застосуванням на ізольованій дочірній гілці Preview Neon (`schedule-exceptions-validation`), створеній від актуальної тестової схеми; smoke test створення/читання/видалення графіка й винятку пройшов. Це не є повним запуском `drizzle-kit migrate`.
- `0010` і `0012` виправлено як no-op: попередні SQL повторно створювали таблиці та видаляли неіснуюче обмеження.
- CI для коміту `4bd75ce` пройшов: Drizzle generation/journal, TypeScript, Next.js build, read-only Neon connectivity та PostgreSQL integration tests.
- Окремий порожній Neon test project `instructor-schedule-exceptions-test` створено, але не підключено до застосунку й не змінювано. Production DB і Production deployment не змінювалися.
