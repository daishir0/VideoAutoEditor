from sqlalchemy.orm import Session
from ..models.file import MediaFile
from ..schemas.file import MediaFileCreate, MediaFileUpdate, ScanStats
from ..utils.media_scanner import MediaScanner
from datetime import datetime, timedelta
from typing import Optional, Tuple


class FileService:
    @staticmethod
    def scan_and_save(db: Session, folders: list[str], date_from: Optional[datetime] = None, date_to: Optional[datetime] = None) -> Tuple[list[MediaFile], ScanStats]:
        """Scan folders and save media files to database with optional date filtering"""
        # Clear existing data
        db.query(MediaFile).delete()
        db.commit()

        # Scan folders
        media_files_data = MediaScanner.scan_folders(folders)

        # Apply date filter if specified
        if date_from or date_to:
            filtered_data = []
            for data in media_files_data:
                capture_time = data['capture_time']

                # Check if within date range
                if date_from and capture_time < date_from:
                    continue
                if date_to and capture_time > date_to:
                    continue

                filtered_data.append(data)
            media_files_data = filtered_data

        # Calculate statistics
        stats = FileService._calculate_stats(media_files_data)

        # Save to database
        media_files = []
        for data in media_files_data:
            media_file = MediaFile(**data)
            db.add(media_file)
            media_files.append(media_file)

        db.commit()

        for media_file in media_files:
            db.refresh(media_file)

        return media_files, stats

    @staticmethod
    def _calculate_stats(media_files_data: list) -> ScanStats:
        """Calculate statistics from scanned files"""
        total_files = len(media_files_data)
        video_count = sum(1 for f in media_files_data if f['file_type'] == 'video')
        image_count = sum(1 for f in media_files_data if f['file_type'] == 'image')

        total_size = sum(f['file_size'] for f in media_files_data)
        video_size = sum(f['file_size'] for f in media_files_data if f['file_type'] == 'video')
        image_size = sum(f['file_size'] for f in media_files_data if f['file_type'] == 'image')

        date_range_start = min((f['capture_time'] for f in media_files_data), default=None)
        date_range_end = max((f['capture_time'] for f in media_files_data), default=None)

        return ScanStats(
            total_files=total_files,
            video_count=video_count,
            image_count=image_count,
            total_size=total_size,
            video_size=video_size,
            image_size=image_size,
            date_range_start=date_range_start,
            date_range_end=date_range_end
        )

    @staticmethod
    def get_all_files(db: Session) -> list[MediaFile]:
        """Get all media files sorted by capture time"""
        return db.query(MediaFile).order_by(MediaFile.capture_time).all()

    @staticmethod
    def update_file(db: Session, file_id: int, update_data: MediaFileUpdate) -> MediaFile:
        """Update a media file"""
        media_file = db.query(MediaFile).filter(MediaFile.id == file_id).first()
        if media_file:
            update_dict = update_data.dict(exclude_unset=True)
            for key, value in update_dict.items():
                setattr(media_file, key, value)
            db.commit()
            db.refresh(media_file)
        return media_file

    @staticmethod
    def apply_video_filter(db: Session, enabled: bool) -> list[MediaFile]:
        """Apply video filter to exclude photos taken during video recording"""
        if not enabled:
            # Remove filter
            db.query(MediaFile).update({"is_filtered_by_video": False})
            db.commit()
            return FileService.get_all_files(db)

        videos = db.query(MediaFile).filter(
            MediaFile.file_type == 'video',
            MediaFile.duration != None
        ).all()

        images = db.query(MediaFile).filter(MediaFile.file_type == 'image').all()

        # Mark images taken during video recording
        for image in images:
            is_filtered = False
            for video in videos:
                video_start = video.capture_time
                video_end = video_start + timedelta(seconds=video.duration)

                if video_start <= image.capture_time <= video_end:
                    is_filtered = True
                    break

            image.is_filtered_by_video = is_filtered
            if is_filtered:
                image.is_selected = False

        db.commit()
        return FileService.get_all_files(db)

    @staticmethod
    def apply_group_filter(db: Session, enabled: bool, threshold_seconds: int = 3) -> list[MediaFile]:
        """Apply group filter to select only one photo from continuous shots"""
        if not enabled:
            # Remove filter
            db.query(MediaFile).filter(MediaFile.file_type == 'image').update({
                "is_filtered_by_group": False,
                "group_id": None
            })
            db.commit()
            return FileService.get_all_files(db)

        images = db.query(MediaFile).filter(
            MediaFile.file_type == 'image'
        ).order_by(MediaFile.capture_time).all()

        if not images:
            return FileService.get_all_files(db)

        # Group images by time proximity
        group_id = 0
        current_group = [images[0]]

        for i in range(1, len(images)):
            time_diff = (images[i].capture_time - images[i-1].capture_time).total_seconds()

            if time_diff <= threshold_seconds:
                current_group.append(images[i])
            else:
                # Process current group
                if len(current_group) > 1:
                    FileService._process_image_group(current_group, group_id)
                    group_id += 1
                current_group = [images[i]]

        # Process last group
        if len(current_group) > 1:
            FileService._process_image_group(current_group, group_id)

        db.commit()
        return FileService.get_all_files(db)

    @staticmethod
    def _process_image_group(group: list[MediaFile], group_id: int):
        """Process a group of images, keeping only the first one selected"""
        for idx, image in enumerate(group):
            image.group_id = group_id
            image.is_filtered_by_group = (idx > 0)
            if idx > 0:
                image.is_selected = False
