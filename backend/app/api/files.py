from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List
from ..core.database import get_db
from ..schemas import file as schemas
from ..services.file_service import FileService
from ..services.export_service import ExportService

router = APIRouter()


@router.post("/scan", response_model=schemas.ScanResponse)
def scan_folders(request: schemas.ScanRequest, db: Session = Depends(get_db)):
    """Scan folders and return media files with statistics"""
    try:
        files, stats = FileService.scan_and_save(db, request.folders, request.date_from, request.date_to)
        return {
            "files": files,
            "stats": stats
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/files", response_model=List[schemas.MediaFile])
def get_files(db: Session = Depends(get_db)):
    """Get all media files"""
    return FileService.get_all_files(db)


@router.patch("/files/{file_id}", response_model=schemas.MediaFile)
def update_file(file_id: int, update_data: schemas.MediaFileUpdate, db: Session = Depends(get_db)):
    """Update a media file"""
    file = FileService.update_file(db, file_id, update_data)
    if not file:
        raise HTTPException(status_code=404, detail="File not found")
    return file


@router.post("/filters/apply", response_model=List[schemas.MediaFile])
def apply_filters(request: schemas.FilterRequest, db: Session = Depends(get_db)):
    """Apply filters to media files"""
    try:
        # Apply video filter
        if request.video_filter:
            FileService.apply_video_filter(db, True)
        else:
            FileService.apply_video_filter(db, False)

        # Apply group filter
        if request.group_filter:
            FileService.apply_group_filter(db, True, request.group_threshold)
        else:
            FileService.apply_group_filter(db, False, request.group_threshold)

        return FileService.get_all_files(db)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/export")
def export_files(request: schemas.ExportRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Export selected files"""
    try:
        # Run export in background with file order from frontend
        background_tasks.add_task(ExportService.export_files, db, request.export_path, request.file_ids)
        return {"message": "Export started"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/export/status", response_model=schemas.ExportStatus)
def get_export_status():
    """Get export progress"""
    return ExportService.get_status()


@router.post("/project/save")
def save_project(request: schemas.ProjectSaveRequest):
    """Save project to JSON file"""
    try:
        import json
        from pathlib import Path

        file_path = Path(request.file_path)
        file_path.parent.mkdir(parents=True, exist_ok=True)

        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(request.project_data, f, ensure_ascii=False, indent=2)

        return {"message": "Project saved successfully", "file_path": str(file_path)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/project/load")
def load_project(request: schemas.ProjectLoadRequest):
    """Load project from JSON file"""
    try:
        import json
        from pathlib import Path

        file_path = Path(request.file_path)

        if not file_path.exists():
            raise HTTPException(status_code=404, detail="Project file not found")

        with open(file_path, 'r', encoding='utf-8') as f:
            project_data = json.load(f)

        return project_data
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON file: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
