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
        
        # Exclude photos from list view for better performance
        reports = await db.reports.find(query, {"photos": 0}).sort("date", -1).limit(100).to_list(100)
        
        # Convert ObjectId to string and format response
        result = []
        for report in reports:
            report["_id"] = str(report["_id"])
            report["photos"] = []  # Empty photos array for list view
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
        
        # Company logo URL from environment
        logo_url = os.environ.get('COMPANY_LOGO_URL', 'https://customer-assets.emergentagent.com/job_f25807dc-67e9-4464-90f0-05a033c8fd43/artifacts/bbtdzv6w_IMG_1254.jpeg')
        
        # Generate PDF report
        pdf_content = generate_pdf_report(report, logo_url)
        
        # Create HTML email body (simplified, PDF has all details)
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
                .info-box {{ background-color: #f9f9f9; padding: 15px; border-radius: 8px; margin: 10px 0; }}
                .footer {{ margin-top: 30px; padding: 20px; background-color: #0f0f1a; color: #888; font-size: 12px; text-align: center; }}
                .footer img {{ max-width: 150px; margin-bottom: 10px; }}
                .attachments-note {{ background-color: #e8f5e9; padding: 15px; border-radius: 8px; margin: 15px 0; border-left: 4px solid #4CAF50; }}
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
                <div class="info-box">
                    <h3>Ubicación del trabajo:</h3>
                    <p><strong>Dirección:</strong> {report.get('address', 'No especificada')}</p>
                    <p><strong>Unidad/Apartamento:</strong> {report.get('unit_number', 'No especificado')}</p>
                </div>
                
                <div class="info-box">
                    <h3>Descripción del trabajo:</h3>
                    <p>{report.get('description', 'Sin descripción')}</p>
                </div>
                
                <div class="attachments-note">
                    <h3>📎 Archivos adjuntos:</h3>
                    <p><strong>• Reporte_HECOS_{report.get('date', 'fecha')}.pdf</strong> - Informe completo con todas las fotos</p>
                    <p><strong>• {photos_count} fotos</strong> - Imágenes en alta calidad para descargar</p>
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
        """
        
        # Create attachments list - PDF first
        attachments = []
        
        # Add PDF report
        attachments.append({
            "filename": f"Reporte_HECOS_{report.get('date', 'fecha')}.pdf",
            "content": pdf_content,
        })
        
        # Add photos as separate downloadable files
        for i, photo in enumerate(photos):
            base64_data = photo.get("base64_data", "")
            
            # Remove data URL prefix if present
            if "," in base64_data:
                base64_data = base64_data.split(",")[1]
            
            # Add photo as attachment (not inline)
            attachments.append({
                "filename": f"Foto_{i+1}_{report.get('date', 'fecha')}.jpg",
                "content": base64_data,
            })
        
        # Send email using Resend
        email_params = {
            "from": "HECOS Renovations <onboarding@resend.dev>",
            "to": [report.get("boss_email")],
            "subject": f"HECOS Renovations - Reporte de Trabajo - {report.get('date', 'Sin fecha')}",
            "html": html_content,
            "attachments": attachments
        }
        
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


def generate_pdf_report(report: dict, logo_url: str) -> str:
    """Generate a PDF report with all information and photos"""
    
    # Create PDF
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    
    # Download and add logo
    try:
        response = requests.get(logo_url, timeout=10)
        if response.status_code == 200:
            with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as tmp_logo:
                tmp_logo.write(response.content)
                tmp_logo_path = tmp_logo.name
            
            # Add logo centered at top
            pdf.image(tmp_logo_path, x=55, y=10, w=100)
            pdf.ln(40)
            
            # Clean up temp file
            os.unlink(tmp_logo_path)
    except Exception as e:
        logging.warning(f"Could not add logo to PDF: {e}")
        pdf.ln(10)
    
    # Title
    pdf.set_font('Helvetica', 'B', 20)
    pdf.set_text_color(76, 175, 80)  # Green
    pdf.cell(0, 10, 'REPORTE DE TRABAJO', 0, 1, 'C')
    pdf.ln(5)
    
    # Date
    pdf.set_font('Helvetica', 'B', 14)
    pdf.set_text_color(0, 0, 0)
    pdf.cell(0, 10, f"Fecha: {report.get('date', 'Sin fecha')}", 0, 1, 'C')
    pdf.ln(10)
    
    # Location section
    pdf.set_font('Helvetica', 'B', 12)
    pdf.set_fill_color(76, 175, 80)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 10, '  UBICACION DEL TRABAJO', 0, 1, 'L', fill=True)
    
    pdf.set_font('Helvetica', '', 11)
    pdf.set_text_color(0, 0, 0)
    pdf.ln(3)
    pdf.cell(0, 8, f"Direccion: {report.get('address', 'No especificada')}", 0, 1)
    pdf.cell(0, 8, f"Unidad/Apartamento: {report.get('unit_number', 'No especificado')}", 0, 1)
    pdf.ln(5)
    
    # Description section
    pdf.set_font('Helvetica', 'B', 12)
    pdf.set_fill_color(76, 175, 80)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 10, '  DESCRIPCION DEL TRABAJO', 0, 1, 'L', fill=True)
    
    pdf.set_font('Helvetica', '', 11)
    pdf.set_text_color(0, 0, 0)
    pdf.ln(3)
    
    # Handle multi-line description
    description = report.get('description', 'Sin descripcion')
    pdf.multi_cell(0, 7, description)
    pdf.ln(10)
    
    # Photos section
    photos = report.get("photos", [])
    if photos:
        pdf.set_font('Helvetica', 'B', 12)
        pdf.set_fill_color(76, 175, 80)
        pdf.set_text_color(255, 255, 255)
        pdf.cell(0, 10, f'  FOTOS DEL TRABAJO ({len(photos)})', 0, 1, 'L', fill=True)
        pdf.ln(5)
        
        for i, photo in enumerate(photos):
            try:
                base64_data = photo.get("base64_data", "")
                description = photo.get("description", f"Foto {i+1}")
                
                # Remove data URL prefix if present
                if "," in base64_data:
                    base64_data = base64_data.split(",")[1]
                
                # Decode base64 image
                img_data = base64.b64decode(base64_data)
                
                # Save to temp file
                with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as tmp_img:
                    tmp_img.write(img_data)
                    tmp_img_path = tmp_img.name
                
                # Check if we need a new page
                if pdf.get_y() > 180:
                    pdf.add_page()
                
                # Add photo number
                pdf.set_font('Helvetica', 'B', 10)
                pdf.set_text_color(76, 175, 80)
                pdf.cell(0, 8, f"Foto {i+1}: {description}", 0, 1)
                
                # Add image - fit to page width
                pdf.image(tmp_img_path, x=20, w=170)
                pdf.ln(10)
                
                # Clean up temp file
                os.unlink(tmp_img_path)
                
            except Exception as e:
                logging.warning(f"Could not add photo {i+1} to PDF: {e}")
                pdf.set_font('Helvetica', 'I', 10)
                pdf.set_text_color(128, 128, 128)
                pdf.cell(0, 8, f"[Foto {i+1} no disponible]", 0, 1)
    
    # Footer on last page
    pdf.ln(10)
    pdf.set_font('Helvetica', 'I', 9)
    pdf.set_text_color(128, 128, 128)
    pdf.cell(0, 8, "HECOS Renovations - We transform your spaces into your favorite places", 0, 1, 'C')
    pdf.cell(0, 8, f"Reporte generado el {datetime.now().strftime('%d/%m/%Y a las %H:%M')}", 0, 1, 'C')
    
    # Return PDF as base64
    pdf_output = pdf.output()
    return base64.b64encode(pdf_output).decode('utf-8')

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
