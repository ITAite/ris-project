"""
Запуск RIS backend на встроенном PostgreSQL (pgserver).
Создаёт схему, загружает справочники, создаёт тестового админа.
Запускает uvicorn на 0.0.0.0:8000.
"""
import asyncio
import os
import sys
import tempfile
import subprocess
import time
from datetime import date, time as dtime

# Запускаем встроенный PostgreSQL
import pgserver

PG_DIR = tempfile.mkdtemp(prefix="ris_runtime_pg_")
srv = pgserver.get_server(PG_DIR)
srv.ensure_postgres_running()
PG_URI = srv.get_uri()
if PG_URI.startswith("postgresql://"):
    PG_URI = "postgresql+asyncpg://" + PG_URI[len("postgresql://"):]

# Переопределяем DATABASE_URL
os.environ["DATABASE_URL"] = PG_URI

# Импортируем app и создаём схему + тестовые данные
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import NullPool

from app.core.database import Base
from app.auth.password import hash_password
from app.models.user import User
from app.models.organization import Organization
from app.models.service import Service
from app.models.device import Device
from app.models.diagnosis_icd import DiagnosisICD
from app.models.protocol_template import ProtocolTemplate


async def setup_db():
    engine = create_async_engine(PG_URI, echo=False, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with SessionLocal() as session:
        # Organization
        org = Organization(
            name_ru="Диагностический центр «РадиоМед»",
            name_kz="«РадиоМед» диагностикалық орталығы",
            license_number="Лицензия МЗ РК № 15009345 от 12.05.2023",
            address="г. Алматы, ул. Абая, 150",
            phone="+7 (727) 250-00-00",
        )
        session.add(org)
        await session.flush()

        # Users для всех ролей
        users_data = [
            ("admin", "ADMIN", "Администратор", "Системный"),
            ("registrar", "REGISTRAR", "Регистратор", "Анна"),
            ("technologist", "TECHNOLOGIST", "Лаборант", "Болат"),
            ("radiologist", "RADIOLOGIST", "Рентгенолог", "Гульнара"),
            ("head", "HEAD", "Заведующий", "Марат"),
            ("referrer", "REFERRER", "Направитель", "Айгерим"),
        ]
        for login, role, last, first in users_data:
            u = User(
                org_id=org.id,
                login=login,
                password_hash=hash_password("test123"),
                role=role,
                last_name=last,
                first_name=first,
                email=f"{login}@ris.kz",
                is_active=True,
                specialization="Рентгенология" if role in ("RADIOLOGIST", "HEAD") else None,
                license_number=f"LIC-{role}-001" if role in ("RADIOLOGIST", "HEAD") else None,
            )
            session.add(u)

        # Услуги (тарификатор)
        services = [
            ("010001", "КТ головного мозга", "CT", "Головной мозг", 30, 2500, 3500, 8000),
            ("010002", "КТ грудной клетки", "CT", "Грудная клетка", 20, 2200, 3000, 7000),
            ("010003", "КТ брюшной полости", "CT", "Брюшная полость", 30, 2800, 3800, 9000),
            ("010004", "КТ органов малого таза", "CT", "Малый таз", 30, 2800, 3800, 9000),
            ("020001", "МРТ головного мозга", "MR", "Головной мозг", 45, 4500, 6000, 15000),
            ("020002", "МРТ позвоночника", "MR", "Позвоночник", 45, 4800, 6500, 16000),
            ("020003", "МРТ суставов", "MR", "Суставы", 30, 4000, 5500, 13000),
            ("030001", "Рентгенография легких", "CR", "Лёгкие", 10, 600, 900, 2500),
            ("030002", "Рентгенография костей", "CR", "Кости", 10, 600, 900, 2500),
            ("040001", "УЗИ брюшной полости", "US", "Брюшная полость", 20, 1800, 2500, 5500),
            ("040002", "УЗИ щитовидной железы", "US", "Щитовидная железа", 15, 1500, 2000, 4500),
            ("050001", "Маммография", "MG", "Молочные железы", 15, 1500, 2000, 5000),
        ]
        for code, name, modality, body_part, dur, gombp, osms, paid in services:
            s = Service(
                code_gombp=code,
                code_osms=code,
                name_ru=name,
                name_kz=name + " (KZ)",
                modality=modality,
                body_part=body_part,
                duration_min=dur,
                tariff_gombp=gombp,
                tariff_osms=osms,
                tariff_paid=paid,
                is_active=True,
                version=1,
            )
            session.add(s)

        # Аппараты
        devices = [
            ("КТ Aquilion 64", "CT", "CT_AQUILION"),
            ("МРТ Signa Explorer 1.5T", "MR", "MR_SIGNA"),
            ("Рентген DigitalDiagnost", "CR", "CR_DIGITAL"),
            ("УЗИ Logiq E9", "US", "US_LOGIQ"),
            ("Маммограф Selenia Dimensions", "MG", "MG_SELENIA"),
        ]
        for name, mtype, ae in devices:
            d = Device(
                org_id=org.id,
                name=name,
                modality_type=mtype,
                ae_title=ae,
                schedule_start=dtime(8, 0),
                schedule_end=dtime(18, 0),
                working_days=[0, 1, 2, 3, 4],
                status="ACTIVE",
            )
            session.add(d)

        # ICD-10
        icd_codes = [
            ("S06.0", "Сотрясение головного мозга", "XIX"),
            ("S02.0", "Перелом свода черепа", "XIX"),
            ("J18.9", "Пневмония неуточнённая", "X"),
            ("J45.0", "Бронхиальная астма", "X"),
            ("M51.1", "Грыжа межпозвоночного диска", "XIII"),
            ("M17.0", "Гонартроз двусторонний", "XIII"),
            ("M25.5", "Боль в суставе", "XIII"),
            ("N20.0", "Камень почки", "XIV"),
            ("E04.0", "Нетоксический узловой зоб", "IV"),
            ("C50.9", "Злокачественное новообразование молочной железы", "II"),
            ("C71.9", "Злокачественное новообразование головного мозга", "II"),
            ("C22.0", "Злокачественное новообразование печени", "II"),
            ("K80.0", "Камень желчного пузыря", "XI"),
            ("I21.9", "Острый инфаркт миокарда", "IX"),
            ("I63.9", "Инфаркт мозга", "IX"),
        ]
        for code, name, chapter in icd_codes:
            icd = DiagnosisICD(
                code=code,
                name_ru=name,
                name_kz=name + " (KZ)",
                chapter=chapter,
            )
            session.add(icd)

        # Шаблоны протоколов
        templates = [
            ("КТ головного мозга — стандарт", "CT", "Головной мозг", [
                {"field_key": "ventricles", "label_ru": "Размер желудочков", "type": "text"},
                {"field_key": "midline", "label_ru": "Смещение срединных структур (мм)", "type": "number", "unit": "мм"},
                {"field_key": "subarachnoid", "label_ru": "Субарахноидальное пространство", "type": "text"},
                {"field_key": "pathology", "label_ru": "Очаговая патология", "type": "textarea"},
            ]),
            ("КТ грудной клетки — стандарт", "CT", "Грудная клетка", [
                {"field_key": "lung_fields", "label_ru": "Лёгочные поля", "type": "textarea"},
                {"field_key": "pleura", "label_ru": "Плевральные синусы", "type": "text"},
                {"field_key": "mediastinum", "label_ru": "Средостение", "type": "text"},
                {"field_key": "lymph_nodes", "label_ru": "Лимфоузлы", "type": "text"},
            ]),
            ("МРТ головного мозга — стандарт", "MR", "Головной мозг", [
                {"field_key": "t1", "label_ru": "T1 взвешенные изображения", "type": "textarea"},
                {"field_key": "t2", "label_ru": "T2 взвешенные изображения", "type": "textarea"},
                {"field_key": "flair", "label_ru": "FLAIR", "type": "textarea"},
                {"field_key": "dw1", "label_ru": "Диффузия (DWI)", "type": "text"},
            ]),
            ("Рентгенография легких — стандарт", "CR", "Лёгкие", [
                {"field_key": "lung-pattern", "label_ru": "Лёгочный рисунок", "type": "select", "options": ["Не изменён", "Усилен", "Ослаблен", "Деформирован"]},
                {"field_key": "sinuses", "label_ru": "Синусы", "type": "select", "options": ["Свободны", "Затемнены", "Уплощены"]},
                {"field_key": "diaphragm", "label_ru": "Диафрагма", "type": "text"},
                {"field_key": "heart-shadow", "label_ru": "Тень сердца", "type": "text"},
            ]),
        ]
        for name, mod, body, fields in templates:
            tpl = ProtocolTemplate(
                name_ru=name,
                name_kz=name + " (KZ)",
                modality=mod,
                body_part=body,
                fields_schema=fields,
                is_active=True,
                version="1",
            )
            session.add(tpl)

        await session.commit()
    await engine.dispose()
    print(f"✓ DB setup complete. PG_URI={PG_URI}")
    return PG_URI


if __name__ == "__main__":
    # Записываем URI в файл для использования в uvicorn окружении
    uri = asyncio.run(setup_db())
    with open("/tmp/ris_pg_uri.txt", "w") as f:
        f.write(uri)

    # Запускаем uvicorn с нужным DATABASE_URL
    env = os.environ.copy()
    env["DATABASE_URL"] = uri
    cmd = [
        sys.executable, "-m", "uvicorn", "app.main:app",
        "--host", "0.0.0.0", "--port", "8000", "--reload",
    ]
    print(f"Starting uvicorn: {' '.join(cmd)}")
    proc = subprocess.Popen(cmd, env=env, cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    try:
        proc.wait()
    except KeyboardInterrupt:
        proc.terminate()
        proc.wait()
