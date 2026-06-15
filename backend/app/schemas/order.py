from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field


class OrderCreate(BaseModel):
    patient_id: UUID
    service_id: UUID
    modality: str = Field(..., max_length=10)
    body_part: str | None = Field(None, max_length=100)
    priority: str = Field(default="ROUTINE", pattern="^(ROUTINE|URGENT|CITO)$")
    financing_type: str = Field(default="PAID", pattern="^(GOMBP|OSMS|PAID)$")
    referring_physician_id: UUID | None = None
    referring_physician_name: str | None = None
    diagnosis_icd_id: UUID | None = None
    clinical_notes: str | None = None
    contrast_agent: bool = False


class OrderStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(NEW|SCHEDULED|ARRIVED|IN_PROGRESS|ACQUIRED|TO_REPORT|REPORTING|SIGNED|ISSUED|CANCELLED)$")
    reason: str | None = None


class OrderResponse(BaseModel):
    id: UUID
    accession_number: str
    patient_id: UUID
    patient_name: str | None = None
    service_id: UUID
    service_name: str | None = None
    modality: str
    body_part: str | None = None
    priority: str
    financing_type: str
    referring_physician_id: UUID | None = None
    referring_physician_name: str | None = None
    diagnosis_icd_id: UUID | None = None
    diagnosis_icd_name: str | None = None
    clinical_notes: str | None = None
    contrast_agent: bool
    status: str
    cancelled_reason: str | None = None
    created_at: datetime
    created_by: UUID | None = None

    class Config:
        from_attributes = True
