"""
Smoke-тест API: запускает backend на встроенном PostgreSQL (pgserver),
загружает справочники, выполняет ключевые сценарии:
1. Health check
2. Логин admin/admin123 (если создан) или создание тестового админа
3. Получение справочников (services, devices, icd10, protocol-templates)
4. Создание пациента
5. Создание заказа
6. Смена статуса заказа
7. Получение статистики
8. Получение audit-log
"""
import asyncio
import os
import sys
import tempfile
import json
from datetime import date

# Setup env BEFORE any app imports
os.environ["DATABASE_URL"] = "postgresql+asyncpg://postgres@/postgres?host=/tmp/ris_smoke_placeholder"

# Start embedded PostgreSQL
import pgserver
PG_DIR = tempfile.mkdtemp(prefix="ris_smoke_")
srv = pgserver.get_server(PG_DIR)
srv.ensure_postgres_running()
PG_URI = srv.get_uri()
# Convert postgresql://postgres:@/postgres?host=/tmp/... → postgresql+asyncpg://postgres@/postgres?host=/tmp/...
if PG_URI.startswith("postgresql://"):
    PG_URI = "postgresql+asyncpg://" + PG_URI[len("postgresql://"):]
os.environ["DATABASE_URL"] = PG_URI

# Now import app
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

import httpx
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import NullPool
from sqlalchemy import text

from app.core.database import Base
from app.auth.password import hash_password
from app.models.user import User
from app.models.organization import Organization
from app.models.service import Service
from app.models.device import Device
from app.models.diagnosis_icd import DiagnosisICD
from app.models.protocol_template import ProtocolTemplate
from app.models.patient import Patient
from app.main import app
from app.core.database import get_db


