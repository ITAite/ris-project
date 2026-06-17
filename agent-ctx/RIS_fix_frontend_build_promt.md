# Промпт для Kimi K2.7 — фикс TS-ошибок, блокирующих сборку фронтенда

Подтверждено: `docker compose up --build` падает на фронтенде, потому что
`frontend/package.json` → `"build": "tsc && vite build"` — `tsc` блокирует
сборку на ~17 TS-ошибках, накопленных за несколько сессий разных моделей.
Backend полностью проверен и работает.

Большинство ошибок — тривиальные неиспользуемые импорты/переменные
(`TS6133`), но есть минимум два содержательных дефекта:
- `ImportMeta.env` (`TS2339`) — в проекте отсутствует файл `vite-env.d.ts`,
  без которого TypeScript не знает о `import.meta.env` (стандартный файл
  для Vite-проектов).
- `refsApi.icd10({ limit: 100 })` (`TS2353`) — тип `icd10()` в
  `frontend/src/api/client.ts` не включает `limit`, хотя вызывается с ним.

Используй с Kimi K2.7.

```
Контекст: docker compose build frontend падает на этапе `tsc` (часть команды
`npm run build` = `tsc && vite build`) из-за ~17 ошибок TypeScript,
накопленных в разных файлах за несколько предыдущих сессий. Backend уже
проверен и работает — не трогай backend/ в этой задаче.

ЦЕЛЬ: docker compose build frontend (и полный docker compose up -d --build)
должен завершаться успешно.

ПОДХОД — сначала структурные/содержательные ошибки, потом чистка
неиспользуемых импортов:

ШАГ 1 — vite-env.d.ts (исправляет TS2339 'env' does not exist on ImportMeta)

В проекте отсутствует frontend/src/vite-env.d.ts — стандартный файл для
Vite + TypeScript проектов. Создай его со стандартным содержимым:

  /// <reference types="vite/client" />

Если в frontend/src/api/client.ts используются конкретные переменные
окружения (например import.meta.env.VITE_API_URL) — после добавления
vite-env.d.ts проверь, объявлены ли они в ImportMetaEnv. Если используется
переменная, не описанная в стандартных типах vite/client — добавь
дополнительный интерфейс ImportMetaEnv в тот же vite-env.d.ts:

  interface ImportMetaEnv {
    readonly VITE_API_URL?: string
    // ... другие используемые VITE_* переменные
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv
  }

Посмотри фактическое использование import.meta.env в client.ts, чтобы
понять, какие переменные нужно объявить.

ШАГ 2 — TS2353 в OrdersPage.tsx (refsApi.icd10({ limit: 100 }))

В frontend/src/pages/OrdersPage.tsx вызывается:
  refsApi.icd10({ limit: 100 })
но в frontend/src/api/client.ts тип параметра icd10() — только
{ q?: string; chapter?: string } (без limit).

Проверь backend: эндпоинт GET /api/refs/icd10 (backend/app/api/refs.py) —
принимает ли он query-параметр limit реально? Если backend поддерживает
limit (даже если просто игнорирует лишние query-параметры на уровне
FastAPI) — добавь limit?: number в тип параметра icd10() в client.ts. Если
backend НЕ поддерживает и limit там бессмысленен — убери { limit: 100 } из
вызова в OrdersPage.tsx (оставь просто вызов без параметров или с тем, что
реально нужно для этого экрана). Выбери вариант, который не меняет
поведение страницы "Направления" — посмотри, для чего там используется
результат icd10() (поиск МКБ-10 при создании направления), и убедись, что
после фикса справочник МКБ-10 продолжает корректно подгружаться.

ШАГ 3 — TS2538 в AppLayout.tsx (строка ~78, "Type 'undefined' cannot be
used as an index type")

Открой frontend/src/components/layout/AppLayout.tsx, строка ~78. Это
скорее всего обращение к объекту/массиву по ключу, который может быть
undefined (например меню/роуты по роли пользователя, где role может быть
undefined до загрузки данных пользователя). Исправь точечно — например,
проверка на undefined перед индексацией, либо non-null assertion, если
гарантированно к этому моменту значение есть (объясни в отчёте, какой
вариант выбрал и почему). Не меняй логику меню/роутинга, только устрани
ошибку типа.

ШАГ 4 — TS6133 "declared but never read" (неиспользуемые импорты/переменные)

Список файлов и строк (могут немного отличаться после шагов 1-3, перепроверь
через свежий tsc --noEmit перед этим шагом):
- AppLayout.tsx: 'token' (строка ~48)
- AdminPage.tsx: 'Descriptions', 'ReloadOutlined'
- DashboardPage.tsx: 'TeamOutlined', 'record' (строка ~244)
- OrdersPage.tsx: 'Card', 'EyeOutlined', 'WarningOutlined', 'doctors',
  'setDoctors', 'usersRes'
- PatientsPage.tsx: 'EyeOutlined'
- ReferencesPage.tsx: 'Space'
- WorklistPage.tsx: 'Card'

Для каждого:
- Если импорт/переменная действительно не используется и не предполагается
  использовать в ближайшем будущем — удали импорт/объявление.
- ВАЖНО — перед удалением проверь, не "мёртвый код для будущей фичи":
  - 'doctors'/'setDoctors' в OrdersPage.tsx — если это заготовка для
    выбора врача-направителя (поле referring_physician_id из ТЗ F2.1) и
    просто не подключена к форме — НЕ удаляй переменные, а либо подключи
    их к существующему Select для направителя (если такой Select уже есть
    и сейчас использует что-то другое), либо если это явно недоделанная
    фича — сообщи в отчёте отдельно, не удаляй молча, спроси решение в
    отчёте (но не блокируйся — для остальных ошибок продолжай).
  - 'usersRes' в OrdersPage.tsx (из Promise.all с patientsApi/refsApi) —
    если массив пользователей нужен для выбора направителя и просто не
    используется после получения — аналогично, не удаляй молча, опиши.
  - Для остальных (импорты иконок типа 'EyeOutlined', 'Card', 'Space',
    'ReloadOutlined', 'TeamOutlined', 'Descriptions', неиспользуемый
    параметр 'record' в колонке таблицы, неиспользуемая переменная 'token')
    — это похоже на обычный мусор после рефакторингов, безопасно удалять.

ПРОВЕРКА:
1. cd frontend && npx tsc --noEmit — должно быть 0 ошибок.
2. cd frontend && npm run build — должен завершиться успешно (создаётся
   dist/).
3. docker compose build frontend — успешно.
4. docker compose up -d --build — все 4 сервиса (db, orthanc, backend,
   frontend) running/healthy.
5. curl -I http://localhost:3000 → 200.
6. Если есть возможность — открой в браузере страницу "Направления"
   (Orders) и проверь, что поиск/выбор МКБ-10 при создании направления
   работает (это связано с фиксом Шага 2).

Обнови ARCHITECTURE_DECISIONS.md: добавь в раздел "3.5 Исправленные
критичные баги" пункт про фикс сборки фронтенда (vite-env.d.ts,
TS2353/TS2538, чистка TS6133), и если решения по 'doctors'/'usersRes'
требуют пользовательского решения — зафиксируй как открытый вопрос там же.

Формат отчёта:
1. Список изменённых файлов с кратким описанием правки в каждом.
2. Результат tsc --noEmit (до/после, должно быть 0 после).
3. Результат npm run build.
4. Результат docker compose build frontend и docker compose up -d --build
   (статусы всех 4 сервисов).
5. Решения по 'doctors'/'setDoctors'/'usersRes' в OrdersPage.tsx — что
   сделано и почему.
6. Решение по TS2353 (icd10 limit) — добавлен в тип или убран из вызова, и
   почему.
7. Обновления ARCHITECTURE_DECISIONS.md.
```
