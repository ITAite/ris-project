"""
Tests for worklist endpoints.
"""
import pytest
from datetime import date

from app.models.user import User
from app.models.order import Order
from app.models.patient import Patient
from app.models.service import Service
from app.auth.password import hash_password
from app.auth.jwt import create_access_token


@pytest.mark.asyncio
async def test_registrar_can_mark_arrived(client, test_db, monkeypatch):
    """REGISTRAR should be able to mark a scheduled order as ARRIVED (F4.2)."""
    svc = Service(
        code_gombp="WL001",
        name_ru="Тестовая услуга",
        modality="CT",
        duration_min=20,
        valid_from=date(2020, 1, 1),
    )
    test_db.add(svc)

    registrar = User(
        login="registrar_arrived",
        password_hash=hash_password("test123"),
        role="REGISTRAR",
        last_name="Регистратор",
        first_name="Тест",
        is_active=True,
    )
    test_db.add(registrar)

    patient = Patient(
        iin="900wl000001",
        last_name="Пациент",
        first_name="Тест",
        birth_date=date(1990, 1, 1),
        gender="M",
    )
    test_db.add(patient)
    await test_db.flush()

    order = Order(
        accession_number="WL-ARRIVED-001",
        patient_id=patient.id,
        service_id=svc.id,
        modality="CT",
        status="SCHEDULED",
    )
    test_db.add(order)
    await test_db.flush()

    from app.auth import jwt as jwt_module
    monkeypatch.setattr(jwt_module.settings, "SECRET_KEY", "test-secret-key-for-jwt")
    token = create_access_token(
        str(registrar.id), registrar.login, registrar.role,
        registrar.first_name, registrar.last_name
    )

    response = await client.post(
        f"/api/worklist/{order.id}/arrived",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200, response.text
    data = response.json()
    assert data["status"] == "ARRIVED"
