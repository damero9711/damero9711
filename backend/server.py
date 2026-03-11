from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime
import resend
import base64
from io import BytesIO
from fpdf import FPDF
from PIL import Image
import tempfile
import requests

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Resend configuration
resend.api_key = os.environ.get('RESEND_API_KEY', '')

# Create the main app
app = FastAPI(title="Work Reports API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Define Models
class Photo(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    base64_data: str
    description: Optional[str] = ""

class WorkReport(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    date: str  # Format: YYYY-MM-DD
    description: str
    address: str = ""  # Dirección del trabajo
    unit_number: str = ""  # Número de unidad/apartamento
    photos: List[Photo] = []
    boss_email: str
    sent: bool = False
    sent_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class WorkReportCreate(BaseModel):
    date: str
    description: str
    address: str = ""
    unit_number: str = ""
    photos: List[dict] = []  # Each photo has base64_data and optional description
    boss_email: str

class Settings(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    boss_email: str
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class SettingsUpdate(BaseModel):
    boss_email: EmailStr

# Health check
@api_router.get("/")
async def root():
    return {"message": "Work Reports API is running"}

# Settings endpoints
@api_router.get("/settings")
async def get_settings():
    settings = await db.settings.find_one({})
    if settings:
        return {
            "boss_email": settings.get("boss_email", ""),
            "updated_at": settings.get("updated_at")
        }
    return {"boss_email": "", "updated_at": None}

@api_router.post("/settings")
async def update_settings(settings_data: SettingsUpdate):
    settings = await db.settings.find_one({})
    if settings:
        await db.settings.update_one(
            {},
            {"$set": {
                "boss_email": settings_data.boss_email,
                "updated_at": datetime.utcnow()
            }}
        )
    else:
        new_settings = Settings(boss_email=settings_data.boss_email)
        await db.settings.insert_one(new_settings.dict())
    return {"message": "Settings updated successfully", "boss_email": settings_data.boss_email}

# Work Reports endpoints
@api_router.post("/reports", response_model=dict)
async def create_report(report_data: WorkReportCreate):
    try:
        # Create photos with proper model
        photos = [Photo(base64_data=p.get("base64_data", ""), description=p.get("description", "")) for p in report_data.photos]
        
        report = WorkReport(
            date=report_data.date,
            description=report_data.description,
            address=report_data.address,
            unit_number=report_data.unit_number,
            photos=[p.dict() for p in photos],
            boss_email=report_data.boss_email,
            sent=False
        )
        
        await db.reports.insert_one(report.dict())
        return {"message": "Report created successfully", "id": report.id}
    except Exception as e:
        logging.error(f"Error creating report: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error creating report: {str(e)}")

@api_router.get("/reports")
async def get_reports(month: Optional[int] = None, year: Optional[int] = None):
    try:
        query = {}
        if month and year:
            # Filter by month and year
            month_str = f"{year}-{str(month).zfill(2)}"
            query["date"] = {"$regex": f"^{month_str}"}
        
        reports = await db.reports.find(query).sort("date", -1).to_list(1000)
        
        # Convert ObjectId to string and format response
        result = []
        for report in reports:
            report["_id"] = str(report["_id"])
            result.append(report)
        
        return result
    except Exception as e:
        logging.error(f"Error getting reports: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error getting reports: {str(e)}")

@api_router.get("/reports/{report_id}")
async def get_report(report_id: str):
    try:
        report = await db.reports.find_one({"id": report_id})
        if not report:
            raise HTTPException(status_code=404, detail="Report not found")
        report["_id"] = str(report["_id"])
        return report
    except HTTPException:
        raise
    except Exception as e:
        logging.error(f"Error getting report: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error getting report: {str(e)}")

@api_router.delete("/reports/{report_id}")
async def delete_report(report_id: str):
    try:
        result = await db.reports.delete_one({"id": report_id})
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Report not found")
        return {"message": "Report deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logging.error(f"Error deleting report: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error deleting report: {str(e)}")

@api_router.post("/reports/{report_id}/send")
async def send_report(report_id: str):
    try:
        report = await db.reports.find_one({"id": report_id})
        if not report:
            raise HTTPException(status_code=404, detail="Report not found")
        
        # Build email content
        photos = report.get("photos", [])
        photos_count = len(photos)
        
        # Company logo URL (hosted externally)
        logo_url = "https://customer-assets.emergentagent.com/job_f25807dc-67e9-4464-90f0-05a033c8fd43/artifacts/bbtdzv6w_IMG_1254.jpeg"
        
        # Create HTML email body
        html_content = f"""
        <html>
        <head>
            <style>
                body {{ font-family: Arial, sans-serif; padding: 20px; background-color: #f5f5f5; }}
                .email-container {{ max-width: 600px; margin: 0 auto; background-color: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }}
                .logo-header {{ background-color: #ffffff; padding: 20px; text-align: center; }}
                .logo-header img {{ max-width: 250px; height: auto; }}
                .header {{ background-color: #4CAF50; color: white; padding: 20px; text-align: center; }}
                .content {{ padding: 20px; }}
                .photo-grid {{ display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }}
                .photo-item {{ max-width: 300px; }}
                .photo-item img {{ width: 100%; border-radius: 8px; }}
                .photo-desc {{ font-size: 12px; color: #666; margin-top: 5px; }}
                .footer {{ margin-top: 30px; padding: 20px; background-color: #0f0f1a; color: #888; font-size: 12px; text-align: center; }}
                .footer img {{ max-width: 150px; margin-bottom: 10px; }}
            </style>
        </head>
        <body>
            <div class="email-container">
            <div class="logo-header">
                <img src="{logo_url}" alt="HECOS Renovations" />
            </div>
            <div class="header">
                <h1>Reporte de Trabajo</h1>
                <p>Fecha: {report.get('date', 'Sin fecha')}</p>
            </div>
            <div class="content">
                <h2>Ubicación del trabajo:</h2>
                <p><strong>Dirección:</strong> {report.get('address', 'No especificada')}</p>
                <p><strong>Unidad/Apartamento:</strong> {report.get('unit_number', 'No especificado')}</p>
                
                <h2>Descripción del trabajo:</h2>
                <p>{report.get('description', 'Sin descripción')}</p>
                
                <h2>Fotos del trabajo ({photos_count}):</h2>
                <div class="photo-grid">
        """
        
        # Create attachments list for images
        attachments = []
        for i, photo in enumerate(photos):
            base64_data = photo.get("base64_data", "")
            description = photo.get("description", f"Foto {i+1}")
            
            # Add inline image reference in HTML
            html_content += f"""
                    <div class="photo-item">
                        <img src="cid:photo_{i}" alt="{description}" />
                        <p class="photo-desc">{description}</p>
                    </div>
            """
            
            # Remove data URL prefix if present
            if "," in base64_data:
                base64_data = base64_data.split(",")[1]
            
            # Add to attachments
            attachments.append({
                "filename": f"foto_{i+1}.jpg",
                "content": base64_data,
                "content_id": f"photo_{i}"
            })
        
        html_content += """
                </div>
            </div>
            <div class="footer">
                <img src="{logo_url}" alt="HECOS Renovations" />
                <p>Este reporte fue enviado desde la App de HECOS Renovations.</p>
                <p>We transform your spaces into your favorite places</p>
            </div>
            </div>
        </body>
        </html>
        """.format(logo_url=logo_url)
        
        # Send email using Resend
        email_params = {
            "from": "HECOS Renovations <onboarding@resend.dev>",
            "to": [report.get("boss_email")],
            "subject": f"HECOS Renovations - Reporte de Trabajo - {report.get('date', 'Sin fecha')}",
            "html": html_content,
        }
        
        # Add attachments if there are photos
        if attachments:
            email_params["attachments"] = attachments
        
        email_response = resend.Emails.send(email_params)
        
        # Update report as sent
        await db.reports.update_one(
            {"id": report_id},
            {"$set": {"sent": True, "sent_at": datetime.utcnow()}}
        )
        
        return {
            "message": "Report sent successfully",
            "email_id": email_response.get("id") if isinstance(email_response, dict) else str(email_response)
        }
    except HTTPException:
        raise
    except Exception as e:
        logging.error(f"Error sending report: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error sending email: {str(e)}")

# Get monthly summary
@api_router.get("/reports/summary/monthly")
async def get_monthly_summary(year: int):
    try:
        summaries = []
        for month in range(1, 13):
            month_str = f"{year}-{str(month).zfill(2)}"
            count = await db.reports.count_documents({"date": {"$regex": f"^{month_str}"}})
            sent_count = await db.reports.count_documents({
                "date": {"$regex": f"^{month_str}"},
                "sent": True
            })
            summaries.append({
                "month": month,
                "year": year,
                "total_reports": count,
                "sent_reports": sent_count
            })
        return summaries
    except Exception as e:
        logging.error(f"Error getting monthly summary: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error getting summary: {str(e)}")

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
