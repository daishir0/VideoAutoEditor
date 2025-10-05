from sqlalchemy import Column, Integer, String, DateTime, Float, Boolean, JSON
from sqlalchemy.sql import func
from ..core.database import Base


class MediaFile(Base):
    __tablename__ = "media_files"

    id = Column(Integer, primary_key=True, index=True)
    file_path = Column(String, unique=True, index=True, nullable=False)
    file_type = Column(String, nullable=False)  # 'video' or 'image'
    file_size = Column(Integer, nullable=False)
    capture_time = Column(DateTime, nullable=False)

    # Video specific fields
    duration = Column(Float, nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    codec = Column(String, nullable=True)
    fps = Column(Float, nullable=True)

    # EXIF data for images
    exif_data = Column(JSON, nullable=True)

    # Selection and filtering
    is_selected = Column(Boolean, default=True)
    is_filtered_by_video = Column(Boolean, default=False)
    is_filtered_by_group = Column(Boolean, default=False)
    group_id = Column(Integer, nullable=True)

    # Trimming for videos
    trim_start = Column(Float, nullable=True)
    trim_end = Column(Float, nullable=True)

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
