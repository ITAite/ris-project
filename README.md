# RIS MVP — Радиологическая информационная система

**Версия:** 2.1.0 | **Дата:** 2026-06-17 | **Рынок:** Республика Казахстан

## Что это?

RIS MVP — полнофункциональная радиологическая информационная система (Radiology Information System), разработанная в соответствии с требованиями законодательства Республики Казахстан (Приказ МЗ РК от 25.01.2011 № 30, приказ МЗ РК от 01.07.2020, приказ МЗ РК от 10.02.2023 № 47).

Система автоматизирует рабочие процессы диагностического центра: от регистрации пациента до выдачи подписанного заключения с возможностью интеграции с Национальным реестром здоровья и СЭМД.

## Документация

| Документ | Назначение |
|----------|------------|
| `README.md` | Этот файл — краткая справка и быстрый старт |
| `docs/IMPLEMENTATION.md` | Отчёт о реализации (метрики, компоненты, тесты) |
| `docs/CODE_REVIEW.md` | Отчёт ревью кода (исправленные дефекты, открытые замечания) |
| `docs/UI_REVIEW.md` | **Отчёт по UI-ревью** — проверка в браузере, исправления багов формы входа и таблиц |
| `docs/ARCHITECTURE.md` | Архитектурное описание |
| `ARCHITECTURE_DECISIONS.md` | Архитектурные решения + известные ограничения |
| `docs/PLAN.md` | План доработок и статус задач по ТЗ v3 |
| `docs/API.md` | API документация |
| `docs/DEPLOYMENT.md` | Инструкция по деплою |
| `docs/EPIC-MVP.md` | Техническое задание (EPIC) |
| `docs/tz/ris-mvp-tz-v3.md` | ТЗ v3 — основной документ требований |
| `SECURITY_AUDIT.md` | Аудит безопасности |

## Архитектура

```
┌─────────────────────────────────────────────────────────────┐
│                        КЛИЕНТ                                │
│  React 19 + TypeScript + Ant Design + Zustand + React Router │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTP / REST / JWT
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                      BACKEND                                 │
│  FastAPI + SQLAlchemy (async) + Pydantic + Alembic          │
│  PostgreSQL + Orthanc DICOM                                 │
└─────────────────────────────────────────────────────────────┘
```

## Технологический стек

### Backend
| Компонент | Технология | Версия | Назначение |
|-----------|-----------|--------|------------|
| Framework | FastAPI | 0.115 | ASGI web framework |
| ORM | SQLAlchemy (async) | 2.0 | Работа с БД |
| Migrations | Alembic | 1.14 | Миграции схемы |
| База данных | PostgreSQL | 16 | Основное хранилище |
| DICOM | Orthanc | 1.12 | DICOM-сервер |
| Auth | python-jose + passlib | — | JWT + Argon2 |
| PDF | WeasyPrint | 62 | Печать заключений |
| Подпись | SignatureProvider | — | ЭЦП-ready (SHA-256 + задел NCALayer) |
| Тесты | pytest + pytest-asyncio + pgserver | 8.3 | Unit + МСП тесты с встроенным PostgreSQL |

### Frontend
| Компонент | Технология | Версия | Назначение |
|-----------|-----------|--------|------------|
| Framework | React | 19 | UI библиотека |
| Language | TypeScript | 5.6 | Типизация |
| UI Kit | Ant Design | 5.22 | Компоненты |
| Router | React Router | 7 | Навигация |
| State | Zustand | 5 | Управление состоянием |
| HTTP | Axios | 1.7 | API клиент |
| i18n | i18next | 24 | Интернационализация (RU + частично KZ) |
| Build | Vite | 6 | Сборка |

## Запуск проекта

### Вариант 1: Docker Compose (рекомендуется для production)

```bash
# 1. Клонировать репозиторий
cd ris-mvp

# 2. Запустить все сервисы
docker-compose up -d

# 3. Загрузить справочные данные
docker-compose exec backend python scripts/seed_refs.py

# 4. Открыть приложение
# Frontend: http://localhost:3000
# Backend API: http://localhost:8000
# API Docs: http://localhost:8000/docs
# Orthanc: http://localhost:8042 (orthanc/orthanc)
```

### Вариант 2: Локальный запуск (для разработки / тестов)

#### Backend

