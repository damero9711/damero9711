#!/usr/bin/env python3
"""
Work Reports API Backend Testing
Tests all endpoints for the work reports application
"""

import requests
import json
import base64
from datetime import datetime
import sys
import os

# Get backend URL from frontend .env
BACKEND_URL = "https://workday-snapshot.preview.emergentagent.com/api"

# Test data - Using verified email for Resend testing
BOSS_EMAIL = "o.mejiahs@gmail.com"  # Verified email for Resend
WORKER_NAME = "Carlos Martinez"

# Small valid base64 image (1x1 pixel red PNG)
SMALL_BASE64_IMAGE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="

def print_test_result(test_name, success, details=""):
    """Print formatted test results"""
    status = "✅ PASS" if success else "❌ FAIL"
    print(f"{status} {test_name}")
    if details:
        print(f"   Details: {details}")
    print()

def test_health_check():
    """Test GET /api/ - Health check"""
    print("🔍 Testing Health Check Endpoint...")
    try:
        response = requests.get(f"{BACKEND_URL}/")
        success = response.status_code == 200 and "Work Reports API is running" in response.json().get("message", "")
        print_test_result("Health Check", success, f"Status: {response.status_code}, Response: {response.json()}")
        return success
    except Exception as e:
        print_test_result("Health Check", False, f"Error: {str(e)}")
        return False

def test_get_settings():
    """Test GET /api/settings - Get boss email configuration"""
    print("🔍 Testing Get Settings Endpoint...")
    try:
        response = requests.get(f"{BACKEND_URL}/settings")
        success = response.status_code == 200 and "boss_email" in response.json()
        print_test_result("Get Settings", success, f"Status: {response.status_code}, Response: {response.json()}")
        return success, response.json() if success else None
    except Exception as e:
        print_test_result("Get Settings", False, f"Error: {str(e)}")
        return False, None

def test_post_settings():
    """Test POST /api/settings - Save boss email"""
    print("🔍 Testing Post Settings Endpoint...")
    try:
        payload = {"boss_email": BOSS_EMAIL}
        response = requests.post(f"{BACKEND_URL}/settings", json=payload)
        success = response.status_code == 200 and response.json().get("boss_email") == BOSS_EMAIL
        print_test_result("Post Settings", success, f"Status: {response.status_code}, Response: {response.json()}")
        return success
    except Exception as e:
        print_test_result("Post Settings", False, f"Error: {str(e)}")
        return False

def test_create_report():
    """Test POST /api/reports - Create a new report with photos"""
    print("🔍 Testing Create Report Endpoint...")
    try:
        today = datetime.now().strftime("%Y-%m-%d")
        payload = {
            "date": today,
            "description": "Trabajo de pintura completado en la fachada principal del edificio. Se aplicaron dos capas de pintura blanca y se repararon grietas menores.",
            "photos": [
                {
                    "base64_data": SMALL_BASE64_IMAGE,
                    "description": "Fachada antes del trabajo"
                },
                {
                    "base64_data": SMALL_BASE64_IMAGE,
                    "description": "Fachada después del trabajo"
                }
            ],
            "boss_email": BOSS_EMAIL
        }
        
        response = requests.post(f"{BACKEND_URL}/reports", json=payload)
        success = response.status_code == 200 and "id" in response.json()
        report_id = response.json().get("id") if success else None
        print_test_result("Create Report", success, f"Status: {response.status_code}, Response: {response.json()}")
        return success, report_id
    except Exception as e:
        print_test_result("Create Report", False, f"Error: {str(e)}")
        return False, None

