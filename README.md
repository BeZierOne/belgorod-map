# Привѣтъ изъ Бѣлгорода — интерактивная карта (MVP)

Веб-карта центра Белгорода: контуры зданий (OSM), архивные фото с тегами, вход для команды и публичные заявки на правки.

## Стек

- **Next.js** (App Router) + TypeScript + Tailwind
- **MapLibre GL JS** — карта и кастомный JSON-стиль (worker лежит в `public/maplibre-gl-worker.mjs`, иначе Turbopack ломает GeoJSON-слои)
- **PostgreSQL + Prisma** — здания, фото, теги, стили, заявки
- **Auth.js (NextAuth)** — вход команды по whitelist email (`TEAM_EMAILS`)
- Фото: локально в `public/uploads` (хуки env под S3/R2 на деплой)

### Геометрия

**PostGIS не используется в MVP** (локальный Postgres без расширения PostGIS). Контуры зданий хранятся как **GeoJSON в полях `Json` Prisma** (`Building.geometry`). Этого достаточно для отрисовки полигонов в MapLibre. PostGIS можно добавить позже для пространственных запросов.

## Быстрый старт

```bash
# 1. Зависимости
npm install

# 2. Скопируйте env
cp .env.example .env
# отредактируйте DATABASE_URL, NEXTAUTH_SECRET, TEAM_EMAILS, TEAM_PASSWORD

# 3. База (нужен запущенный PostgreSQL)
npx prisma migrate dev --name init
npm run db:seed

# 4. Импорт контуров зданий OSM (центр Белгорода)
# По умолчанию — OSM API 0.6 map (XML). Overpass: npm run db:import-osm-overpass
npm run db:import-osm

# 5. Dev-сервер
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

Вход команды: `/login` — email из `TEAM_EMAILS` и пароль `TEAM_PASSWORD`.

## Переменные окружения

| Переменная | Назначение |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXTAUTH_URL` | URL приложения (`http://localhost:3000`) |
| `NEXTAUTH_SECRET` | Секрет сессий |
| `TEAM_EMAILS` | Список email через запятую |
| `TEAM_PASSWORD` | Общий пароль команды (MVP) |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_ACCESS_KEY` / `S3_SECRET_KEY` / `S3_PUBLIC_URL` | Опционально для R2/S3; пока загрузка остаётся локальной с предупреждением в лог |

## Что умеет MVP

**Гость**

- Карта с полигонами зданий
- Метки на зданиях, у которых есть **публичные** фото
- Клик по метке / зданию → панель: инфо, галерея, теги
- Фильтр по тегам
- «Предложить правку / фото» из панели

**Команда (после входа)**

- Клик по зданию → загрузка фото с тегами, подписью, годом
- Видимость `public` \| `team_only` (секретные сканы помечены «секретно», гостям API их не отдаёт)
- Переключение видимости уже загруженных снимков
- Редактор JSON-стиля MapLibre (`/style`) — сохранить активный / черновик
- Очередь заявок approve/reject (`/corrections`)

## Короткий гайд для дизайнеров

1. Откройте карту, войдите через «Вход команды».
2. Найдите нужный дом (зум/пан, фильтр тегов).
3. Кликните **контур** здания → справа панель.
4. В блоке «Добавить фото» выберите файл, теги (`порог`, `лестница`, `крыша`…), год, видимость.
5. Сохраните — на здании появится метка со счётчиком.
6. Секретные сканы ставьте «только команда» — гости их не увидят.
7. Стиль подложки: меню «Стиль» → правьте JSON → «Сохранить как активный».
8. Публичные предложения смотрите в «Заявки».

## Скрипты

```bash
npm run dev              # next dev
npm run build            # production build
npm run db:migrate       # prisma migrate dev
npm run db:seed          # теги + стиль по умолчанию
npm run db:import-osm    # OSM API XML → Building
npm run db:import-osm-overpass  # альтернатива через Overpass
npm run db:studio        # Prisma Studio
```

## Деплой (кратко)

1. Репозиторий на GitHub → Vercel (или аналог).
2. Managed Postgres (Neon / Supabase) → `DATABASE_URL`.
3. Задать `NEXTAUTH_*`, `TEAM_EMAILS`, `TEAM_PASSWORD`.
4. `prisma migrate deploy` на билде / release.
5. Для продакшена фото — подключить R2 и дописать upload в `src/lib/storage.ts`.
6. OSM-импорт один раз: `npm run db:import-osm` против прод-БД (осторожно с rate limit Overpass).

## Структура

- `src/app` — страницы и API
- `src/components/map` — MapLibre UI
- `prisma/schema.prisma` — модель данных
- `scripts/` — seed и OSM-импорт
- `public/uploads/` — локальные фото (в git не коммитятся)

Центр карты: **~50.595, 36.587** (Белгород). Обзор ограничен городом: `minZoom` 12 и `maxBounds` вокруг урбанистической зоны — нельзя отзумиться до всей России.
