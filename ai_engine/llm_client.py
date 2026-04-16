import os
import json

FALLBACK_INSIGHTS = [
    {
        "title": "Pre-Cooling Strategy Active",
        "description": "Thermal mass pre-conditioning initiated at 07:00 in Open Office Floor 1. HVAC set to 22.5°C — 1.5° below comfort setpoint — to absorb building thermal mass before the 09:00 occupancy surge, avoiding peak-load HVAC spikes.",
        "icon": "snowflake",
        "impact": "Saves ~14 kWh during peak morning ramp-up",
        "confidence": 94
    },
    {
        "title": "Daylight Harvesting Enabled",
        "description": "Solar irradiance forecast: 720 W/m² between 11:00–14:00. LED dimming activated to 35% in south-facing zones. Photosensor integration reduces artificial lighting load while maintaining ≥500 lux task illumination per ASHRAE 90.1.",
        "icon": "sun",
        "impact": "Saves ~6.3 kWh in lighting loads",
        "confidence": 98
    },
    {
        "title": "Seminar Hall Scheduling Sync",
        "description": "Seminar Hall has scheduled sessions only at 10:00–12:00 and 14:00–16:00. HVAC entering standby mode during gaps with a 15-minute ramp-up buffer — ensuring comfort without continuous conditioning of an empty 80-seat hall.",
        "icon": "calendar",
        "impact": "Saves ~5.2 kWh over gap periods",
        "confidence": 91
    },
    {
        "title": "Night Setback Optimization",
        "description": "Post-22:00 setback to 28°C across all non-critical zones. Thermal model predicts building will remain within comfort band until 07:30 due to high thermal mass construction. Server Room maintained at 20°C with dedicated precision cooling.",
        "icon": "moon",
        "impact": "Saves ~31 kWh over 8-hour night period",
        "confidence": 97
    },
    {
        "title": "Cafeteria Peak Load Management",
        "description": "Cafeteria occupancy surges to 90% during 12:00–13:00 lunch. Pre-cooling cafeteria by 1°C at 11:30 absorbs thermal mass from 150 occupants + kitchen equipment heat. Staggered exhaust fan activation avoids demand spikes.",
        "icon": "zap",
        "impact": "Prevents ~₹1,800 demand charge surcharge",
        "confidence": 88
    }
]


class LLMClient:
    def __init__(self):
        self.api_key = os.environ.get("GEMINI_API_KEY", "")
        self._model = None

    def _get_model(self):
        """Lazy-init Gemini model."""
        if self._model is not None:
            return self._model
        if not self.api_key:
            return None
        try:
            import google.generativeai as genai
            genai.configure(api_key=self.api_key)
            self._model = genai.GenerativeModel("gemini-2.0-flash")
            return self._model
        except Exception as e:
            print(f"[LLM] Gemini init failed: {e}")
            return None

    def generate_insights(self, key_decisions: list, savings: dict) -> list:
        """Generate AI explanations for optimization decisions using Google Gemini."""
        model = self._get_model()
        if not model:
            return FALLBACK_INSIGHTS

        try:
            prompt = f"""You are an expert building energy engineer AI assistant for a company headquarters building.

The building has these zones: Open Office, Seminar Hall, Server Room, Executive Cabin Wing, Cafeteria, Reception & Lobby, Restrooms, Parking Basement.

Given these optimization decisions:
{json.dumps(key_decisions, indent=2)}

And these predicted savings:
- {savings['kwh_saved']} kWh saved (24h)
- {savings['pct_saved']}% reduction vs baseline
- ₹{savings['cost_saved_inr']} cost savings
- {savings['co2_saved_kg']} kg CO2 avoided

Generate exactly 5 insight cards explaining WHY these decisions were made. Be specific with numbers.
Return ONLY valid JSON array, no markdown, no explanation outside JSON:
[
  {{
    "title": "Short Action Title",
    "description": "2-3 sentence technical explanation with specific numbers. Explain the physics/logic behind the decision.",
    "icon": "one of: snowflake|sun|calendar|moon|zap|thermometer|leaf|building",
    "impact": "Saves ~X kWh / prevents ₹Y charge",
    "confidence": 85
  }}
]"""

            response = model.generate_content(prompt)
            text = response.text.strip()

            # Clean markdown fences if present
            if text.startswith("```"):
                text = text.split("```")[1]
                if text.startswith("json"):
                    text = text[4:]
            if text.endswith("```"):
                text = text[:-3]

            return json.loads(text.strip())

        except Exception as e:
            print(f"[LLM] Gemini API error: {e}, using fallback insights")
            return FALLBACK_INSIGHTS

    def generate_schedule_reasoning(self, zone_name: str, occupancy: str,
                                     weather_temp: float, historical_avg: float) -> dict | None:
        """Generate Gemini-powered schedule recommendation for a specific zone."""
        model = self._get_model()
        if not model:
            return None

        try:
            prompt = f"""Given zone: {zone_name}, occupancy: {occupancy},
weather: {weather_temp}°C humid, historical avg: {historical_avg} kWh/hr —
generate an optimized HVAC setpoint schedule for 24 hours
that minimizes energy while maintaining 22-24°C comfort.
Return JSON with hourly temp_setpoint and fan_speed.
Return ONLY valid JSON, no markdown."""

            response = model.generate_content(prompt)
            text = response.text.strip()
            if text.startswith("```"):
                text = text.split("```")[1]
                if text.startswith("json"):
                    text = text[4:]
            if text.endswith("```"):
                text = text[:-3]
            return json.loads(text.strip())
        except Exception as e:
            print(f"[LLM] Schedule reasoning failed: {e}")
            return None