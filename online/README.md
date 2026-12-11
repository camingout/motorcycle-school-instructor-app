# Instructor Pro Online

Окремий Next.js 16 застосунок у монорепозиторії Instructor Pro (Node.js >= 20.9). Він не замінює Android-застосунок і не містить його приватної CRM.

## Склад

- `/` — публічна головна сторінка проєкту.
- `/booking` — публічна сторінка онлайн-запису (поки інформаційна заглушка).
- `/sign-in` — вхід через Google.
- `/private-test` — приватна тестова зона.
- `/api/private/ping` — приклад захищеного API endpoint.
- `/api/mobile/auth/google` — обмін верифікованого Google access token з Android на Bearer-сесію.
- `/api/mobile/session` — перевірка активної мобільної Bearer-сесії та організації.

### Android: вибір організації

- Google mobile sign-in повертає всі активні членства користувача, для яких існує активний профіль інструктора; наявність кількох організацій більше не блокує вхід.
- Android зберігає вибрану `activeOrganizationId` у захищеному локальному сховищі. Якщо організація одна, вона вибирається автоматично; якщо кілька — користувач обирає її явно.
- Кожен mobile API запит передає `X-Organization-Id`. Це лише селектор, а не доказ доступу: сервер повторно перевіряє Bearer token, активне членство користувача та активний профіль інструктора для цієї організації.
- Запити довідника учнів, філій та календаря обмежені вибраною організацією. Інша організація не підмішується в результат.
- Зміна організації перемикає окремі кеші календаря/Google sync queue та окремий кеш учнів. Схема PostgreSQL не змінюється.
- `/api/health/db` — серверна перевірка з'єднання з PostgreSQL.

Google sign-in приймає будь-який Google-акаунт із підтвердженим email (`email_verified: true`) та автоматично створює користувача й персональний робочий простір інструктора (`private_instructor`). Поки OAuth consent screen у Google Cloud перебуває в статусі **Testing**, доступ обмежений списком Test users у Google Cloud Console. Серверні приватні API мають самостійно перевіряти сесію й роль; приховування посилання не є контролем доступу.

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

Vercel Project використовує Root Directory = `online`, Framework = Next.js. Станом на 11.12.2026 Production branch — `feat/instructor-pro-online-foundation`; merge у цю гілку запускає Production deployment. Інші feature-гілки створюють Preview deployments. Production deploy не означає дозволу на міграції чи записи до Production БД: для цього потрібне окреме погодження.

## Важливо

Онлайн-запис поки не приймає заявки, а обмін даними з Android ще не реалізований. Поки що не підключені реальні учні та персональні дані. Наступний етап — перевірити Drizzle schema diff, підготувати baseline migration history, згенерувати lockfile та виконати typecheck/build у CI.
