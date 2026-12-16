from fastapi import APIRouter, File, UploadFile, HTTPException
from typing import List

from ..core.errors import public_http_error
from ..services.file_service import (
    UploadRejected,
    file_service,
    public_file_record,
    safe_upload_name,
    upload_client_detail,
)

router = APIRouter(prefix="/api/files", tags=["files"])

_REQUEST_FAILURES = (OSError, RuntimeError, ValueError, TypeError, KeyError)


@router.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """Upload a file and get its ID and extracted text."""
    try:
        result = await file_service.save_file(file)

        # Extract text if possible
        text_content = await file_service.extract_text(result["path"], result["content_type"])
        public = public_file_record(result)
        public["extracted_text"] = text_content

        return {"success": True, "file": public}
    except UploadRejected as exc:
        raise HTTPException(status_code=400, detail=upload_client_detail(exc.code)) from exc
    except HTTPException:
        raise
    except _REQUEST_FAILURES as exc:
        raise public_http_error(500, "Request failed", exc) from exc


@router.post("/upload-multiple")
async def upload_multiple_files(files: List[UploadFile] = File(...)):
    """Upload multiple files."""
    results = []
    for file in files:
        try:
            res = await file_service.save_file(file)
            text = await file_service.extract_text(res["path"], res["content_type"])
            public = public_file_record(res)
            public["extracted_text"] = text
            results.append(public)
        except UploadRejected as exc:
            results.append({
                "filename": safe_upload_name(file.filename),
                "error": upload_client_detail(exc.code),
            })
        except _REQUEST_FAILURES:
            results.append(
                {
                    "filename": safe_upload_name(file.filename),
                    "error": "Request failed",
                }
            )

    ok = [item for item in results if "error" not in item]
    return {"success": bool(results) and len(ok) == len(results), "files": results}
