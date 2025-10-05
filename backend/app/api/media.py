from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse
from pathlib import Path
import io
from PIL import Image
import base64
import os
import mimetypes
import hashlib

router = APIRouter()

# In-memory cache for converted images
_image_cache = {}


@router.get("/thumbnail/{file_id}")
async def get_thumbnail(file_id: int):
    """Generate and return thumbnail for media file"""
    from ..core.database import SessionLocal
    from ..models.file import MediaFile

    db = SessionLocal()
    try:
        media_file = db.query(MediaFile).filter(MediaFile.id == file_id).first()
        if not media_file:
            raise HTTPException(status_code=404, detail="File not found")

        file_path = Path(media_file.file_path)
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="File not found on disk")

        if media_file.file_type == 'image':
            # Generate image thumbnail
            try:
                img = Image.open(file_path)
                img.thumbnail((300, 300))
                img_io = io.BytesIO()
                img.save(img_io, format='JPEG')
                img_io.seek(0)
                return StreamingResponse(img_io, media_type="image/jpeg")
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"Error generating thumbnail: {str(e)}")

        elif media_file.file_type == 'video':
            # Generate video thumbnail from first frame
            try:
                from moviepy.editor import VideoFileClip
                clip = VideoFileClip(str(file_path))
                frame = clip.get_frame(0)
                clip.close()

                img = Image.fromarray(frame)
                img.thumbnail((300, 300))
                img_io = io.BytesIO()
                img.save(img_io, format='JPEG')
                img_io.seek(0)
                return StreamingResponse(img_io, media_type="image/jpeg")
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"Error generating video thumbnail: {str(e)}")

    finally:
        db.close()


@router.get("/preview/{file_id}")
async def get_preview(file_id: int, request: Request):
    """Return the actual media file for preview with range support"""
    from ..core.database import SessionLocal
    from ..models.file import MediaFile
    from fastapi.responses import Response

    db = SessionLocal()
    try:
        media_file = db.query(MediaFile).filter(MediaFile.id == file_id).first()
        if not media_file:
            raise HTTPException(status_code=404, detail="File not found")

        file_path = Path(media_file.file_path)
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="File not found on disk")

        # Check if file is HEIC/HEIF - need to convert to JPEG for browser compatibility
        file_extension = file_path.suffix.lower()
        if file_extension in ['.heic', '.heif'] and media_file.file_type == 'image':
            # Generate cache key from file path and modification time
            file_stat = os.stat(file_path)
            cache_key = f"{file_path}_{file_stat.st_mtime}"

            # Check if already cached
            if cache_key in _image_cache:
                cached_data = _image_cache[cache_key]
                return StreamingResponse(io.BytesIO(cached_data), media_type="image/jpeg")

            try:
                # Convert HEIC to JPEG with size optimization
                img = Image.open(file_path)

                # Convert to RGB if necessary (HEIC might be in different color space)
                if img.mode != 'RGB':
                    img = img.convert('RGB')

                # Resize to 1/4 of original size (1920px -> 480px max dimension)
                # This significantly reduces file size to ~50KB
                max_dimension = 480
                if img.width > max_dimension or img.height > max_dimension:
                    img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)

                img_io = io.BytesIO()
                # Use quality=70 to further reduce file size
                img.save(img_io, format='JPEG', quality=70, optimize=True)
                img_data = img_io.getvalue()

                # Cache the converted image
                _image_cache[cache_key] = img_data

                return StreamingResponse(io.BytesIO(img_data), media_type="image/jpeg")
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"Error converting HEIC to JPEG: {str(e)}")

        # For video files, use range support
        if media_file.file_type == 'video':
            # Get file size
            file_size = os.path.getsize(file_path)

            # Get MIME type
            mime_type, _ = mimetypes.guess_type(str(file_path))
            if mime_type is None:
                mime_type = 'application/octet-stream'

            # Check if Range header is present
            range_header = request.headers.get('range')

            if range_header:
                # Parse range header
                range_match = range_header.replace('bytes=', '').split('-')
                start = int(range_match[0]) if range_match[0] else 0
                end = int(range_match[1]) if range_match[1] else file_size - 1

                # Ensure end doesn't exceed file size
                end = min(end, file_size - 1)
                content_length = end - start + 1

                # Read the requested range
                with open(file_path, 'rb') as f:
                    f.seek(start)
                    data = f.read(content_length)

                # Return 206 Partial Content
                headers = {
                    'Content-Range': f'bytes {start}-{end}/{file_size}',
                    'Accept-Ranges': 'bytes',
                    'Content-Length': str(content_length),
                    'Content-Type': mime_type,
                }
                return Response(content=data, status_code=206, headers=headers)
            else:
                # Return full file
                headers = {
                    'Accept-Ranges': 'bytes',
                    'Content-Length': str(file_size),
                }
                return FileResponse(str(file_path), media_type=mime_type, headers=headers)
        else:
            # For other image formats (JPG, PNG, etc.), return as-is
            mime_type, _ = mimetypes.guess_type(str(file_path))
            if mime_type is None:
                mime_type = 'application/octet-stream'
            return FileResponse(str(file_path), media_type=mime_type)

    finally:
        db.close()
