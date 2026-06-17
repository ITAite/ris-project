from uuid import UUID
from datetime import datetime, date
from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
from app.core.database import get_db
from app.auth.rbac import (
    technologist_only,
    any_authenticated,
    admin_only,
    require_roles,
    Role,
)
from app.schemas.auth import UserMe
from app.schemas.order import OrderResponse
from app.models.order import Order, OrderStatus
from app.models.appointment import Appointment
from app.models.study import Study
from app.models.unmatched_study import UnmatchedStudy
from app.models.audit_log import AuditLog
from app.services.orthanc_sync import sync_orthanc_studies
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/worklist", tags=["Worklist"])


class ResolveRequest(BaseModel):
    order_id: UUID


@router.get("", response_model=list[OrderResponse])
async def get_worklist(
    device_id: UUID = Query(None),
    status: str = Query(None),
    priority: str = Query(None),
    date_from: date = Query(None),
    date_to: date = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(any_authenticated),
):
    query = select(Order).order_by(Order.created_at.desc())

    if status:
        query = query.where(Order.status == status)

    if device_id:
        query = query.join(Appointment, Order.id == Appointment.order_id).where(
            Appointment.device_id == device_id
        )
    if priority:
        query = query.where(Order.priority == priority)
    if date_from:
        query = query.where(func.date(Order.created_at) >= date_from)
    if date_to:
        query = query.where(func.date(Order.created_at) <= date_to)

    result = await db.execute(query)
    orders = result.scalars().all()

    response = []
    for order in orders:
        response.append(OrderResponse(
            id=order.id,
            accession_number=order.accession_number,
            patient_id=order.patient_id,
            patient_name=order.patient.last_name + " " + order.patient.first_name if order.patient else None,
            service_id=order.service_id,
            service_name=order.service.name_ru if order.service else None,
            modality=order.modality,
            body_part=order.body_part,
            priority=order.priority,
            financing_type=order.financing_type,
            referring_physician_id=order.referring_physician_id,
            referring_physician_name=order.referring_physician_name,
            diagnosis_icd_id=order.diagnosis_icd_id,
            diagnosis_icd_name=order.diagnosis_icd.name_ru if order.diagnosis_icd else None,
            clinical_notes=order.clinical_notes,
            contrast_agent=order.contrast_agent,
            status=order.status,
            cancelled_reason=order.cancelled_reason,
            created_at=order.created_at,
            created_by=order.created_by,
        ))

    return response


@router.get("/unmatched")
async def get_unmatched_studies(
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(any_authenticated),
):
    """Несопоставленные студии — очередь для ручного сопоставления (ТЗ F4.5)."""
    await sync_orthanc_studies(db)

    result = await db.execute(
        select(UnmatchedStudy)
        .where(UnmatchedStudy.resolved == "N")
        .order_by(UnmatchedStudy.created_at.desc())
    )
    unmatched_studies = result.scalars().all()

    return [
        {
            "id": str(us.id),
            "study_instance_uid": us.study_instance_uid,
            "accession_number": us.accession_number,
            "orthanc_study_id": us.orthanc_study_id,
            "patient_id_dicom": us.patient_id_dicom,
            "patient_name_dicom": us.patient_name_dicom,
            "modality": us.modality,
            "study_date": us.study_date,
            "created_at": us.created_at.isoformat() if us.created_at else None,
        }
        for us in unmatched_studies
    ]


@router.post("/unmatched/{unmatched_id}/resolve")
async def resolve_unmatched_study(
    unmatched_id: UUID,
    data: ResolveRequest,
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(admin_only),
):
    """Привязать несопоставленную студию к заказу вручную (ТЗ F4.5)."""
    result = await db.execute(
        select(UnmatchedStudy).where(UnmatchedStudy.id == unmatched_id)
    )
    unmatched = result.scalar_one_or_none()
    if not unmatched:
        raise HTTPException(status_code=404, detail="Несопоставленная студия не найдена")

    if unmatched.resolved == "Y":
        raise HTTPException(status_code=409, detail="Студия уже привязана")

    order_result = await db.execute(select(Order).where(Order.id == data.order_id))
    order = order_result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Направление не найдено")

    if order.status not in (
        OrderStatus.NEW,
        OrderStatus.SCHEDULED,
        OrderStatus.ARRIVED,
        OrderStatus.IN_PROGRESS,
        OrderStatus.ACQUIRED,
    ):
        raise HTTPException(
            status_code=422,
            detail="Привязать снимки можно только к направлению до этапа описания",
        )

    order.status = OrderStatus.ACQUIRED

    study_result = await db.execute(
        select(Study).where(Study.order_id == order.id)
    )
    study = study_result.scalar_one_or_none()
    if study:
        study.study_instance_uid = unmatched.study_instance_uid
        study.orthanc_study_id = unmatched.orthanc_study_id
        study.acquired_at = datetime.utcnow()
    else:
        study = Study(
            order_id=order.id,
            study_instance_uid=unmatched.study_instance_uid,
            orthanc_study_id=unmatched.orthanc_study_id,
            acquired_at=datetime.utcnow(),
        )
        db.add(study)

    unmatched.resolved = "Y"
    unmatched.resolved_order_id = order.id

    audit = AuditLog(
        entity_type="UnmatchedStudy",
        entity_id=unmatched.id,
        action="UNMATCHED_RESOLVED",
        user_id=current_user.id,
        after_json={
            "unmatched_study_id": str(unmatched.id),
            "order_id": str(order.id),
            "study_instance_uid": unmatched.study_instance_uid,
        },
        timestamp=datetime.utcnow(),
    )
    db.add(audit)

    await db.flush()

    await ws_manager.broadcast("worklist", {
        "type": "unmatched_resolved",
        "order_id": str(order.id),
        "accession_number": order.accession_number,
        "status": order.status,
        "study_instance_uid": unmatched.study_instance_uid,
    })

    return {
        "status": "resolved",
        "order_id": str(order.id),
        "order_status": order.status,
        "study_instance_uid": unmatched.study_instance_uid,
    }


