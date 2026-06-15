#!/usr/bin/env python3
"""
Seed script for RIS MVP.
Loads ICD-10 codes, services (tariff), creates default organization and admin user.
"""
import asyncio
import json
import os
import sys

# Add parent to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.core.config import get_settings
from app.core.database import Base
from app.models.organization import Organization
from app.models.user import User
from app.models.diagnosis_icd import DiagnosisICD
from app.models.service import Service
from app.models.device import Device
from app.models.protocol_template import ProtocolTemplate
from app.auth.password import hash_password

settings = get_settings()

# Use sync engine for seeding
engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def seed():
    async with AsyncSessionLocal() as session:
        # 1. Create default organization
        result = await session.execute(
            Organization.__table__.select().limit(1)
        )
        if not result.fetchone():
            org = Organization(
                name_ru=settings.DEFAULT_ORG_NAME or "Диагностический центр",
                name_kz="Диагностикалық орталық",
                license_number="Лицензия МЗ РК № 00000",
                address="г. Алматы, пр. Назарбаева, 1",
                phone="+7 (727) 123-45-67",
            )
            session.add(org)
            await session.flush()
            print(f"Created organization: {org.name_ru}")
        else:
            print("Organization already exists, skipping")
        
        # 2. Create admin user
        result = await session.execute(
            User.__table__.select().where(User.login == "admin")
        )
        if not result.fetchone():
            admin = User(
                login="admin",
                password_hash=hash_password("admin123"),
                role="ADMIN",
                last_name="Администратор",
                first_name="Системы",
                middle_name="",
                email="admin@ris.kz",
                is_active=True,
            )
            session.add(admin)
            await session.flush()
            print("Created admin user: admin / admin123")
        else:
            print("Admin user already exists, skipping")
        
        # 3. Load ICD-10 from JSON
        icd_file = os.path.join(os.path.dirname(__file__), "..", "..", "docs", "icd10-radiology.json")
        if os.path.exists(icd_file):
            # Check if already loaded
            result = await session.execute(DiagnosisICD.__table__.select().limit(1))
            if not result.fetchone():
                with open(icd_file, "r", encoding="utf-8") as f:
                    codes = json.load(f)
                
                for code_data in codes:
                    icd = DiagnosisICD(
                        code=code_data["code"],
                        name_ru=code_data["name_ru"],
                        name_kz=code_data.get("name_kz"),
                        chapter=code_data.get("chapter"),
                        chapter_name_ru=code_data.get("chapter_name_ru"),
                        is_leaf=code_data.get("is_leaf", True),
                    )
                    session.add(icd)
                
                await session.flush()
                print(f"Loaded {len(codes)} ICD-10 codes")
            else:
                print("ICD-10 already loaded, skipping")
        else:
            print(f"ICD-10 file not found at {icd_file}, skipping")
        
        # 4. Seed services (tariff)
        result = await session.execute(Service.__table__.select().limit(1))
        if not result.fetchone():
            services_data = [
                {"code_gombp": "A06.10.001", "code_osms": "A06.10.001-О", "name_ru": "Рентгенография органов грудной клетки", "name_kz": "Кеуде қуысы мүшелерін рентгенге түсіру", "modality": "CR", "duration_min": 15, "tariff_gombp": 1800, "tariff_osms": 2100, "tariff_paid": 3500},
                {"code_gombp": "A06.20.001", "code_osms": "A06.20.001-О", "name_ru": "КТ головного мозга без контраста", "name_kz": "Бас миын КТ зерттеу", "modality": "CT", "duration_min": 20, "tariff_gombp": 8400, "tariff_osms": 9800, "tariff_paid": 18000},
                {"code_gombp": "A06.20.002", "code_osms": "A06.20.002-О", "name_ru": "КТ грудной клетки", "name_kz": "Кеуде қуысы КТ зерттеу", "modality": "CT", "duration_min": 20, "tariff_gombp": 8400, "tariff_osms": 9800, "tariff_paid": 18000},
                {"code_gombp": "A06.20.003", "code_osms": "A06.20.003-О", "name_ru": "КТ брюшной полости", "name_kz": "Іш қуысы КТ зерттеу", "modality": "CT", "duration_min": 25, "tariff_gombp": 9800, "tariff_osms": 11200, "tariff_paid": 22000},
                {"code_gombp": "A06.20.004", "code_osms": "A06.20.004-О", "name_ru": "КТ брюшной полости с контрастом", "name_kz": "Контрастпен іш қуысы КТ зерттеу", "modality": "CT", "duration_min": 35, "tariff_gombp": 13500, "tariff_osms": 15400, "tariff_paid": 30000, "contrast_agent": True},
                {"code_gombp": "A06.20.010", "code_osms": "A06.20.010-О", "name_ru": "МРТ головного мозга без контраста", "name_kz": "Бас миын МРТ зерттеу", "modality": "MR", "duration_min": 45, "tariff_gombp": 15200, "tariff_osms": 18200, "tariff_paid": 35000},
                {"code_gombp": "A06.20.011", "code_osms": "A06.20.011-О", "name_ru": "МРТ головного мозга с контрастом", "name_kz": "Контрастпен бас миын МРТ зерттеу", "modality": "MR", "duration_min": 60, "tariff_gombp": 21000, "tariff_osms": 24500, "tariff_paid": 48000, "contrast_agent": True},
                {"code_gombp": "A06.20.020", "code_osms": "A06.20.020-О", "name_ru": "МРТ позвоночника шейного отдела", "name_kz": "Мойын омыртқасы МРТ зерттеу", "modality": "MR", "duration_min": 40, "tariff_gombp": 14000, "tariff_osms": 16800, "tariff_paid": 32000},
                {"code_gombp": "A06.20.030", "code_osms": "A06.20.030-О", "name_ru": "МРТ позвоночника поясничного отдела", "name_kz": "Бел омыртқасы МРТ зерттеу", "modality": "MR", "duration_min": 40, "tariff_gombp": 14000, "tariff_osms": 16800, "tariff_paid": 32000},
                {"code_gombp": "A06.20.040", "code_osms": "A06.20.040-О", "name_ru": "МРТ коленного сустава", "name_kz": "Тізе буыны МРТ зерттеу", "modality": "MR", "duration_min": 35, "tariff_gombp": 12000, "tariff_osms": 14500, "tariff_paid": 28000},
                {"code_gombp": "A06.20.050", "code_osms": "A06.20.050-О", "name_ru": "МРТ тазобедренного сустава", "name_kz": "Жамбас-сан буыны МРТ зерттеу", "modality": "MR", "duration_min": 35, "tariff_gombp": 12000, "tariff_osms": 14500, "tariff_paid": 28000},
                {"code_gombp": "A06.20.060", "code_osms": "A06.20.060-О", "name_ru": "МРТ плечевого сустава", "name_kz": "Иық буыны МРТ зерттеу", "modality": "MR", "duration_min": 35, "tariff_gombp": 12000, "tariff_osms": 14500, "tariff_paid": 28000},
                {"code_gombp": "A06.20.070", "code_osms": "A06.20.070-О", "name_ru": "МРТ малого таза", "name_kz": "Кіші жамбас МРТ зерттеу", "modality": "MR", "duration_min": 40, "tariff_gombp": 14000, "tariff_osms": 16800, "tariff_paid": 32000},
                {"code_gombp": "A06.21.001", "code_osms": "A06.21.001-О", "name_ru": "УЗИ органов брюшной полости", "name_kz": "Іш қуысы мүшелерін УДЗ зерттеу", "modality": "US", "duration_min": 20, "tariff_gombp": 3800, "tariff_osms": 4500, "tariff_paid": 9000},
                {"code_gombp": "A06.21.002", "code_osms": "A06.21.002-О", "name_ru": "УЗИ щитовидной железы", "name_kz": "Қалқанша безін УДЗ зерттеу", "modality": "US", "duration_min": 15, "tariff_gombp": 2800, "tariff_osms": 3400, "tariff_paid": 6500},
                {"code_gombp": "A06.21.003", "code_osms": "A06.21.003-О", "name_ru": "УЗИ почек и мочевого пузыря", "name_kz": "Бүйрек пен несеп қабын УДЗ зерттеу", "modality": "US", "duration_min": 15, "tariff_gombp": 3200, "tariff_osms": 3800, "tariff_paid": 7500},
                {"code_gombp": "A06.21.004", "code_osms": "A06.21.004-О", "name_ru": "УЗИ сосудов шеи (дуплексное сканирование)", "name_kz": "Мойын қан тамырларын УДЗ зерттеу", "modality": "US", "duration_min": 25, "tariff_gombp": 5200, "tariff_osms": 6200, "tariff_paid": 12000},
                {"code_gombp": "A06.30.001", "code_osms": "A06.30.001-О", "name_ru": "Маммография обеих молочных желез", "name_kz": "Екі сүт безін маммографиялау", "modality": "MG", "duration_min": 20, "tariff_gombp": 5500, "tariff_osms": 6500, "tariff_paid": 14000},
                {"code_gombp": "A06.40.001", "code_osms": "A06.40.001-О", "name_ru": "Рентгенография черепа в 2 проекциях", "name_kz": "Бас сүйегін 2 проекцияда рентгенге түсіру", "modality": "CR", "duration_min": 15, "tariff_gombp": 2200, "tariff_osms": 2600, "tariff_paid": 5000},
                {"code_gombp": "A06.40.002", "code_osms": "A06.40.002-О", "name_ru": "Рентгенография позвоночника", "name_kz": "Омыртқаны рентгенге түсіру", "modality": "CR", "duration_min": 15, "tariff_gombp": 2400, "tariff_osms": 2800, "tariff_paid": 5500},
                {"code_gombp": "A06.40.003", "code_osms": "A06.40.003-О", "name_ru": "Рентгенография конечностей", "name_kz": "Аяқ-қолды рентгенге түсіру", "modality": "CR", "duration_min": 15, "tariff_gombp": 2000, "tariff_osms": 2400, "tariff_paid": 4500},
                {"code_gombp": "A06.50.001", "code_osms": "A06.50.001-О", "name_ru": "Флюорография", "name_kz": "Флюорография", "modality": "CR", "duration_min": 10, "tariff_gombp": 1200, "tariff_osms": 1500, "tariff_paid": 3000},
            ]
            
            for svc_data in services_data:
                svc = Service(**svc_data)
                session.add(svc)
            
            await session.flush()
            print(f"Loaded {len(services_data)} services")
        else:
            print("Services already loaded, skipping")
        
        # 5. Seed demo devices
        result = await session.execute(Device.__table__.select().limit(1))
        if not result.fetchone():
            devices_data = [
                {"name": "Siemens SOMATOM Go.All (КТ-1)", "modality_type": "CT", "ae_title": "CT1_SOMATOM", "ip_address": "192.168.1.10", "status": "ACTIVE"},
                {"name": "Philips Ingenia 3.0T (МРТ-1)", "modality_type": "MR", "ae_title": "MRI1_INGENIA", "ip_address": "192.168.1.20", "status": "ACTIVE"},
                {"name": "GE Optima MR450W (МРТ-2)", "modality_type": "MR", "ae_title": "MRI2_OPTIMA", "ip_address": "192.168.1.21", "status": "MAINTENANCE"},
                {"name": "Carestream DRX-Evolution (РГ-1)", "modality_type": "CR", "ae_title": "RG1_DRXEVOL", "ip_address": "192.168.1.30", "status": "ACTIVE"},
                {"name": "Samsung HS60 (УЗИ-1)", "modality_type": "US", "ae_title": "US1_HS60", "ip_address": "192.168.1.40", "status": "ACTIVE"},
                {"name": "Hologic Selenia (МГ-1)", "modality_type": "MG", "ae_title": "MG1_SELENIA", "ip_address": "192.168.1.50", "status": "ACTIVE"},
            ]
            
            for dev_data in devices_data:
                device = Device(**dev_data)
                session.add(device)
            
            await session.flush()
            print(f"Loaded {len(devices_data)} devices")
        else:
            print("Devices already loaded, skipping")
        
        # 6. Seed protocol templates
        result = await session.execute(ProtocolTemplate.__table__.select().limit(1))
        if not result.fetchone():
            templates_data = [
                {
                    "name_ru": "МРТ головного мозга — стандартный",
                    "name_kz": "Бас миын МРТ — стандартты",
                    "modality": "MR",
                    "body_part": "Головной мозг",
                    "fields_schema": [
                        {"field_key": "gray_matter", "label_ru": "Серое вещество", "type": "select", "options": ["Норма", "Изменено", "Атрофия"]},
                        {"field_key": "white_matter", "label_ru": "Белое вещество", "type": "select", "options": ["Норма", "Очаги демиелинизации", "Диффузные изменения", "Лейкоэнцефалопатия"]},
                        {"field_key": "ventricles", "label_ru": "Желудочковая система", "type": "select", "options": ["Норма", "Расширена", "Сужена"]},
                        {"field_key": "lesion_size", "label_ru": "Размер очагов (мм)", "type": "text", "unit": "мм"},
                        {"field_key": "contrast_enhancement", "label_ru": "Контрастное накопление", "type": "select", "options": ["Нет", "Есть", "Без контраста"]},
                    ],
                },
                {
                    "name_ru": "КТ грудной клетки — стандартный",
                    "name_kz": "Кеуде қуысы КТ — стандартты",
                    "modality": "CT",
                    "body_part": "Грудная клетка",
                    "fields_schema": [
                        {"field_key": "lungs", "label_ru": "Легкие", "type": "select", "options": ["Норма", "Инфильтрат", "Очаг", "Каверна"]},
                        {"field_key": "pleura", "label_ru": "Плевра", "type": "select", "options": ["Норма", "Выпот", "Утолщение"]},
                        {"field_key": "mediastinum", "label_ru": "Средостение", "type": "select", "options": ["Норма", "Расширено", "Узел"]},
                    ],
                },
                {
                    "name_ru": "Рентген легких — стандартный",
                    "name_kz": "Өкпені рентгенге түсіру — стандартты",
                    "modality": "CR",
                    "body_part": "Легкие",
                    "fields_schema": [
                        {"field_key": "lung_fields", "label_ru": "Легочные поля", "type": "select", "options": ["Чистые", "Усилен легочный рисунок", "Инфильтрация"]},
                        {"field_key": "roots", "label_ru": "Корни", "type": "select", "options": ["Норма", "Утолщены", "Деформированы"]},
                        {"field_key": "pleura", "label_ru": "Плевра", "type": "select", "options": ["Норма", "Спайки", "Выпот"]},
                    ],
                },
            ]
            
            for tmpl_data in templates_data:
                tmpl = ProtocolTemplate(**tmpl_data)
                session.add(tmpl)
            
            await session.flush()
            print(f"Loaded {len(templates_data)} protocol templates")
        else:
            print("Protocol templates already loaded, skipping")
        
        await session.commit()
        print("\nSeed completed successfully!")
        print("Default admin: login=admin, password=admin123")


if __name__ == "__main__":
    asyncio.run(seed())
