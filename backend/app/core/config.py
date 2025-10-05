from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./video_editor.db"
    CORS_ORIGINS: list = ["http://localhost:3000"]
    API_PREFIX: str = "/api"
    TIMEZONE: str = "Asia/Tokyo"  # Default timezone for video metadata conversion

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
