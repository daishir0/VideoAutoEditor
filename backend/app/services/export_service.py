import shutil
import ffmpeg
from pathlib import Path
from sqlalchemy.orm import Session
from ..models.file import MediaFile


class ExportStatus:
    def __init__(self):
        self.status = "idle"
        self.progress = 0
        self.total = 0
        self.current_file = None

    def to_dict(self):
        return {
            "status": self.status,
            "progress": self.progress,
            "total": self.total,
            "current_file": self.current_file
        }


export_status = ExportStatus()


class ExportService:
    @staticmethod
    def export_files(db: Session, export_path: str, file_ids: list[int]) -> dict:
        """Export selected files to export path with sequential numbering in the order specified"""
        global export_status

        export_status.status = "running"
        export_status.progress = 0
        export_status.current_file = None

        try:
            # Get files in the order specified by file_ids
            # Only include selected files
            selected_files = []
            for file_id in file_ids:
                media_file = db.query(MediaFile).filter(
                    MediaFile.id == file_id,
                    MediaFile.is_selected == True
                ).first()
                if media_file:
                    selected_files.append(media_file)

            export_status.total = len(selected_files)

            if not selected_files:
                export_status.status = "completed"
                return {"message": "No files selected", "count": 0}

            # Create export directory
            export_dir = Path(export_path)
            export_dir.mkdir(parents=True, exist_ok=True)

            # Export files in the order provided
            for idx, media_file in enumerate(selected_files, start=1):
                export_status.progress = idx
                export_status.current_file = Path(media_file.file_path).name

                # Determine file extension
                source_path = Path(media_file.file_path)
                ext = source_path.suffix

                # Generate sequential filename
                output_filename = f"{idx:08d}{ext}"
                output_path = export_dir / output_filename

                if media_file.file_type == 'video' and media_file.trim_start is not None and media_file.trim_end is not None:
                    # Trim video using ffmpeg
                    ExportService._trim_video(
                        str(source_path),
                        str(output_path),
                        media_file.trim_start,
                        media_file.trim_end
                    )
                else:
                    # Copy file
                    shutil.copy2(str(source_path), str(output_path))

            export_status.status = "completed"
            export_status.current_file = None

            return {"message": "Export completed", "count": len(selected_files)}

        except Exception as e:
            export_status.status = "error"
            export_status.current_file = str(e)
            raise e

    @staticmethod
    def _trim_video(input_path: str, output_path: str, start_time: float, end_time: float):
        """Trim video using ffmpeg without re-encoding"""
        try:
            duration = end_time - start_time
            (
                ffmpeg
                .input(input_path, ss=start_time, t=duration)
                .output(output_path, codec='copy', avoid_negative_ts='make_zero')
                .overwrite_output()
                .run(capture_stdout=True, capture_stderr=True)
            )
        except ffmpeg.Error as e:
            print(f"FFmpeg error: {e.stderr.decode()}")
            raise e

    @staticmethod
    def get_status() -> dict:
        """Get current export status"""
        return export_status.to_dict()
