from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import os
from optimizer import EnergyOptimizer
from data_simulator import BuildingDataSimulator

app = FastAPI(title="EcoSmart AI Engine — Company HQ", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

optimizer  = EnergyOptimizer()
simulator  = BuildingDataSimulator()

# ─── Request Models ────────────────────────────────────────────────────────────
class OptimizeRequest(BaseModel):
    building_id:      str            = "HQ-TOWER-01"
    date:             Optional[str]  = None
    weather_forecast: Optional[List[dict]] = None
    force:            Optional[bool] = False

class ForecastRequest(BaseModel):
    zone_id:      str = "all"
    hours_ahead:  int = 24

class AnomalyDetectRequest(BaseModel):
    zone_id:  str = "all"
    hours:    int = 72

# ─── LAYER 1: INGESTION — Health & Data Endpoints ─────────────────────────────
@app.get("/health")
def health():
    has_llm     = bool(os.environ.get("GEMINI_API_KEY", ""))
    has_weather = bool(os.environ.get("OPENWEATHER_API_KEY", ""))
    ow = simulator.fetch_openweather() if has_weather else None
    return {
        "status":         "ok",
        "engine":         "EcoSmart AI v2.0 — Company HQ Optimizer",
        "llm_mode":       "gemini" if has_llm else "fallback",
        "weather_mode":   "openweathermap" if ow else "simulated",
        "sklearn":        True,
        "location":       "Salem, Tamil Nadu",
        "base_temp_c":    34,
        "current_temp":   ow["temp_c"] if ow else None,
        "zone_count":     len(simulator.zones),
        "layers":         ["ingestion", "processing", "storage", "presentation"],
    }

# ─── Building data (Ingestion Layer) ──────────────────────────────────────────
@app.get("/api/building/live")
def get_live_data():
    """Real-time simulated sensor data for all zones"""
    return simulator.get_live_snapshot()

@app.get("/api/building/history")
def get_history(zone_id: str = "all", hours: int = 168):
    """Historical energy data (past N hours)"""
    return simulator.get_historical_data(zone_id, hours)

@app.get("/api/zones")
def get_zones():
    """All zone metadata for the company building"""
    return simulator.get_zones()

# ─── LAYER 2: PROCESSING — AI/ML Endpoints ───────────────────────────────────
@app.post("/api/optimize")
def optimize_schedule(req: OptimizeRequest):
    """Generate 24-hour optimized HVAC + lighting schedule with AI reasoning"""
    try:
        result = optimizer.generate_schedule(
            building_id=req.building_id,
            weather_forecast=req.weather_forecast,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/forecast")
def forecast_energy(req: ForecastRequest):
    """Predict energy consumption using scikit-learn with MAPE calculation"""
    try:
        result = optimizer.forecast_energy(
            zone_id=req.zone_id,
            hours_ahead=req.hours_ahead,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/anomaly-detect")
def detect_anomalies_explicit(req: AnomalyDetectRequest):
    """Run Z-score + Isolation Forest anomaly detection on latest data"""
    try:
        return simulator.detect_anomalies()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ─── Anomalies (auto-detection) ───────────────────────────────────────────────
@app.get("/api/anomalies")
def get_anomalies():
    """Combined Z-score + Isolation Forest anomaly detection"""
    return simulator.detect_anomalies()

# ─── KPIs ─────────────────────────────────────────────────────────────────────
@app.get("/api/kpis")
def get_kpis():
    """Building-wide KPIs: savings, MAPE, efficiency score"""
    return optimizer.calculate_kpis()

# ─── Weather ──────────────────────────────────────────────────────────────────
@app.get("/api/weather")
def get_weather():
    ow = simulator.fetch_openweather()
    if ow:
        return ow
    hour = __import__('datetime').datetime.now().hour
    return {
        "temp_c":      simulator._weather_temp(hour),
        "humidity":     65,
        "source":      "simulated",
        "description": "hot, clear (Salem simulation)",
        "city":        "Salem, Tamil Nadu",
    }

# ─── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)