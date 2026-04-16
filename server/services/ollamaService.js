import axios from 'axios';

// ── Zone definitions (same as Python engine) ──────────────────────────────────
const ZONES = [
  { id: "Z1", name: "Open Office Floor 1",    area_sqft: 4200, floor: 1,  max_occupancy: 120, type: "office" },
  { id: "Z2", name: "Seminar Hall",            area_sqft: 1800, floor: 2,  max_occupancy: 80,  type: "seminar" },
  { id: "Z3", name: "Server Room",             area_sqft: 600,  floor: 0,  max_occupancy: 5,   type: "server" },
  { id: "Z4", name: "Executive Cabin Wing",    area_sqft: 2100, floor: 3,  max_occupancy: 15,  type: "executive" },
  { id: "Z5", name: "Cafeteria",               area_sqft: 2400, floor: 1,  max_occupancy: 150, type: "cafeteria" },
  { id: "Z6", name: "Reception & Lobby",       area_sqft: 1200, floor: 0,  max_occupancy: 40,  type: "reception" },
  { id: "Z7", name: "Restrooms & Common Area", area_sqft: 800,  floor: 0,  max_occupancy: 20,  type: "restroom" },
  { id: "Z8", name: "Parking Basement",        area_sqft: 5000, floor: -1, max_occupancy: 0,   type: "parking" },
];

const ELECTRICITY_RATE = 8.5;  // INR per kWh
const CARBON_FACTOR    = 0.82; // kg CO2 per kWh

// ── Ollama config ──────────────────────────────────────────────────────────────
const OLLAMA_BASE = 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'mistral'; // Change in .env if needed

// Simple in-memory cache — avoids hammering the API on every dashboard poll
const _cache = new Map();
function getCached(key) {
  const e = _cache.get(key);
  return e && Date.now() < e.exp ? e.val : null;
}
function setCache(key, val, ttlMs) {
  _cache.set(key, { val, exp: Date.now() + ttlMs });
}

// ── Helper: Call Ollama and parse JSON ─────────────────────────────────────────
async function callOllama(prompt, cacheKey = null, ttlMs = 90000) {
  if (cacheKey) {
    const hit = getCached(cacheKey);
    if (hit) { console.log(`[AI] Cache hit: ${cacheKey}`); return hit; }
  }

  try {
    console.log(`[AI] Calling Ollama (${OLLAMA_MODEL}) locally...`);
    
    const response = await axios.post(
      `${OLLAMA_BASE}/api/generate`,
      {
        model: OLLAMA_MODEL,
        prompt: prompt,
        stream: false,
        temperature: 0.7,
      },
      {
        timeout: 60000, // 60s timeout for local processing
      }
    );

    let text = response.data.response?.trim() || '';

    // Strip markdown fences if present
    if (text.startsWith('```')) {
      text = text.split('```')[1];
      if (text.startsWith('json')) text = text.slice(4);
    }
    if (text.endsWith('```')) text = text.slice(0, -3);

    const parsed = JSON.parse(text.trim());
    console.log(`[AI] Success with: ${OLLAMA_MODEL} (Ollama - Offline)`);
    if (cacheKey) setCache(cacheKey, parsed, ttlMs);
    return parsed;

  } catch (e) {
    console.error(
      `[AI] Ollama call failed:`,
      e.response?.data || e.message
    );
    if (e.code === 'ECONNREFUSED') {
      console.error('[AI] ⚠️  Ollama is not running. Start it with: ollama serve');
    }
    return null;
  }
}

