# RIS MVP — Радиологическая информационная система

**Версия:** 1.0.0 | **Дата:** 2026-06-15 | **Рынок:** Республика Казахстан

## Что это?

RIS MVP — полнофункциональная радиологическая информационная система (Radiology Information System), разработанная в соответствии с требованиями законодательства Республики Казахстан (Приказ МЗ РК от 25.01.2011 № 30, приказ МЗ РК от 01.07.2020, приказ МЗ РК от 10.02.2023 № 47).

Система автоматизирует рабочие процессы диагностического центра: от регистрации пациента до выдачи подписанного заключения с возможностью интеграции с Национальным реестром здоровья и СЭМД.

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
│  PostgreSQL + Redis + Orthanc DICOM                         │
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
| Cache/WS | Redis | 7 | Pub/sub для WebSocket |
| DICOM | Orthanc | 1.12 | DICOM-сервер |
| Auth | python-jose + passlib | — | JWT + Argon2 |
| PDF | WeasyPrint | 62 | Печать заключений |
| Тесты | pytest + pytest-asyncio | 8.3 | Unit-тесты |

### Frontend
| Компонент | Технология | Версия | Назначение |
|-----------|-----------|--------|------------|
| Framework | React | 19 | UI библиотека |
| Language | TypeScript | 5.6 | Типизация |
| UI Kit | Ant Design | 5.22 | Компоненты |
| Router | React Router | 7 | Навигация |
| State | Zustand | 5 | Управление состоянием |
| HTTP | Axios | 1.7 | API клиент |
| i18n | i18next | 24 | Интернационализация |
| Build | Vite | 6 | Сборка |

## Запуск проекта

### Вариант 1: Docker Compose (рекомендуется)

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

### Вариант 2: Ручной запуск

#### Backend
```bash
cd backend

# Создать виртуальное окружение
python3.12 -m venv venv
source venv/bin/activate  # Linux/Mac
# venv\Scripts\activate  # Windows

# Установить зависимости
pip install -r requirements.txt

# Настроить БД (PostgreSQL должен быть запущен)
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

### Пациенты
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/patients` | Список пациентов |
| GET | `/api/patients/{id}` | Карточка пациента |
| POST | `/api/patients` | Создать пациента |
| PUT | `/api/patients/{id}` | Обновить пациента |

### Направления
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/orders` | Список направлений |
| GET | `/api/orders/{id}` | Детали направления |
| POST | `/api/orders` | Создать направление |
| PUT | `/api/orders/{id}/status` | Обновить статус |

### Заключения
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/reports` | Список заключений |
| POST | `/api/reports` | Создать черновик |
| PUT | `/api/reports/{id}` | Редактировать |
| POST | `/api/reports/{id}/sign` | Подписать (ЭЦП-ready) |
| POST | `/api/reports/{id}/issue` | Выдать |

### Справочники
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/refs/services` | Тарифы (услуги) |
| GET | `/api/refs/devices` | Аппараты |
| GET | `/api/refs/icd10` | Диагнозы ICD-10 |
| GET | `/api/refs/protocol-templates` | Протокольные шаблоны |

### Расписание
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/schedule/slots` | Слоты записи |
| POST | `/api/schedule/appointments` | Записать на слот |
| DELETE | `/api/schedule/appointments/{id}` | Отменить запись |

### Worklist (технолог)
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/worklist` | Список на выполнение |
| POST | `/api/worklist/{id}/arrived` | Прибыл |
| POST | `/api/worklist/{id}/in-progress` | Начать |
| POST | `/api/worklist/{id}/qc` | QC контроль |

### Статистика
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/stats/dashboard` | Дашборд |
| GET | `/api/stats/turnaround` | TAT анализ |

### Администрирование
| Method | Path | Описание |
|--------|------|----------|
| GET | `/api/admin/users` | Пользователи |
| POST | `/api/admin/users` | Создать пользователя |
| PUT | `/api/admin/users/{id}` | Обновить пользователя |
| GET | `/api/admin/audit` | Аудит-лог |

## Роли и права доступа (RBAC)

| Роль | Обозначение | Доступ |
|------|-------------|--------|
| Регистратор | REGISTRAR | Пациенты, направления, расписание |
| Технолог | TECHNOLOGIST | Worklist, QC, снимки |
| Радиолог | RADIOLOGIST | Заключения, подпись |
| Заведующий | HEAD | Статистика, администрирование |
| Направитель | REFERRER | Внешний доступ (запросы) |
| Администратор | ADMIN | Полный доступ |

## Документация

Подробная документация проекта:

- `docs/IMPLEMENTATION.md` — Отчет о реализации
- `docs/ARCHITECTURE.md` — Архитектурное описание
- `docs/API.md` — API документация
- `docs/DEPLOYMENT.md` — Инструкция по деплою
- `docs/EPIC-MVP.md` — Техническое задание (EPIC)

## Реализованные модули

- [x] **Регистратура** — Картотека пациентов с ИИН, направления
- [x] **Тарификация** — Единый перечень услуг (ГОБМП/ОСМС/Платно)
- [x] **Протоколирование** — Заключения радиологов
- [x] **Контроль качества** — QC перед описанием
- [x] **Расписание** — Календарь записи на аппараты
- [x] **Worklist** — Лента работы для технолога
- [x] **Статистика** — Дашборд и TAT-анализ
- [x] **Администрирование** — Пользователи, аудит
- [x] **DICOM** — Интеграция с Orthanc
- [x] **ЭЦП-ready** — Хеширование заключений
- [x] **Темная тема** — Переключатель light/dark

## Лицензия

MIT License — для образовательных и демонстрационных целей.
