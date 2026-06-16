from fastapi import APIRouter, HTTPException
from app.adapters.orthanc import orthanc_adapter

router = APIRouter(prefix="/dicom", tags=["DICOM"])


@router.get("/viewer-url/{study_instance_uid}")
async def get_viewer_url(study_instance_uid: str):
    if not await orthanc_adapter.verify_connection():
        raise HTTPException(status_code=503, detail="Orthanc недоступен")

    if not await orthanc_adapter.study_exists(study_instance_uid):
        raise HTTPException(status_code=404, detail="Снимки не найдены в PACS")

    url = await orthanc_adapter.get_viewer_url(study_instance_uid)
    return {"url": url}