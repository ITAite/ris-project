# Отчет о реализации RIS MVP

## Дата: 2026-06-17 (обновлено, итерация UI v2.1)

---

## 1. Общие сведения

**Проект:** RIS MVP (Radiology Information System — Minimum Viable Product)
**Рынок:** Республика Казахстан
**Версия:** 2.1.0
**Статус:** Реализован, готов к пилоту

## 2. Архитектура системы

### 2.1. Общая схема

```
┌─────────────────────────────────────────────────────────────┐
│                        КЛИЕНТ                                │
│  React 19 + TypeScript + Ant Design + Zustand               │
│  Темы: Light/Dark, i18n-ready (RU + частично KZ)            │
└────────────────────┬────────────────────────────────────────┘
                     │ HTTPS / REST / JWT Bearer
                     ▼
┌─────────────────────────────────────────────────────────────┐
│  NGINX (реверс-прокси)                                       │
└────────────────────┬────────────────────────────────────────┘
                     │
        ┌────────────┼────────────┐
        ▼            ▼            ▼
┌──────────┐ ┌──────────┐ ┌──────────┐
│ Frontend │ │ Backend  │ │ Orthanc  │
│  :3000   │ │  :8000   │ │  :8042   │
└──────────┘ └────┬─────┘ └──────────┘
                  │
        ┌─────────┴─────────┐
        ▼                   ▼
┌──────────┐      ┌──────────┐
│PostgreSQL│      │  Redis   │
│  :5432   │      │  :6379   │
└──────────┘      └──────────┘
```

### 2.2. Выбор технологий

| Слой | Технология | Обоснование |
|------|-----------|-------------|
| Backend | FastAPI + Python 3.12 | Высокая производительность, async/await, автоматическая генерация OpenAPI/Swagger |
| ORM | SQLAlchemy 2.0 (async) | Полнофункциональный ORM, поддержка asyncpg |
| БД | PostgreSQL 16 | ACID, JSONB для гибких полей, полнотекстовый поиск |
| Frontend | React 19 + TypeScript | Компонентный подход, типизация, Virtual DOM |
| UI Kit | Ant Design 5.22 | Готовые компоненты для enterprise-приложений |
| State | Zustand | Легковесный, нет boilerplate |
| DICOM | Orthanc 1.12 | REST API для DICOM, поддержка Modality Worklist |
| Тесты | pytest + pytest-asyncio + pgserver | Unit + интеграционные, встроенный PostgreSQL |
| Подпись | SignatureProvider (SHA-256 / задел NCALayer) | Изолированный интерфейс |

## 3. Реализованные компоненты

### 3.1. Backend (Python FastAPI)

#### 3.1.1. Модели базы данных (SQLAlchemy)

| Модель | Таблица | Назначение |
|--------|---------|------------|
| Organization | organizations | Организация (МИО) |
| User | users | Пользователи (RBAC) |
| Patient | patients | Пациенты с ИИН |
| Order | orders | Направления на исследования |
| Appointment | appointments | Записи в расписании |
| Study | studies | DICOM-исследования |
| UnmatchedStudy | unmatched_study | Несопоставленные студии (F4.5) |
| Report | reports | Радиологические заключения |
| Service | services | Тарифы (ГОБМП/ОСМС/Платно) |
| DiagnosisICD | diagnosis_icd | Диагнозы ICD-10 |
| Device | devices | Аппараты (Modalities) |
| ProtocolTemplate | protocol_templates | Шаблоны заключений |
| AuditLog | audit_log | Аудит действий |

#### 3.1.2. API Endpoints

Всего реализовано **50+ endpoints**:

- **Auth** (4): login, me, logout, refresh (501 заглушка)
- **Patients** (5): list, get, create, update, history
- **Orders** (5): list, get, create, status update, study, pdf
- **Reports** (8): list, create, update, sign, issue, new-version, second-opinion, pdf
- **References** (8): services, devices, ICD-10, templates (CRUD + import)
- **Schedule** (4): slots, create/cancel/update appointment
- **Worklist** (7): list, unmatched, resolve, arrived, in-progress, qc
- **Statistics** (3): dashboard, turnaround, export
- **Admin** (5): users CRUD, audit log, organization
- **Notifications** (1): cito
- **Webhook** (1): orthanc OnStoredInstance
- **DICOM** (2): viewer, study
- **WebSocket** (1): /ws/{channel}
- **PDF** (2): order pdf, report pdf

#### 3.1.3. Безопасность

- **Аутентификация:** JWT токены (python-jose, HS256, TTL 8 часов)
- **Пароли:** Argon2 (passlib)
- **RBAC:** 6 ролей с декларативным контролем доступа
- **CORS:** Настроен для development/production
- **ЭЦП-ready:** SignatureProvider интерфейс (SHA-256 в MVP, задел под NCALayer/НУЦ РК)
- **ИИН валидация:** 12 цифр + контрольная цифра по алгоритму W1/W2
- **Атомарная генерация AN:** PostgreSQL advisory lock

#### 3.1.4. Сервисы

| Сервис | Назначение |
|--------|------------|
| `status_machine` | Машина состояний Order (ТЗ §7) |
| `accession_number` | Атомарная генерация AN (ТЗ F2.2) |
| `dicom_uid` | Генерация StudyInstanceUID |
| `pdf` | PDF-генерация (WeasyPrint) для направлений и заключений |
| `orthanc_sync` | Синхронизация студий с Orthanc |
| `ws_manager` | In-memory WebSocket pub/sub |
| `audit` | json_safe helper для сериализации UUID/date в JSON |
| `signature` | SignatureProvider интерфейс (ТЗ §8.2) |

