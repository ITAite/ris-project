# Промпт для opencode — запуск проекта после правок GLM-5.1 и Kimi K2.7

Код менялся в нескольких сессиях (GLM-5.1: unmatched-studies, CITO-badge,
расписание; Kimi K2.7: auth/logout, regex ИИН, аудит-лог, accession_number).
Все изменения были в backend Python + frontend TS/TSX, миграции БД не
менялись. Цель — поднять всё через Docker и убедиться, что новые правки не
поломали запуск, без дальнейших правок кода (если не сломалось — не трогать).

```
Твоя задача — ЗАПУСТИТЬ проект ris-mvp через Docker Compose и проверить, что
после недавних правок (auth/logout, regex ИИН, явный аудит-лог,
unmatched-studies, CITO-badge, недельное расписание) всё поднимается и
работает.

ПРАВИЛО: если для запуска понадобится менять код приложения (backend/,
frontend/, alembic, модели) — ОСТАНОВИСЬ, опиши проблему и предложенные
варианты, жди моего решения. Разрешено редактировать только .env и (если
нужно) docker-compose.override.yml для портов — как в предыдущей сессии.

Если .env уже существует (из прошлого запуска) — не пересоздавай его,
проверь, что там есть SECRET_KEY и WEBHOOK_SECRET.

ШАГИ:

1. Полная пересборка (важно — менялись Python-файлы backend и TSX-файлы
   frontend, нужен пересбор образов):
   docker compose down
   docker compose up -d --build

2. Подожди и проверь статусы:
   docker compose ps
   Все сервисы должны быть running/healthy. Если backend в restart loop —
   смотри логи:
   docker compose logs backend --tail=150

   ОСОБОЕ ВНИМАНИЕ: в предыдущей сессии был баг в
   backend/app/services/accession_number.py с asyncpg.AmbiguousParameterError
   при org_id=None — он уже исправлен в коде, но если увидишь именно эту
   ошибку в логах при создании заказа — значит образ собрался со старой
   версией файла, попробуй docker compose build --no-cache backend и
   перезапусти.

3. Если backend поднялся — выполни миграции (схема БД не менялась в
   последних сессиях, но на чистом volume миграции обязательны):
   docker compose exec backend alembic upgrade head

   Если БД и volume остались от прошлого запуска и alembic говорит "уже
   актуально" — это нормально.

4. Загрузи справочники (idempotent, можно выполнять повторно):
   docker compose exec backend python scripts/seed_refs.py

5. Базовые health-проверки:
   - curl http://localhost:8000/health → {"status":"ok"}
   - curl http://localhost:8000/docs → Swagger UI отвечает
   - curl -u orthanc:orthanc http://localhost:8042/system → JSON Orthanc
   - curl -I http://localhost:3000 → 200

6. Проверка логина + НОВОГО эндпоинта logout:
   a) curl -X POST http://localhost:8000/api/auth/login \
        -H "Content-Type: application/json" \
        -d '{"login":"admin","password":"admin123"}'
      → ожидается JSON с access_token. Сохрани его в переменную TOKEN.

   b) curl -X POST http://localhost:8000/api/auth/logout \
        -H "Authorization: Bearer $TOKEN"
      → ожидается успешный ответ (не 404/405). Это новый эндпоинт из
      последней сессии Kimi — если его нет (404), значит изменения не
      попали в образ — пересобери backend без кэша.

   c) curl -X POST http://localhost:8000/api/auth/refresh \
        -H "Authorization: Bearer $TOKEN"
      → ожидается 501 Not Implemented с понятным текстом (это ОСОЗНАННОЕ
      поведение, не баг — НЕ пытайся "исправлять").

7. Проверка фикса ИИН (regex r'^\d{12}$' вместо r'^\\d{12}$') — создание
   пациента с валидным ИИН должно теперь проходить:
   curl -X POST http://localhost:8000/api/patients/ \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"iin":"210203345067","last_name":"Тестов","first_name":"Тест","middle_name":"Тестович","birth_date":"2021-02-03","gender":"M","benefit_category":"NONE"}'
   → ожидается 200/201 с телом пациента (НЕ 422 "ИИН должен содержать ровно
   12 цифр" — если получишь 422 с этим текстом, значит фикс не попал в
   образ, пересобери backend без кэша).

8. Проверка аудит-лога (новая явная запись вместо нерабочего event listener):
   После шага 7 должна появиться запись в audit_log. Проверь через psql:
   docker compose exec db psql -U ris -d ris -c \
     "SELECT entity_type, action, user_id, timestamp FROM audit_log
      WHERE entity_type='Patient' AND action='CREATE'
      ORDER BY timestamp DESC LIMIT 1;"
   → должна вернуться одна строка с только что созданным пациентом.

9. Проверка нового эндпоинта /worklist/unmatched (GLM-5.1):
   curl -H "Authorization: Bearer $TOKEN" \
     http://localhost:8000/api/worklist/unmatched
   → ожидается 200 и JSON-массив (может быть пустым [], это нормально).
   Если 404/500 — смотри логи backend, не правь код сам.

10. Проверка /notifications/cito (используется CITO-badge на фронте):
    curl -H "Authorization: Bearer $TOKEN" \
      http://localhost:8000/api/notifications/cito
    → ожидается 200 и JSON-массив (может быть пустым).

11. Фронтенд: убедись, что фронтенд-образ собрался (он содержит TS-ошибки —
    pre-existing 27-28 ошибок TypeScript, ЭТО ИЗВЕСТНО И ОЖИДАЕМО, не
    блокирует build, так как используется vite build с
    транспиляцией/esbuild без строгой проверки типов на этапе сборки
    Docker-образа — но ПРОВЕРЬ, реально ли так):
    docker compose logs frontend --tail=50
    curl -I http://localhost:3000

    Если фронтенд-контейнер НЕ запускается из-за TS-ошибок (build падает) —
    это значит ситуация изменилась по сравнению с прошлой сессией (раньше
    npm run build падал на 27-28 ошибках, но Docker-образ как-то собирался
    или собирался ранее). Сообщи мне точный текст ошибки сборки, НЕ пытайся
    чинить TS-ошибки сам — это отдельная большая задача.

12. Открой в браузере (если есть возможность) http://localhost:3000,
    залогинься admin/admin123, проверь:
    - страница "Worklist" — открывается, видна вкладка "Несопоставленные"
    - в сайдбаре/Header — есть Badge/колокольчик для CITO-уведомлений
      (может быть без числа, если уведомлений нет)
    - страница "Расписание" — открывается, есть переключатель Неделя/Месяц

ИТОГ — выведи таблицу:
- db: running/healthy?
- orthanc: running/healthy?
- backend: running/healthy?
- frontend: running/healthy?
- alembic upgrade head: успех/уже актуально/ошибка
- seed_refs.py: успех/ошибка
- /health: ok/fail
- /docs: ok/fail
- /system (Orthanc): ok/fail
- POST /auth/login: ok/fail
- POST /auth/logout: ok/fail (новый эндпоинт)
- POST /auth/refresh: 501 как ожидается / иначе
- POST /patients/ с валидным ИИН: ok (200/201) / fail (422)
- audit_log запись Patient/CREATE появилась: да/нет
- GET /worklist/unmatched: ok/fail
- GET /notifications/cito: ok/fail
- фронтенд (порт 3000): ok/fail
- UI Worklist/CITO-badge/Schedule (если проверял в браузере): ok/fail

Если ВСЁ ok — напиши "ПРОЕКТ ЗАПУЩЕН, ВСЕ ПРАВКИ РАБОТАЮТ".
Если что-то fail и причина — TS/build ошибки фронта или другой код,
требующий правок — ОСТАНОВИСЬ, не чини сам, опиши проблему мне.
```

---

## Заметки

- Главный риск этого запуска — **docker слои с кэшем**: если предыдущие
  сессии правили файлы, а образы не пересобирались с `--no-cache`, можно
  запустить старую версию кода и получить ложные "fail" по пунктам 6б, 7, 8,
  9, 10 — поэтому в шаге 1 явно указано `--build`, а в комментариях к шагам
  6-7 — подсказка про `--no-cache`, если результат не совпадёт с ожидаемым.
- TypeScript-ошибки фронта (27-28 pre-existing) — отдельная большая задача,
  не входит в эту итерацию. Главное — убедиться, что Docker-сборка фронта
  всё-таки производит работающий контейнер (это другое, чем `npm run build`
  / `tsc --noEmit` локально — Vite может собрать bundle даже при наличии
  TS-ошибок типов, если esbuild не делает полную проверку типов).
- Если на шаге 11 окажется, что фронтенд-образ реально не собирается —
  это критичная информация: значит TS-ошибки теперь блокируют весь проект,
  и их исправление становится приоритетной задачей для следующей сессии
  (отдельный промпт, не в рамках запуска).