```bash
cd backend

# Создать виртуальное окружение
python3 -m venv venv
source venv/bin/activate

# Установить зависимости
pip install -r requirements.txt
pip install pgserver  # встроенный PostgreSQL для тестов

# Запустить тесты (pgserver поднимет PostgreSQL автоматически)
pytest tests/ -v

# Smoke-тест API (проверяет 8 ключевых сценариев end-to-end)
python scripts/smoke_test.py

# Настроить БД (PostgreSQL должен быть запущен, или использовать pgserver)
export DATABASE_URL="postgresql+asyncpg://ris:ris@localhost:5432/ris"

# Запустить миграции
alembic upgrade head

# Загрузить справочники
python scripts/seed_refs.py

# Запустить сервер
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### Frontend

```bash
cd frontend

# Установить зависимости
npm install

# Запустить dev-сервер
npm run dev

# Или собрать для production
npm run build
```

### Доступ по умолчанию

| Сервис | URL | Логин / Пароль |
|--------|-----|----------------|
| Frontend | http://localhost:3000 | admin / admin123 |
| Backend API | http://localhost:8000 | — |
| API Docs (Swagger) | http://localhost:8000/docs | — |
| Orthanc DICOM | http://localhost:8042 | orthanc / orthanc |
| PostgreSQL | localhost:5432 | ris / ris |

## API Endpoints

### Authentication
| Method | Path | Описание |
|--------|------|----------|
| POST | `/api/auth/login` | Вход (JWT) |
| GET | `/api/auth/me` | Текущий пользователь |
| POST | `/api/auth/logout` | Выход (запись в audit_log) |
| POST | `/api/auth/refresh` | Заглушка 501 (не реализован в MVP) |

### Пациенты
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/patients` | Список пациентов |
| GET | `/api/patients/{id}` | Карточка пациента |
| GET | `/api/patients/{id}/history` | История исследований |
| POST | `/api/patients` | Создать пациента |
| PUT | `/api/patients/{id}` | Обновить пациента |

### Направления
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/orders` | Список направлений |
| GET | `/api/orders/{id}` | Детали направления |
| POST | `/api/orders` | Создать направление |
| PUT | `/api/orders/{id}/status` | Обновить статус |
| GET | `/api/orders/{id}/study` | Привязанное исследование |
| GET | `/api/orders/{id}/pdf` | PDF направления |

### Заключения
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/reports` | Список заключений |
| POST | `/api/reports` | Создать черновик |
| POST | `/api/reports/{id}/new-version` | Новая версия |
| PUT | `/api/reports/{id}` | Редактировать (только DRAFT) |
| POST | `/api/reports/{id}/sign` | Подписать (через SignatureProvider) |
| POST | `/api/reports/{id}/issue` | Выдать |
| POST | `/api/reports/{id}/second-opinion` | Второе мнение (HEAD/ADMIN) |
| PUT | `/api/reports/{id}/assign` | Переназначить радиолога |
| GET | `/api/reports/{id}/pdf` | PDF заключения |

### Справочники
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/refs/services` | Тарифы (услуги) |
| POST | `/api/refs/services/import` | Импорт CSV/Excel |
| GET | `/api/refs/devices` | Аппараты |
| PUT | `/api/refs/devices/{id}` | Обновить статус аппарата |
| GET | `/api/refs/icd10` | Диагнозы ICD-10 |
| GET/POST/PUT/DELETE | `/api/refs/protocol-templates` | Шаблоны протоколов (CRUD) |

### Расписание
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/schedule/slots` | Слоты записи |
| POST | `/api/schedule/appointments` | Записать на слот |
| DELETE | `/api/schedule/appointments/{id}` | Отменить запись |
| PUT | `/api/schedule/appointments/{id}` | Перенести запись |

### Worklist (технолог)
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/worklist` | Список на выполнение |
| GET | `/api/worklist/unmatched` | Несопоставленные студии (F4.5) |
| POST | `/api/worklist/unmatched/{id}/resolve` | Ручное связывание |
| POST | `/api/worklist/{id}/arrived` | Прибыл (REGISTRAR+TECHNOLOGIST+ADMIN) |
| POST | `/api/worklist/{id}/in-progress` | Начать |
| POST | `/api/worklist/{id}/qc` | QC контроль |

### Статистика
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/stats/dashboard` | Дашборд |
| GET | `/api/stats/turnaround` | TAT анализ |
| GET | `/api/stats/export` | Экспорт CSV |

