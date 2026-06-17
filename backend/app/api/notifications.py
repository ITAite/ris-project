from datetime import timedelta
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.auth.jwt import get_current_user
from app.schemas.auth import UserMe
from app.models.audit_log import AuditLog
from app.models.order import Order
from app.core.utils import utc_now

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("/cito")
async def get_cito_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: UserMe = Depends(get_current_user),
):
    """Временная замена WebSocket: список CITO-уведомлений за 7 дней."""
    seven_days_ago = utc_now() - timedelta(days=7)

    query = (
        select(AuditLog)
        .where(
            AuditLog.action == "CITO_NOTIFICATION",
            AuditLog.timestamp >= seven_days_ago,
        )
        .order_by(AuditLog.timestamp.desc())
    )

    if current_user.role == "REFERRER":
        result = await db.execute(
            select(Order).where(Order.referring_physician_id == current_user.id)
        )
        my_order_ids = [str(o.id) for o in result.scalars().all()]
        if not my_order_ids:
            return []
        cito_results = await db.execute(query)
        all_logs = cito_results.scalars().all()
        result_list = []
        for log in all_logs:
            if log.after_json and log.after_json.get("order_id") in my_order_ids:
                result_list.append({
                    "id": log.id,
                    "entity_id": str(log.entity_id) if log.entity_id else None,
                    "timestamp": log.timestamp.isoformat() if log.timestamp else None,
                    "details": log.after_json,
                })
        return result_list

    result = await db.execute(query)
    return [
        {
            "id": log.id,
            "entity_id": str(log.entity_id) if log.entity_id else None,
            "timestamp": log.timestamp.isoformat() if log.timestamp else None,
            "details": log.after_json,
        }
        for log in result.scalars().all()
    ]
