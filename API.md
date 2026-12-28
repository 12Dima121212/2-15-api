
# TaskFlow — практична робота № 12 (2-15)

## Технології

Vue 3, Framework7, Pinia, Vite, PWA,
Cloudflare Workers, D1, SQLite, Node.js Crypto.

## Маршрути авторизації

| Метод | Маршрут | Призначення |
|---|---|---|
| GET | /api/health | Перевірка API |
| POST | /api/auth/register | Реєстрація |
| POST | /api/auth/login | Вхід |
| GET | /api/auth/me | Поточний користувач |
| POST | /api/auth/logout | Завершення сесії |

## Захищені маршрути

| Метод | Маршрут | Призначення |
|---|---|---|
| GET | /api/tasks | Власні завдання |
| GET | /api/tasks/:id | Отримання завдання |
| POST | /api/tasks | Створення завдання |
| PUT | /api/tasks/:id | Редагування завдання |
| DELETE | /api/tasks/:id | Видалення завдання |
| GET | /api/projects | Власні проєкти |
| GET | /api/projects/:id | Отримання проєкту |
| POST | /api/projects | Створення проєкту |
| PUT | /api/projects/:id | Редагування проєкту |
| DELETE | /api/projects/:id | Видалення проєкту |

## Безпека

- Хешування паролів алгоритмом scrypt.
- Випадкова сіль для кожного користувача.
- Мінімальна довжина пароля — 12 символів.
- Випадкові 256-бітні токени сесій.
- Збереження SHA-256 хешів токенів у D1.
- Термін дії сесії — 8 годин.
- Авторизація через Bearer token.
- Перевірка owner_id на сервері.
- Параметризовані SQL-запити.
- Cache-Control: no-store.
- NetworkOnly для API у Service Worker.

## Додаткові завдання

1. Повідомлення про завершення сесії
   та повернення до форми входу.
2. Обмеження до п'яти спроб входу
   протягом 15 хвилин. HTTP 429.
3. Захист від підміни owner_id.
4. Проєктування ізоляції IndexedDB.

## Синхронізація дошки

PATCH /api/tasks/:id/status потребує сесії власника та JSON
`{"status":"in_progress","version":0}`. Допустимі todo, in_progress, done.
200 означає прийнятий перехід або вже досягнуту ціль. GET /api/tasks
повертає актуальні версії. Код 400 означає хибні дані, 401 — відсутність
чинної сесії, 404 — видалену або чужу картку, 409 — конфлікт версії.
Тригер 0004 змінює status_version лише при зміні статусу.

Клієнт має бути зібраний у ../taskflow/dist. З каталогу taskflow-api
виконайте npm ci, npx wrangler d1 migrations apply DB --local, npm run local.
У другому терміналі запустіть npm test та npx vitest run.
Для розгортання звірте прив’язку DB і віддалені міграції. Перевірте
npx wrangler deploy --dry-run перед npx wrangler deploy.
