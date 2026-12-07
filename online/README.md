# Instructor Pro Online

Окремий Next.js 16 застосунок у монорепозиторії Instructor Pro (Node.js >= 20.9). Він не замінює Android-застосунок і не містить його приватної CRM.

## Склад

- `/` — публічна головна сторінка проєкту.
- `/booking` — публічна сторінка онлайн-запису (поки інформаційна заглушка).
- `/sign-in` — вхід через Google.
- `/private-test` — приватна тестова зона.
- `/api/private/ping` — приклад захищеного API endpoint.

Google sign-in дозволяє лише адресу, вказану в `ADMIN_EMAIL`, і перевіряє `email_verified`. Серверні приватні API мають самостійно перевіряти сесію й роль; приховування посилання не є контролем доступу.

## Локальний запуск

```bash
cd online
npm install
cp .env.example .env.local
npm run dev
```

Потрібні OAuth credentials Google Cloud Console та значення `NEXTAUTH_SECRET`. Redirect URI для локального запуску: `http://localhost:3000/api/auth/callback/google`.

## Vercel

Для окремого Vercel Project deployment у межах наявного проєкту налаштувати Root Directory = `online`, Framework = Next.js. Перед першим production deploy потрібно додати env vars із `.env.example`. Не вмикати автоматичний production deploy без окремого рішення.

## Важливо

Зараз тут немає бази даних, реальних учнів, календаря чи передачі даних з Android. Публічна сторінка запису не приймає заявки. Спершу погоджуємо й підключаємо сховище та протокол обміну; потім тестуємо тільки синтетичні дані.