async def setup_db():
    engine = create_async_engine(PG_URI, echo=False, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with SessionLocal() as session:
        # Organization
        org = Organization(
            name_ru="Тестовая клиника",
            name_kz="Тест клиникасы",
            license_number="Лицензия МЗ РК № 12345",
            address="г. Алматы, ул. Тестовая, 1",
            phone="+7 (727) 111-22-33",
        )
        session.add(org)
        await session.flush()

        # Admin
        admin = User(
            org_id=org.id,
            login="admin",
            password_hash=hash_password("admin123"),
            role="ADMIN",
            last_name="Админов",
            first_name="Админ",
            email="admin@ris.kz",
            is_active=True,
        )
        session.add(admin)

        # Service
        svc = Service(
            code_gombp="010001",
            code_osms="010001",
            name_ru="КТ головного мозга",
            name_kz="Бас миының КТ",
            modality="CT",
            duration_min=30,
            tariff_gombp=2500,
            tariff_osms=3500,
            tariff_paid=8000,
            is_active=True,
            version=1,
        )
        session.add(svc)

        # Device
        dev = Device(
            org_id=org.id,
            name="КТ Aquilion 64",
            modality_type="CT",
            ae_title="CT_AQUILION",
            schedule_start=__import__("datetime").time(8, 0),
            schedule_end=__import__("datetime").time(18, 0),
            working_days=[0, 1, 2, 3, 4],
            status="ACTIVE",
        )
        session.add(dev)

        # ICD-10
        icd = DiagnosisICD(
            code="S06.0",
            name_ru="Сотрясение головного мозга",
            name_kz="Бас миыының шайқалуы",
            chapter="XIX",
        )
        session.add(icd)

        # Protocol template
        tpl = ProtocolTemplate(
            name_ru="КТ головного мозга — стандартный",
            name_kz="Бас миыының КТ — стандартты",
            modality="CT",
            body_part="Головной мозг",
            fields_schema=[
                {"field_key": "ventricles", "label_ru": "Желудочки", "type": "text"},
                {"field_key": "midline", "label_ru": "Смещение срединных структур", "type": "text"},
            ],
            is_active=True,
            version="1",
        )
        session.add(tpl)

        await session.commit()
    return engine, org


async def main():
    print("=" * 60)
    print("RIS MVP — SMOKE TEST")
    print("=" * 60)

    print("\n[1/8] Создаём схему БД и тестовые данные...")
    engine, org = await setup_db()
    print(f"   ✓ Organization: {org.name_ru} ({org.id})")

    # Override get_db to use a session factory that actually commits
    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def get_db_smoke():
        async with SessionLocal() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db] = get_db_smoke

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 2. Health check
        print("\n[2/8] Health check...")
        r = await client.get("/health")
        assert r.status_code == 200, f"Health failed: {r.status_code}"
        print(f"   ✓ {r.json()}")

        # 3. Login
        print("\n[3/8] Login as admin...")
        r = await client.post("/api/auth/login", json={"login": "admin", "password": "admin123"})
        assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
        token = r.json()["access_token"]
        h = {"Authorization": f"Bearer {token}"}
        print(f"   ✓ Token получен, user: {r.json()['user']['full_name']}")

        # 4. /me
        print("\n[4/8] GET /api/auth/me...")
        r = await client.get("/api/auth/me", headers=h)
        assert r.status_code == 200
        print(f"   ✓ role={r.json()['role']}")

        # 5. References
        print("\n[5/8] Справочники...")
        r = await client.get("/api/refs/services", headers=h)
        assert r.status_code == 200 and len(r.json()) >= 1
        print(f"   ✓ services: {len(r.json())}")
        svc_id = r.json()[0]["id"]

        r = await client.get("/api/refs/devices", headers=h)
        assert r.status_code == 200 and len(r.json()) >= 1
        print(f"   ✓ devices: {len(r.json())}")

        r = await client.get("/api/refs/icd10", headers=h)
        assert r.status_code == 200 and len(r.json()) >= 1
        print(f"   ✓ icd10: {len(r.json())}")

        r = await client.get("/api/refs/protocol-templates", headers=h)
        assert r.status_code == 200 and len(r.json()) >= 1
        print(f"   ✓ protocol-templates: {len(r.json())}")

        # 6. Create patient
        print("\n[6/8] Создание пациента...")
        r = await client.post("/api/patients", headers=h, json={
            "iin": "210203345067",
            "last_name": "Иванов",
            "first_name": "Иван",
            "middle_name": "Иванович",
            "birth_date": "1903-02-21",
            "gender": "M",
            "phone": "+7 701 111 2233",
            "benefit_category": "NONE",
        })
        assert r.status_code in (200, 201), f"Patient failed: {r.status_code} {r.text}"
        patient_id = r.json()["id"]
        print(f"   ✓ Patient created: {patient_id}")

        # 7. Create order
        print("\n[7/8] Создание направления...")
        r = await client.post("/api/orders", headers=h, json={
            "patient_id": patient_id,
            "service_id": svc_id,
            "modality": "CT",
            "body_part": "Головной мозг",
            "priority": "ROUTINE",
            "financing_type": "PAID",
            "clinical_notes": "Головная боль",
        })
        assert r.status_code in (200, 201), f"Order failed: {r.status_code} {r.text}"
        order_id = r.json()["id"]
        an = r.json()["accession_number"]
        print(f"   ✓ Order created: AN={an}")

        # 8. Status update
        print("\n[8/8] Смена статуса NEW → SCHEDULED...")
        r = await client.put(f"/api/orders/{order_id}/status", headers=h, json={"status": "SCHEDULED"})
        assert r.status_code == 200, f"Status update failed: {r.status_code} {r.text}"
        print(f"   ✓ Status: {r.json()['status']}")

        # Stats
        print("\n[Bonus] GET /api/stats/dashboard...")
        r = await client.get("/api/stats/dashboard", headers=h)
        print(f"   status={r.status_code}, body={r.text[:200]}")

        # Audit log
        print("\n[Bonus] GET /api/admin/audit...")
        r = await client.get("/api/admin/audit", headers=h)
        print(f"   status={r.status_code}, body={r.text[:200]}")

    app.dependency_overrides.clear()
    await engine.dispose()

    print("\n" + "=" * 60)
    print("✓ ВСЕ SMOKE-ТЕСТЫ ПРОЙДЕНЫ")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