@router.post("/{order_id}/arrived")
async def mark_arrived(
    order_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(
        require_roles([Role.TECHNOLOGIST.value, Role.REGISTRAR.value, Role.ADMIN.value])
    ),
):
    """Отметка прибытия пациента (ТЗ §7: SCHEDULED → ARRIVED — Регистратор / Лаборант)."""
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Направление не найдено")

    if order.status not in [OrderStatus.SCHEDULED, OrderStatus.NEW]:
        raise HTTPException(status_code=400, detail="Неверный статус для отметки прибытия")

    old_status = order.status
    order.status = OrderStatus.ARRIVED
    await db.flush()

    # Аудит-лог смены статуса (F7.3) — явная запись, как во всех эндпоинтах.
    audit = AuditLog(
        entity_type="Order",
        entity_id=order.id,
        action="STATUS_UPDATE",
        user_id=current_user.id,
        before_json={"status": old_status.value if hasattr(old_status, "value") else old_status},
        after_json={"status": OrderStatus.ARRIVED.value},
        timestamp=datetime.utcnow(),
    )
    db.add(audit)
    await db.flush()

    await ws_manager.broadcast("worklist", {
        "type": "status_changed",
        "order_id": str(order.id),
        "accession_number": order.accession_number,
        "status": order.status.value,
    })
    return {"status": OrderStatus.ARRIVED.value, "timestamp": datetime.utcnow().isoformat()}


@router.post("/{order_id}/in-progress")
async def mark_in_progress(
    order_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(technologist_only),
):
    """Начало исследования (ТЗ §7: ARRIVED → IN_PROGRESS — Лаборант)."""
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Направление не найдено")

    if order.status not in [OrderStatus.ARRIVED, OrderStatus.SCHEDULED]:
        raise HTTPException(status_code=400, detail="Неверный статус для начала исследования")

    old_status = order.status
    order.status = OrderStatus.IN_PROGRESS
    await db.flush()

    audit = AuditLog(
        entity_type="Order",
        entity_id=order.id,
        action="STATUS_UPDATE",
        user_id=current_user.id,
        before_json={"status": old_status.value if hasattr(old_status, "value") else old_status},
        after_json={"status": OrderStatus.IN_PROGRESS.value},
        timestamp=datetime.utcnow(),
    )
    db.add(audit)
    await db.flush()

    await ws_manager.broadcast("worklist", {
        "type": "status_changed",
        "order_id": str(order.id),
        "accession_number": order.accession_number,
        "status": order.status.value,
    })
    return {"status": OrderStatus.IN_PROGRESS.value, "timestamp": datetime.utcnow().isoformat()}


@router.post("/{order_id}/qc")
async def quality_control(
    order_id: UUID,
    status: str = Query(..., pattern="^(ACCEPTED|RETAKE)$"),
    comment: str = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(technologist_only),
):
    """Контроль качества снимков (ТЗ F4.6: ACCEPTED → TO_REPORT / RETAKE → IN_PROGRESS)."""
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Направление не найдено")

    study_result = await db.execute(select(Study).where(Study.order_id == order_id))
    study = study_result.scalar_one_or_none()
    if not study:
        study = Study(order_id=order_id, technologist_id=current_user.id)
        db.add(study)

    study.qc_status = status
    study.qc_attempts = study.qc_attempts or []
    study.qc_attempts.append({
        "status": status,
        "comment": comment,
        "timestamp": datetime.utcnow().isoformat(),
        "technologist_id": str(current_user.id),
    })

    old_status = order.status
    if status == "ACCEPTED":
        order.status = OrderStatus.TO_REPORT
    elif status == "RETAKE":
        order.status = OrderStatus.IN_PROGRESS

    await db.flush()

    audit = AuditLog(
        entity_type="Study",
        entity_id=study.id,
        action="QC",
        user_id=current_user.id,
        before_json={"order_status": old_status.value if hasattr(old_status, "value") else old_status},
        after_json={
            "order_status": order.status.value,
            "qc_status": status,
            "comment": comment,
        },
        timestamp=datetime.utcnow(),
    )
    db.add(audit)
    await db.flush()

    await ws_manager.broadcast("worklist", {
        "type": "status_changed",
        "order_id": str(order.id),
        "accession_number": order.accession_number,
        "status": order.status.value,
        "qc_status": status,
    })
    return {"status": order.status.value, "qc_status": status, "timestamp": datetime.utcnow().isoformat()}
