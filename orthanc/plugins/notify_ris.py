import json
import urllib.request
import urllib.error


ORTHANC_URL = "http://backend:8000"
WEBHOOK_SECRET = "ris-orthanc-webhook-secret"


def OnStoredInstance(dicom, instanceId):
    """Called by Orthanc when a new DICOM instance is stored."""
    try:
        study_uid = dicom.get("0020,000D", "")
        accession = dicom.get("0008,0050", "")
        series_uid = dicom.get("0020,000E", "")
        sop_instance_uid = dicom.get("0008,0018", "")
        modality = dicom.get("0008,0060", "")
        patient_name = dicom.get("0010,0010", "")
        patient_id = dicom.get("0010,0020", "")

        if not accession and not study_uid:
            LogInfo("OnStoredInstance: no accession_number or study_uid, skipping")
            return

        payload = json.dumps({
            "study_instance_uid": study_uid,
            "accession_number": accession,
            "series_uid": series_uid,
            "sop_instance_uid": sop_instance_uid,
            "modality": modality,
            "patient_name": patient_name,
            "patient_id": patient_id,
            "orthanc_instance_id": instanceId,
        }).encode("utf-8")

        req = urllib.request.Request(
            f"{ORTHANC_URL}/api/webhook/orthanc/stored",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-Webhook-Secret": WEBHOOK_SECRET,
            },
            method="POST",
        )

        resp = urllib.request.urlopen(req, timeout=10)
        LogInfo(f"OnStoredInstance: notified RIS, status={resp.status}, instance={instanceId}")

    except urllib.error.URLError as e:
        LogWarning(f"OnStoredInstance: failed to notify RIS: {e}")
    except Exception as e:
        LogWarning(f"OnStoredInstance: unexpected error: {e}")
