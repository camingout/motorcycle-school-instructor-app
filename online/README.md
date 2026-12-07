# Instructor Pro Online

Окремий Next.js 16 застосунок у монорепозиторії Instructor Pro (Node.js >= 20.9). Він не замінює Android-застосунок і не містить його приватної CRM.

## Склад

- `/` — публічна головна сторінка проєкту.
- `/booking` — публічна сторінка онлайн-запису (поки інформаційна заглушка).
- `/sign-in` — вхід через Google.
- `/private-test` — приватна тестова зона.
- `/api/private/ping` — приклад захищеного API endpoint.
- `/api/health/db` — серверна перевірка з'єднання з PostgreSQL.

Google sign-in дозволяє лише адресу, вказану в `ADMIN_EMAIL`, і перевіряє `email_verified`. Серверні приватні API мають самостійно перевіряти сесію й роль; приховування посилання не є контролем доступу.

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
- `npm run db:generate` генерує SQL-міграцію з Drizzle schema.
- `npm run db:migrate` застосовує підготовлені Drizzle-міграції. Перед застосуванням до основної бази спочатку перевіряти їх на окремій Neon branch.
- `GET /api/health/db` виконує read-only `SELECT 1`; endpoint не повертає рядки чи секрети.

Поточна схема всіх 19 таблиць уже створена в Neon окремою міграцією. Drizzle ORM schema синхронізована з фактичними колонками й обмеженнями. Оскільки початкові таблиці створені до підключення Drizzle, перша Drizzle migration має бути baseline без повторного CREATE TABLE. Перед застосуванням baseline потрібно перевірити його на окремій Neon branch. Не запускати `db:generate` і `db:migrate` проти production, доки baseline не перевірено.

## Vercel

Для окремого Vercel Project deployment у межах наявного проєкту налаштувати Root Directory = `online`, Framework = Next.js. Перед першим production deploy потрібно додати env vars із `.env.example`. Не вмикати автоматичний production deploy без окремого рішення.

## Важливо

Онлайн-запис поки не приймає заявки, а обмін даними з Android ще не реалізований. Поки що не підключені реальні учні та персональні дані. Наступний етап — перевірити Drizzle schema diff, підготувати baseline migration history, згенерувати lockfile та виконати typecheck/build у CI.