def test_get_reports():
    """Test GET /api/reports - Get reports filtered by month/year"""
    print("🔍 Testing Get Reports Endpoint...")
    try:
        # Test without filters
        response = requests.get(f"{BACKEND_URL}/reports")
        success1 = response.status_code == 200 and isinstance(response.json(), list)
        print_test_result("Get All Reports", success1, f"Status: {response.status_code}, Count: {len(response.json()) if success1 else 'N/A'}")
        
        # Test with month/year filters
        current_month = datetime.now().month
        current_year = datetime.now().year
        response = requests.get(f"{BACKEND_URL}/reports?month={current_month}&year={current_year}")
        success2 = response.status_code == 200 and isinstance(response.json(), list)
        print_test_result("Get Filtered Reports", success2, f"Status: {response.status_code}, Count: {len(response.json()) if success2 else 'N/A'}")
        
        return success1 and success2, response.json() if success2 else []
    except Exception as e:
        print_test_result("Get Reports", False, f"Error: {str(e)}")
        return False, []

def test_get_report_detail(report_id):
    """Test GET /api/reports/{report_id} - Get single report detail"""
    print("🔍 Testing Get Report Detail Endpoint...")
    try:
        response = requests.get(f"{BACKEND_URL}/reports/{report_id}")
        success = response.status_code == 200 and response.json().get("id") == report_id
        print_test_result("Get Report Detail", success, f"Status: {response.status_code}, Report ID: {response.json().get('id') if success else 'N/A'}")
        return success, response.json() if success else None
    except Exception as e:
        print_test_result("Get Report Detail", False, f"Error: {str(e)}")
        return False, None

def test_send_report(report_id):
    """Test POST /api/reports/{report_id}/send - Send report via email using Resend"""
    print("🔍 Testing Send Report Endpoint...")
    try:
        response = requests.post(f"{BACKEND_URL}/reports/{report_id}/send")
        success = response.status_code == 200 and "email_id" in response.json()
        print_test_result("Send Report", success, f"Status: {response.status_code}, Response: {response.json()}")
        return success
    except Exception as e:
        print_test_result("Send Report", False, f"Error: {str(e)}")
        return False

def test_delete_report(report_id):
    """Test DELETE /api/reports/{report_id} - Delete a report"""
    print("🔍 Testing Delete Report Endpoint...")
    try:
        response = requests.delete(f"{BACKEND_URL}/reports/{report_id}")
        success = response.status_code == 200 and "deleted successfully" in response.json().get("message", "")
        print_test_result("Delete Report", success, f"Status: {response.status_code}, Response: {response.json()}")
        return success
    except Exception as e:
        print_test_result("Delete Report", False, f"Error: {str(e)}")
        return False

def main():
    """Run all backend tests"""
    print("=" * 60)
    print("🚀 WORK REPORTS API BACKEND TESTING")
    print("=" * 60)
    print(f"Backend URL: {BACKEND_URL}")
    print(f"Test Boss Email: {BOSS_EMAIL}")
    print("=" * 60)
    
    results = {}
    
    # Test 1: Health Check
    results['health'] = test_health_check()
    
    # Test 2: Settings endpoints
    results['get_settings'], _ = test_get_settings()
    results['post_settings'] = test_post_settings()
    
    # Test 3: Create report
    results['create_report'], report_id = test_create_report()
    
    # Test 4: Get reports
    results['get_reports'], reports_list = test_get_reports()
    
    # Test 5: Get report detail (if we have a report ID)
    if report_id:
        results['get_report_detail'], report_detail = test_get_report_detail(report_id)
        
        # Test 6: Send report via email
        results['send_report'] = test_send_report(report_id)
        
        # Test 7: Delete report (last test to clean up)
        results['delete_report'] = test_delete_report(report_id)
    else:
        print("⚠️  Skipping report detail, send, and delete tests - no report ID available")
        results['get_report_detail'] = False
        results['send_report'] = False
        results['delete_report'] = False
    
    # Summary
    print("=" * 60)
    print("📊 TEST SUMMARY")
    print("=" * 60)
    
    passed = sum(1 for result in results.values() if result)
    total = len(results)
    
    for test_name, result in results.items():
        status = "✅ PASS" if result else "❌ FAIL"
        print(f"{status} {test_name.replace('_', ' ').title()}")
    
    print(f"\nOverall: {passed}/{total} tests passed")
    
    if passed == total:
        print("🎉 All tests passed! Backend API is working correctly.")
        return True
    else:
        print("⚠️  Some tests failed. Check the details above.")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)