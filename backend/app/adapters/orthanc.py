import httpx
from uuid import UUID
from datetime import datetime
from app.core.config import get_settings

settings = get_settings()


class OrthancAdapter:
    """Изолированный адаптер для работы с Orthanc DICOM server.

    Никогда не вызывать Orthanc REST напрямую из бизнес-логики.
    Только через этот адаптер.
    """

    def __init__(self):
        self.base_url = settings.ORTHANC_URL
        self.external_url = settings.ORTHANC_EXTERNAL_URL
        self.auth = (settings.ORTHANC_USER, settings.ORTHANC_PASSWORD)

    async def _request(self, method: str, path: str, **kwargs) -> httpx.Response:
        async with httpx.AsyncClient(timeout=30.0) as client:
            return await client.request(
                method,
                f"{self.base_url}{path}",
                auth=self.auth,
                **kwargs,
            )

    async def publish_mwl(
        self,
        accession_number: str,
        patient_name: str,
        patient_id: str,
        patient_birth_date: str,
        patient_sex: str,
        study_instance_uid: str,
        modality: str,
        ae_title: str,
        scheduled_date: str,
        scheduled_time: str,
        procedure_description: str,
    ) -> dict:
        """Создать MWL запись в Orthanc при переходе заказа в SCHEDULED.

        DICOM теги по ТЗ раздел 8.1:
        (0010,0010) PatientName
        (0010,0020) PatientID (ИИН)
        (0010,0030) PatientBirthDate (YYYYMMDD)
        (0010,0040) PatientSex (M/F/O)
        (0008,0050) AccessionNumber
        (0020,000D) StudyInstanceUID
        (0008,0060) Modality
        (0040,0001) ScheduledStationAETitle
        (0040,0002) ScheduledProcedureStepDate
        (0040,0003) ScheduledProcedureStepTime
        (0032,1060) RequestedProcedureDescription
        """
        mwl_entry = {
            "0010,0010": {"vr": "PN", "Value": [{"Alphabetic": patient_name}]},
            "0010,0020": {"vr": "LO", "Value": [patient_id]},
            "0010,0030": {"vr": "DA", "Value": [patient_birth_date]},
            "0010,0040": {"vr": "CS", "Value": [patient_sex]},
            "0008,0050": {"vr": "SH", "Value": [accession_number]},
            "0020,000D": {"vr": "UI", "Value": [study_instance_uid]},
            "0008,0060": {"vr": "CS", "Value": [modality]},
            "0040,0001": {"vr": "AE", "Value": [ae_title]},
            "0040,0002": {"vr": "DA", "Value": [scheduled_date]},
            "0040,0003": {"vr": "TM", "Value": [scheduled_time]},
            "0032,1060": {"vr": "LO", "Value": [procedure_description]},
        }

        resp = await self._request(
            "POST",
            "/modalities/worklist",
            json=mwl_entry,
        )
        resp.raise_for_status()
        return resp.json()

    async def get_study(self, study_instance_uid: str) -> dict:
        """Получить информацию об исследовании из Orthanc по StudyInstanceUID."""
        resp = await self._request("GET", f"/studies/{study_instance_uid}")
        resp.raise_for_status()
        return resp.json()

    async def study_exists(self, study_instance_uid: str) -> bool:
        """Проверить, что исследование с данным StudyInstanceUID есть в Orthanc."""
        resp = await self._request(
            "POST",
            "/tools/find",
            json={
                "Level": "Study",
                "Query": {"StudyInstanceUID": study_instance_uid},
            },
        )
        resp.raise_for_status()
        return len(resp.json()) > 0

    async def get_viewer_url(self, study_instance_uid: str) -> str:
        """Ссылка на Stone Web Viewer для просмотра снимков (браузерный URL)."""
        return f"{self.external_url}/stone-webviewer/index.html?study={study_instance_uid}"

    async def list_new_studies(self, since: datetime) -> list[dict]:
        """Для поллинга — список студий новее since.

        Используется как запасной вариант вместо webhook.
        """
        resp = await self._request("GET", "/changes", params={
            "since": int(since.timestamp()),
            "limit": 100,
            "change-type": "NEW_SERIES",
        })
        resp.raise_for_status()
        changes = resp.json().get("Changes", [])

        studies = []
        for change in changes:
            if change.get("ChangeType") == "NEW_SERIES":
                series_id = change.get("ID")
                try:
                    study_resp = await self._request("GET", f"/series/{series_id}")
                    study_data = study_resp.json()
                    studies.append({
                        "orthanc_series_id": series_id,
                        "study_instance_uid": study_data.get("MainDicomTags", {}).get("StudyInstanceUID", ""),
                        "accession_number": study_data.get("MainDicomTags", {}).get("AccessionNumber", ""),
                    })
                except Exception:
                    continue

        return studies

    async def verify_connection(self) -> bool:
        """Проверить доступность Orthanc."""
        try:
            resp = await self._request("GET", "/system")
            return resp.status_code == 200
        except Exception:
            return False


orthanc_adapter = OrthancAdapter()
