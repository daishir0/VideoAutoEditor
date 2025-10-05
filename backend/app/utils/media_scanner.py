import os
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any
from PIL import Image
import exifread
import json
from ..core.config import settings

# Register HEIF opener with Pillow
try:
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:
    pass


class MediaScanner:
    # 動画ファイル拡張子（一般的なフォーマットを網羅）
    VIDEO_EXTENSIONS = {
        '.mp4', '.avi', '.mov', '.mkv', '.wmv', '.flv', '.webm', '.m4v',
        '.mpeg', '.mpg', '.3gp', '.3g2', '.mts', '.m2ts', '.ts', '.vob',
        '.ogv', '.dv', '.divx', '.xvid', '.asf', '.rm', '.rmvb', '.f4v',
        '.swf', '.mxf', '.roq', '.nsv', '.amv', '.qt'
    }

    # 画像ファイル拡張子（RAW形式含む）
    IMAGE_EXTENSIONS = {
        '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif', '.webp',
        '.heic', '.heif', '.svg', '.ico', '.jfif', '.pjpeg', '.pjp',
        '.avif', '.apng', '.jpe', '.jif', '.jfi',
        # RAW formats
        '.raw', '.cr2', '.cr3', '.nef', '.arw', '.dng', '.orf', '.rw2',
        '.pef', '.srw', '.raf', '.3fr', '.erf', '.mrw', '.nrw', '.rwl'
    }

    @staticmethod
    def scan_folders(folders: list[str]) -> list[Dict[str, Any]]:
        """Recursively scan folders for media files"""
        media_files = []

        for folder in folders:
            folder_path = Path(folder)
            if not folder_path.exists():
                continue

            for file_path in folder_path.rglob('*'):
                if file_path.is_file():
                    ext = file_path.suffix.lower()
                    if ext in MediaScanner.VIDEO_EXTENSIONS:
                        media_info = MediaScanner.get_video_metadata(file_path)
                        if media_info:
                            media_files.append(media_info)
                    elif ext in MediaScanner.IMAGE_EXTENSIONS:
                        media_info = MediaScanner.get_image_metadata(file_path)
                        if media_info:
                            media_files.append(media_info)

        # Sort by capture time
        media_files.sort(key=lambda x: x['capture_time'])
        return media_files

    @staticmethod
    def get_video_metadata(file_path: Path) -> Optional[Dict[str, Any]]:
        """Extract metadata from video file"""
        try:
            import subprocess

            # Use moviepy for video metadata
            from moviepy.editor import VideoFileClip

            try:
                clip = VideoFileClip(str(file_path))
                duration = clip.duration
                width, height = clip.size
                fps = clip.fps
                clip.close()
            except Exception as e:
                # Fallback: just get basic file info
                duration = None
                width = None
                height = None
                fps = None

            # Try to extract creation time from video metadata using ffprobe
            capture_time = None
            try:
                result = subprocess.run(
                    [
                        'ffprobe',
                        '-v', 'quiet',
                        '-print_format', 'json',
                        '-show_entries', 'format_tags=creation_time',
                        str(file_path)
                    ],
                    capture_output=True,
                    text=True,
                    timeout=10
                )

                if result.returncode == 0:
                    import json
                    metadata = json.loads(result.stdout)

                    # Try to get creation_time from format tags
                    if 'format' in metadata and 'tags' in metadata['format']:
                        creation_time_str = metadata['format']['tags'].get('creation_time')
                        if creation_time_str:
                            try:
                                # Parse ISO 8601 format: 2024-01-15T14:30:45.000000Z
                                # This is in UTC time
                                utc_time = datetime.fromisoformat(creation_time_str.replace('Z', '+00:00'))
                                # Convert UTC to JST (UTC+9)
                                # Using timedelta for Windows compatibility
                                jst_offset = timedelta(hours=9)
                                capture_time = (utc_time + jst_offset).replace(tzinfo=None)
                            except Exception as parse_error:
                                print(f"Warning: Could not parse creation_time for {file_path.name}: {parse_error}")
            except FileNotFoundError:
                print(f"Warning: ffprobe not found. Install ffmpeg to extract video metadata.")
            except Exception as ffprobe_error:
                print(f"Warning: Could not extract metadata with ffprobe for {file_path.name}: {ffprobe_error}")

            # If metadata extraction failed, use epoch time (1970-01-01)
            if not capture_time:
                capture_time = datetime.fromtimestamp(0)

            stat = file_path.stat()

            return {
                'file_path': str(file_path.absolute()),
                'file_type': 'video',
                'file_size': stat.st_size,
                'capture_time': capture_time,
                'duration': duration,
                'width': width,
                'height': height,
                'codec': None,  # Could be extracted with ffprobe
                'fps': fps,
                'exif_data': None
            }
        except Exception as e:
            print(f"Error processing video {file_path}: {e}")
            return None

    @staticmethod
    def get_image_metadata(file_path: Path) -> Optional[Dict[str, Any]]:
        """Extract metadata from image file"""
        try:
            stat = file_path.stat()

            # Try to get EXIF data
            exif_data = {}
            capture_time = None

            # Special handling for HEIC/HEIF files
            if file_path.suffix.lower() in ['.heic', '.heif']:
                try:
                    from PIL import Image
                    from PIL.ExifTags import TAGS

                    with Image.open(file_path) as img:
                        exif = img.getexif()
                        if exif:
                            # Try to get DateTimeOriginal (tag 36867)
                            datetime_original = exif.get(36867)  # DateTimeOriginal
                            if not datetime_original:
                                datetime_original = exif.get(36868)  # DateTimeDigitized
                            if not datetime_original:
                                datetime_original = exif.get(306)  # DateTime

                            if datetime_original:
                                try:
                                    capture_time = datetime.strptime(datetime_original, '%Y:%m:%d %H:%M:%S')
                                except Exception as parse_error:
                                    print(f"Warning: Could not parse HEIC datetime for {file_path.name}: {parse_error}")

                            # Store EXIF data
                            for tag_id, value in exif.items():
                                tag_name = TAGS.get(tag_id, tag_id)
                                if tag_name not in ['JPEGThumbnail', 'TIFFThumbnail', 'MakerNote']:
                                    exif_data[str(tag_name)] = str(value)
                except Exception as heic_error:
                    print(f"Warning: Could not read HEIC metadata from {file_path.name}: {heic_error}")

            # For non-HEIC files or if HEIC extraction failed, use exifread
            if not capture_time:
                try:
                    with open(file_path, 'rb') as f:
                        tags = exifread.process_file(f, details=False)

                        # Extract DateTime - try multiple EXIF tags
                        datetime_tags = [
                            'EXIF DateTimeOriginal',  # Original date/time (preferred)
                            'EXIF DateTimeDigitized',  # Digitized date/time
                            'Image DateTime'  # General date/time
                        ]

                        for tag_name in datetime_tags:
                            if tag_name in tags and not capture_time:
                                try:
                                    dt_str = str(tags[tag_name])
                                    capture_time = datetime.strptime(dt_str, '%Y:%m:%d %H:%M:%S')
                                    break
                                except Exception as parse_error:
                                    print(f"Warning: Could not parse {tag_name} for {file_path.name}: {parse_error}")

                        # Store some EXIF data (if not already stored from HEIC)
                        if not exif_data:
                            for key, value in tags.items():
                                if key not in ['JPEGThumbnail', 'TIFFThumbnail', 'Filename', 'EXIF MakerNote']:
                                    exif_data[key] = str(value)
                except Exception as exif_error:
                    # EXIF reading failed
                    print(f"Warning: Could not read EXIF from {file_path.name}: {exif_error}")

            # If EXIF extraction failed, use epoch time (1970-01-01)
            if not capture_time:
                capture_time = datetime.fromtimestamp(0)

            # Get image dimensions
            width, height = None, None
            try:
                with Image.open(file_path) as img:
                    width, height = img.size
            except Exception as img_error:
                # If image can't be opened (e.g., HEIC issues), still register the file
                # but without dimensions
                print(f"Warning: Could not get dimensions for {file_path.name}: {img_error}")

            return {
                'file_path': str(file_path.absolute()),
                'file_type': 'image',
                'file_size': stat.st_size,
                'capture_time': capture_time,
                'duration': None,
                'width': width,
                'height': height,
                'codec': None,
                'fps': None,
                'exif_data': exif_data if exif_data else None
            }
        except Exception as e:
            # Only return None for critical errors (file not accessible, etc.)
            print(f"Error processing image {file_path}: {e}")
            # Return basic info even if metadata extraction fails
            try:
                stat = file_path.stat()
                return {
                    'file_path': str(file_path.absolute()),
                    'file_type': 'image',
                    'file_size': stat.st_size,
                    'capture_time': datetime.fromtimestamp(0),  # Use epoch time instead of mtime
                    'duration': None,
                    'width': None,
                    'height': None,
                    'codec': None,
                    'fps': None,
                    'exif_data': None
                }
            except:
                return None