### 3.2. Frontend (React TypeScript)

#### 3.2.1. Страницы

| Страница | Путь | Назначение |
|----------|------|------------|
| Login | /login | Аутентификация |
| Dashboard | /dashboard | Статистика и KPI |
| Patients | /patients | Картотека пациентов + история |
| Orders | /orders | Направления + отмена с причиной |
| Schedule | /schedule | Календарь (неделя/месяц) + перенос записи |
| Worklist | /worklist | Лента технолога + несопоставленные |
| Reports | /reports | Заключения радиолога (3-колоночный редактор) |
| References | /references | Справочники + конструктор шаблонов |
| Admin | /admin | Управление пользователями + аудит |

#### 3.2.2. UI/UX особенности

- **Тёмная/светлая тема** — плавное переключение
- **CITO-индикация** — красная подсветка срочных направлений + Badge в сайдбаре
- **Статусные бейджи** — цветовое кодирование статусов
- **Боковое меню** — компактное, с иконками, фильтруется по роли
- **Адаптивность** — поддержка разных экранов
- **Русский язык** — полная локализация интерфейса
- **i18n задел** — i18next, 150/224 ключа переведены на казахский

## 4. Справочники

### 4.1. ICD-10 (радиологические)
- Загружено **104 записи** по радиологии (травмы, болезни ОДА, онкология)
- Поиск по коду и названию

### 4.2. Тарифы (услуги)
- **25 услуг** по модальностям: CT, MR, US, CR, MG
- Три колонки тарифов: ГОБМП, ОСМС, Платно
- Коды по приказу МЗ РК

### 4.3. Аппараты
- **6 аппаратов** демо-данных
- Поддержка статусов: ACTIVE, MAINTENANCE, INACTIVE
- DICOM AETitle конфигурация

### 4.4. Протокольные шаблоны
- **3 шаблона** (МРТ мозга, КТ грудной клетки, РГ легких)
- Структурированные поля (JSON Schema)
- Конструктор полей в UI

## 5. Docker Compose

Все сервисы контейнеризированы:

```yaml
services:
  db          — PostgreSQL 16 (порт 5432)
  orthanc     — Orthanc DICOM (порты 8042/4242)
  backend     — FastAPI (порт 8000)
  frontend    — React + Nginx (порт 3000)
```

## 6. Тестирование

### 6.1. Backend unit + интеграционные тесты

**121 тест проходит, 6 skipped** (skipped — когда в чистой БД нет справочников, тест пропускает шаги, требующие их наличия):

| Файл | Тестов | Покрытие |
|------|--------|----------|
| test_status_machine.py | 29 | Все переходы статусов, недопустимые переходы |
| test_accession_number.py | 4 | Формат, уникальность |
| test_auth_extensions.py | 4 | /logout, /refresh, audit LOGIN/LOGOUT |
| test_orthanc_adapter.py | 9 | Мок Orthanc, MWL-теги, viewer URL |
| test_patients.py | 4 | Валидация ИИН, schema |
| test_reports.py | 30+ | Создание/редактирование/подпись/выдача/версии/CITO/авторство |
| test_ris.py | 11 | RBAC, IIN, content hash, immutability |
| test_webhook.py | 5 | OnStoredInstance, авто-сопоставление, unmatched |
| test_worklist_resolve.py | 3 | Ручное связывание несопоставленных |
| **test_msp.py (новый)** | **19** | **Сквозной workflow, RBAC, audit, SignatureProvider, отмена, IIN, immutability, AN** |

### 6.2. Frontend TypeScript

```
✓ tsc --noEmit — 0 ошибок
✓ vite build — built in 5.95s
```

### 6.3. Smoke-тест API

`scripts/smoke_test.py` — отдельный скрипт, проверяет 8 сценариев end-to-end с встроенным PostgreSQL (pgserver).

Все 8 сценариев проходят: health → login → me → refs → create patient → create order → status update → stats/audit.

## 7. Деплой

### Production-ready фичи:
- [x] Docker контейнеризация
- [x] Health check endpoints
- [x] Миграции базы данных (Alembic)
- [x] Seed-скрипт для справочников
- [x] Environment variables конфигурация
- [x] Nginx reverse proxy
- [x] CORS настройка
- [x] Локальный запуск без Docker (venv + npm)

## 8. Итого

| Метрика | Значение |
|---------|----------|
| Backend строк кода | ~5 000 |
| Frontend строк кода | ~3 400 |
| API endpoints | 50+ |
| Таблиц БД | 13 |
| Страниц frontend | 9 |
| Компонентов | 15+ |
| Справочников | 4 |
| Docker сервисов | 4 |
| Unit + МСП тестов | 121 passing, 6 skipped |
| Smoke-тестов API | 8/8 passing |
| TypeScript ошибок | 0 |
| Критических дефектов | 0 |

---

**Проект готов к пилотному запуску в частном диагностическом центре.**

См. также:
- `docs/CODE_REVIEW.md` — детальный отчёт ревью кода
- `ARCHITECTURE_DECISIONS.md` — архитектурные решения + известные ограничения
- `docs/PLAN.md` — статус задач по ТЗ v3
- `SECURITY_AUDIT.md` — аудит безопасности