// ── Helper: Current time context ──────────────────────────────────────────────
function getTimeContext() {
  const now  = new Date();
  const hour = now.getHours();
  const day  = now.toLocaleDateString('en-US', { weekday: 'long' });
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;
  return { now, hour, day, isWeekend, isoString: now.toISOString() };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. LIVE SNAPSHOT — Real-time building sensor data
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateLiveSnapshot() {
  const { hour, day, isWeekend, isoString } = getTimeContext();

  const prompt = `You are an AI energy management system for a company headquarters building in Salem, Tamil Nadu, India.

Current time: ${isoString}
Day: ${day}
Hour: ${hour}:00
Is Weekend: ${isWeekend}
Location: Salem, Tamil Nadu (tropical climate, typical outdoor temp 28-42°C depending on time of day)
Base outdoor temperature: ~34°C during peak afternoon, ~26°C at night

The building has 8 zones:
${ZONES.map(z => `- ${z.id}: ${z.name} (type: ${z.type}, area: ${z.area_sqft} sqft, floor: ${z.floor}, max occupancy: ${z.max_occupancy})`).join('\n')}

Generate realistic real-time sensor data for ALL 8 zones. Consider:
- Time of day (${hour}:00) — offices active 8AM-6PM, cafeteria peaks at lunch, server room 24/7
- Weekend vs weekday occupancy patterns
- Salem's tropical climate (hot and humid)
- HVAC load proportional to outdoor temp, occupancy, and zone area
- Server room always at 20°C with high power draw
- Parking basement has minimal HVAC, mostly ventilation
- Daylight harvesting reduces lighting during 9AM-4PM
- Total building power typically ranges 140-220 kW during working hours, 60-100 kW at night

Return ONLY valid JSON (no markdown, no explanation), with this exact structure:
{
  "timestamp": "${isoString}",
  "building_id": "HQ-TOWER-01",
  "building_name": "Company Headquarters",
  "outdoor_temp_c": <number: realistic for Salem at ${hour}:00>,
  "total_kw": <number: sum of all zones>,
  "grid_carbon_intensity": <number: 0.38-0.46>,
  "weather_source": "ai_generated",
  "data_source": "ollama_offline",
  "zone_count": 8,
  "zones": [
    {
      "zone_id": "<Z1-Z8>",
      "zone_name": "<full name>",
      "zone_type": "<type>",
      "floor": <number>,
      "current_kw": <number: realistic power draw>,
      "hvac_kw": <number>,
      "lighting_kw": <number>,
      "occupancy_pct": <number: 0-100>,
      "temperature_setpoint": <number: target temp>,
      "current_temp": <number: close to setpoint>,
      "outdoor_temp": <number: same as outdoor_temp_c>,
      "status": "<'optimized' or 'baseline'>"
    }
    ... for all 8 zones
  ]
}`;

  return callOllama(prompt, 'live:0', 90000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. HISTORY — Past energy patterns (7 days, hourly)
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateHistory(zoneId = 'all', hours = 168) {
  const { isoString } = getTimeContext();
  
  const prompt = `Generate ${hours} hours of historical hourly energy data for ${zoneId === 'all' ? 'all 8 zones' : `zone ${zoneId}`} up to ${isoString}.

Return ONLY valid JSON:
{
  "zone_id": "${zoneId}",
  "period_hours": ${hours},
  "generated_at": "${isoString}",
  "data_source": "ollama_offline",
  "hourly_data": [
    {
      "hour": 0,
      "timestamp": "<ISO string>",
      "kwh": <realistic consumption>,
      "cost_inr": <kwh * 8.5>,
      "carbon_kg": <kwh * 0.82>
    }
    ... ${hours} total entries
  ]
}`;

  return callOllama(prompt, `history:${zoneId}:${hours}`, 120000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. KPIs — Key Performance Indicators
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateKPIs() {
  const { isoString } = getTimeContext();
  
  const prompt = `Generate energy efficiency KPIs for a building with 8 zones as of ${isoString}.

Return ONLY valid JSON:
{
  "timestamp": "${isoString}",
  "data_source": "ollama_offline",
  "kpis": {
    "efficiency_score": <number: 0-100>,
    "yearly_carbon_reduction_possible": <number: percentage>,
    "cost_savings_potential_inr": <number: annual>,
    "peak_load_reduction_potential": <percentage>,
    "renewable_energy_percent": <number: 0-100>,
    "avg_power_factor": <number: 0.85-0.99>
  }
}`;

  return callOllama(prompt, 'kpis:0', 90000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. ANOMALIES — Energy consumption anomalies
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateAnomalies() {
  const { isoString } = getTimeContext();
  
  const prompt = `Identify realistic energy consumption anomalies in a multi-zone building as of ${isoString}.

Return ONLY valid JSON:
{
  "timestamp": "${isoString}",
  "data_source": "ollama_offline",
  "anomalies": [
    {
      "zone_id": "<Z1-Z8>",
      "zone_name": "<name>",
      "severity": "<'low'|'medium'|'high'>",
      "type": "<'high_consumption'|'low_occupancy_power'|'equipment_failure'>",
      "description": "<brief explanation>",
      "estimated_loss_inr": <number>
    }
  ],
  "total_anomalies": <number>
}`;

  return callOllama(prompt, 'anomalies:0', 90000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 5. WEATHER — Current weather & conditions
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateWeather() {
  const { isoString } = getTimeContext();
  
  const prompt = `Generate current weather data for Salem, Tamil Nadu, India as of ${isoString}.

Return ONLY valid JSON:
{
  "timestamp": "${isoString}",
  "location": "Salem, Tamil Nadu, India",
  "data_source": "ollama_offline",
  "current": {
    "temp_c": <number: 26-42>,
    "humidity_pct": <number: 40-85>,
    "wind_speed_kmh": <number: 5-25>,
    "cloud_cover_pct": <number: 0-100>,
    "condition": "<'sunny'|'partly_cloudy'|'rainy'>"
  }
}`;

  return callOllama(prompt, 'weather:0', 90000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 6. FORECAST — Energy forecasting
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateForecast(zoneId = 'all', hoursAhead = 24) {
  const { isoString } = getTimeContext();
  
  const prompt = `Forecast energy consumption for ${zoneId === 'all' ? 'all 8 zones' : `zone ${zoneId}`} for the next ${hoursAhead} hours from ${isoString}.

Return ONLY valid JSON:
{
  "zone_id": "${zoneId}",
  "forecast_hours": ${hoursAhead},
  "generated_at": "${isoString}",
  "data_source": "ollama_offline",
  "forecast": [
    {
      "hour_ahead": <1-${hoursAhead}>,
      "forecasted_kw": <number>,
      "confidence_pct": <number: 70-95>
    }
    ... ${hoursAhead} entries
  ]
}`;

  return callOllama(prompt, `forecast:${zoneId}:${hoursAhead}`, 120000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 7. SCHEDULE — Optimize energy schedule
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateSchedule(body = {}) {
  const { isoString } = getTimeContext();
  
  const prompt = `Create an optimized energy schedule for ${body.zone_id || 'all zones'} for ${body.hours_ahead || 24} hours from ${isoString}.

Constraints: ${body.constraints || 'standard operation'}
Load constraints: ${body.load_constraints || 'normal'}

Return ONLY valid JSON:
{
  "zone_id": "${body.zone_id || 'all'}",
  "schedule_hours": ${body.hours_ahead || 24},
  "generated_at": "${isoString}",
  "data_source": "ollama_offline",
  "optimized_schedule": [
    {
      "hour": <0-${body.hours_ahead || 24}>,
      "recommended_load_kw": <number>,
      "hvac_setpoint": <number>,
      "lighting_reduction_pct": <number>,
      "estimated_savings_inr": <number>
    }
  ],
  "total_potential_savings_inr": <number>,
  "carbon_reduction_kg": <number>
}`;

  return callOllama(prompt, null, 120000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 8. HEALTH STATUS — System health check
// ═══════════════════════════════════════════════════════════════════════════════
export async function getHealthStatus() {
  try {
    const response = await axios.get(`${OLLAMA_BASE}/api/tags`, { timeout: 5000 });
    const models = response.data?.models?.map(m => m.name) || [];
    
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      ai_engine: 'Ollama (Offline LLM)',
      model: OLLAMA_MODEL,
      available_models: models,
      response_time_ms: 0,
    };
  } catch (e) {
    return {
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      ai_engine: 'Ollama (Offline LLM)',
      model: OLLAMA_MODEL,
      error: e.message,
      hint: 'Start Ollama: ollama serve',
    };
  }
}

export { ZONES };
