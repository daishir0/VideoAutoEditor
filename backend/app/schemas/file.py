from pydantic import BaseModel
from datetime import datetime
from typing import Optional, Dict, Any


class MediaFileBase(BaseModel):
    file_path: str
    file_type: str
    file_size: int
    capture_time: datetime
    duration: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None
    codec: Optional[str] = None
    fps: Optional[float] = None
    exif_data: Optional[Dict[str, Any]] = None


class MediaFileCreate(MediaFileBase):
    pass


class MediaFileUpdate(BaseModel):
    is_selected: Optional[bool] = None
    trim_start: Optional[float] = None
    trim_end: Optional[float] = None


class MediaFile(MediaFileBase):
    id: int
    is_selected: bool
    is_filtered_by_video: bool
    is_filtered_by_group: bool
    group_id: Optional[int] = None
    trim_start: Optional[float] = None
    trim_end: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ScanRequest(BaseModel):
    folders: list[str]
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None


class FilterRequest(BaseModel):
    video_filter: bool = False
    group_filter: bool = False
    group_threshold: int = 10  # seconds


class ExportRequest(BaseModel):
    export_path: str
    file_ids: list[int]  # Order of file IDs as displayed in the UI


class ExportStatus(BaseModel):
    status: str
    progress: int
    total: int
    current_file: Optional[str] = None


class ScanStats(BaseModel):
    total_files: int
    video_count: int
    image_count: int
    total_size: int
    video_size: int
    image_size: int
    date_range_start: Optional[datetime] = None
    date_range_end: Optional[datetime] = None


class ScanResponse(BaseModel):
    files: list[MediaFile]
    stats: ScanStats


class ProjectSaveRequest(BaseModel):
    file_path: str
    project_data: dict  # JSON data to save


class ProjectLoadRequest(BaseModel):
    file_path: str