### Администрирование
| Method | Path | Описание |
|--------|------|----------|
| GET/POST/PUT | `/api/admin/users` | Пользователи CRUD |
| GET | `/api/admin/audit` | Аудит-лог |
| GET/PUT | `/api/admin/organization` | Реквизиты организации |

### Уведомления и WebSocket
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/notifications/cito` | CITO-уведомления |
| WS | `/api/ws/{channel}` | WebSocket (in-memory) |

### Интеграции
| Method | Path | Описание |
|--------|------|----------|
| POST | `/api/webhook/orthanc` | Webhook Orthanc OnStoredInstance |
| GET | `/api/dicom/viewer` | URL Stone Web Viewer |
| GET | `/api/dicom/studies/{id}` | Метаданные исследования |

## Роли и права доступа (RBAC)

| Роль | Обозначение | Доступ |
|------|-------------|--------|
| Регистратор | REGISTRAR | Пациенты, направления, расписание, отметка явки |
| Технолог | TECHNOLOGIST | Worklist, QC, снимки, статусы исследования |
| Радиолог | RADIOLOGIST | Заключения (создание, подписание, выдача) |
| Заведующий | HEAD | Статистика, переназначение, второе мнение, администрирование |
| Направитель | REFERRER | Свои пациенты, свои направления, свои заключения (только чтение) |
| Администратор | ADMIN | Полный доступ |

## Тестирование

### Backend (pytest)

```bash
cd backend
source venv/bin/activate
pytest tests/ -v
```

Результат: **121 passed, 6 skipped** — все unit + интеграционные + МСП тесты проходят.

Файлы тестов:
- `test_status_machine.py` — 29 тестов машины состояний
- `test_accession_number.py` — генерация AN
- `test_auth_extensions.py` — auth, logout, audit
- `test_orthanc_adapter.py` — мок Orthanc
- `test_patients.py` — валидация ИИН
- `test_reports.py` — 30+ тестов заключений
- `test_ris.py` — RBAC, IIN, content hash, immutability
- `test_webhook.py` — webhook Orthanc
- `test_worklist_resolve.py` — ручное связывание
- **`test_msp.py`** — 19 МСП-тестов: сквозной workflow, RBAC enforcement, audit log, SignatureProvider, отмена, IIN, immutability, AN

### Smoke-тест API

```bash
python scripts/smoke_test.py
```

Проверяет 8 сценариев end-to-end с встроенным PostgreSQL (`pgserver`):
1. Health check
2. Login admin
3. GET /me
4. Справочники
5. Создание пациента
6. Создание направления (с генерацией AN)
7. Смена статуса NEW → SCHEDULED
8. Статистика + аудит-лог

### Frontend (TypeScript + Vite)

```bash
cd frontend
npm run build  # tsc --noEmit && vite build
```

Результат: **0 TypeScript ошибок, сборка 5.95s**.

## Реализованные модули

- [x] **Регистратура** — Картотека пациентов с ИИН + контрольной цифрой
- [x] **Тарификация** — Единый перечень услуг (ГОБМП/ОСМС/Платно) + импорт CSV/Excel
- [x] **Протоколирование** — Заключения радиологов, 3-колоночный редактор
- [x] **Контроль качества** — QC перед описанием (ACCEPTED/RETAKE)
- [x] **Расписание** — Календарь записи (неделя/месяц), перенос записи
- [x] **Worklist** — Лента работы для технолога + несопоставленные студии
- [x] **Статистика** — Дашборд, TAT-анализ, экспорт CSV
- [x] **Администрирование** — Пользователи, аудит, реквизиты организации
- [x] **DICOM** — Интеграция с Orthanc (MWL, C-STORE webhook, Stone Web Viewer)
- [x] **ЭЦП-ready** — SignatureProvider интерфейс (SHA-256 + задел NCALayer/НУЦ РК)
- [x] **Аудит-лог** — Все операции с медданными (явные AuditLog записи)
- [x] **Второе мнение** — F5.7 (для SIGNED/ISSUED, инициирует HEAD)
- [x] **CITO-уведомления** — Badge в сайдбаре + WebSocket
- [x] **Темная тема** — Переключатель light/dark с сохранением в localStorage
- [x] **i18n** — Русский (полный) + Казахский (150/224 ключа — задел)

## Лицензия

MIT License — для образовательных и демонстрационных целей.
