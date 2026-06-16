# План завершения интеграции Stone Web Viewer

Рабочая ветка: **`feature/stone`**

Источники ТЗ: `docs/tz/ris-mvp-tz-v3.md` §8.1, `docs/team/EPIC-MVP.md` задача 4.2, `docs/tz/ui-decisions.md`.

---

## Текущее состояние

**На `main` уже реализована большая часть цепочки «код → UI»:**

| Слой | Статус |
|------|--------|
| `OrthancAdapter.get_viewer_url()` | ✅ URL `/stone-webviewer/index.html?study={uid}` |
| `GET /dicom/viewer-url/{study_instance_uid}` | ✅ + проверка доступности Orthanc |
| `GET /orders/{order_id}/study` | ✅ study UID из БД |
| `ReportsPage` | ✅ iframe, `viewerState`, обработка ошибок |
| `orthanc.json` | ⚠️ `StoneWebViewerEnabled: true`, но **без плагинов** (на `main`) |
| `docker-compose.yml` | ⚠️ образ `jodogne/orthanc:1.12.3` **без Stone** (на `main`) |

**В `feature/stone` уже добавлено:**

1. Инфраструктура: `orthancteam/orthanc:26.6.0`, явные `Plugins`, отключение auth
2. UX-glue: deep link `?order_id=`, кнопка «Написать заключение» в worklist, панель данных направления

**Важно:** ветка `feature/stone` **отстаёт от `main`** и содержит несвязанные регрессии (удаление миграции enum, ослабление `status_machine`, рефакторинг `reports.py` и др.). Перед мержем в `main` нужно **откатить несвязанные изменения** и подтянуть актуальный `main`, оставив только stone-дифф.

---

## Разрыв с ТЗ (что ещё не работает / не соответствует)

| Требование ТЗ | Сейчас |
|---------------|--------|
| Просмотр через Stone Web Viewer по `study_instance_uid` | Код есть; нужна проверка e2e после обновления образа |
| iframe в экране описания, без новой вкладки | UI есть на ветке |
| Высота вьюера ~280px | Сейчас 400px |
| Worklist → экран описания для статуса «К описанию» | ✅ на `feature/stone` |
| Deep link с предзаполнением направления | ✅ на `feature/stone` |
| CORS / embed без проблем (EPIC §822) | Auth отключён на ветке; нужна ручная проверка iframe |
| Левая колонка: полные данные + таймлайн статусов | Частично (краткий `Descriptions`, без таймлайна) |
| Синхронизация с `main` | Ветка содержит лишние регрессии |

---

## План работ (минимальный набор файлов)

### Этап 0 — Синхронизация с `main`

Перед доработкой вьюера:

1. Подтянуть `main` в `feature/stone` (rebase или merge).
2. **Откатить** несвязанные с Stone изменения, если они вернутся при слиянии:
   - удаление `002_convert_order_status_to_enum.py`
   - ослабление `status_machine` / `orders.py`
   - рефакторинг `reports.py` (`_report_to_response`)
   - правки `FieldConstructor.tsx`, `webhook.py`, `worklist.py` (если не нужны для stone)

Цель: ветка содержит только stone-дифф поверх актуального `main`.

---

### Этап 1 — Инфраструктура Orthanc (блокер)

**Файлы:** `docker-compose.yml`, `orthanc/orthanc.json`

Уже сделано на `feature/stone`:

- Образ `orthancteam/orthanc:26.6.0`
- `"AuthenticationEnabled": false`
- Явные `Plugins` для Stone и DicomWeb

**Проверить вручную:**

```bash
docker compose up -d --build
curl http://localhost:8042/system          # → 200
curl -I http://localhost:8042/stone-webviewer/index.html  # → 200
```

После C-STORE: вьюер открывается по `?study={StudyInstanceUID}`.

> **Prod-заметка (не блокирует MVP):** `ORTHANC_EXTERNAL_URL` в `docker-compose.yml` должен указывать на URL, доступный **браузеру** пользователя (не `http://orthanc:8042`). Для production — reverse proxy с единым origin или отдельный публичный URL Orthanc.

---

### Этап 2 — UX-поток врача

**Файлы:** `frontend/src/pages/WorklistPage.tsx`, `frontend/src/pages/ReportsPage.tsx`

Уже сделано на `feature/stone`:

- `useNavigate` + кнопка «Написать заключение» для `TO_REPORT`
- `useSearchParams` + deep link `?order_id=`
- `loadAllForOrder`, `orderInfo`, `Descriptions` в левой колонке
- Кнопка «Новое заключение»

**Осталось доделать:**

- Высота iframe: **280px** (по ТЗ), не 400px
- Подпись над iframe: `Stone Web Viewer · Orthanc` (как в wireframes)

Не трогать остальную логику формы/подписи — она уже на месте.

---

### Этап 3 — Backend (опционально, 1 файл)

**Файл:** `backend/app/api/dicom.py` (или `orthanc.py`)

Сейчас endpoint возвращает URL даже если study нет в Orthanc. Для лучшего UX (5–10 строк):

```python
# перед return: GET /studies/{study_instance_uid} → 404 → HTTP 404 «Снимки не найдены в PACS»
```

`get_viewer_url()` в адаптере менять не нужно — формат URL уже верный и покрыт тестом.

---

### Этап 4 — Проверка end-to-end

```
1. docker compose up -d --build
2. Создать направление → записать в расписание (MWL)
3. C-STORE тестовой студии в Orthanc (или webhook)
4. QC → статус TO_REPORT
5. Worklist → «Написать заключение»
6. В модале: iframe показывает снимки, форма шаблона загружена
7. Направление без снимков → Alert «Снимки ещё не получены»
8. Orthanc остановлен → Alert «Orthanc недоступен»
```

**Acceptance criteria из ТЗ:**

- [ ] Вьюер в том же экране, без новой вкладки
- [ ] URL строится по `study_instance_uid`
- [ ] Собственный вьюер не разрабатывается
- [ ] Ошибки «нет снимков» / «PACS недоступен» показываются пользователю

---

## Файлы, которые трогать **не нужно**

| Файл / область | Причина |
|----------------|---------|
| `backend/app/adapters/orthanc.py` | URL и MWL уже корректны |
| `frontend/src/api/client.ts` | `dicomApi.getViewerUrl` уже есть |
| `backend/app/api/orders.py` (`/study`) | Уже реализован |
| `backend/tests/test_orthanc_adapter.py` | Тест `stone-webviewer` уже есть |
| Миграции, `status_machine`, `reports.py` рефакторинг | Не относятся к Stone |
| `FieldConstructor.tsx` | Не относится к Stone |
| Новые markdown-документы (кроме этого) | Не требуются |

---

## Что останется за рамками «минимальной» интеграции Stone

Это требования **F5.2 целиком**, но не блокируют работу вьюера — отдельная задача:

- Таймлайн статусов в левой колонке (wireframes)
- Полные клинические поля (ИИН, направитель, клин. сведения, предв. диагноз)
- Reverse proxy Orthanc через nginx frontend (единый origin для production)
- Auth Orthanc в production (token/proxy вместо `AuthenticationEnabled: false`)

---

## Оценка

**4 файла обязательно** (`docker-compose.yml`, `orthanc/orthanc.json`, `WorklistPage.tsx`, `ReportsPage.tsx`), **1 файл опционально** (`dicom.py`). Большая часть уже на `feature/stone`; осталось синхронизировать с `main`, убрать регрессии, довести UI до ТЗ и пройти e2e.
