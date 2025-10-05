from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .core.config import settings
from .core.database import engine, Base
from .api import files, media

# Create tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Video Auto Editor API")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(files.router, prefix=settings.API_PREFIX)
app.include_router(media.router, prefix=settings.API_PREFIX)


@app.get("/")
def read_root():
    return {"message": "Video Auto Editor API is running"}
