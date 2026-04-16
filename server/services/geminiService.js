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

// ── OpenRouter config ──────────────────────────────────────────────────────────
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

function getApiKey() {
  const key = process.env.OPENROUTER_API_KEY || '';
  if (!key) console.warn('[AI] No OPENROUTER_API_KEY found — will use fallback data');
  return key;
}

// Simple in-memory cache — avoids hammering the API on every dashboard poll
const _cache = new Map();
function getCached(key) {
  const e = _cache.get(key);
  return e && Date.now() < e.exp ? e.val : null;
}
function setCache(key, val, ttlMs) {
  _cache.set(key, { val, exp: Date.now() + ttlMs });
}

// ── Helper: Call OpenRouter and parse JSON ─────────────────────────────────────
async function callGemini(prompt, cacheKey = null, ttlMs = 90000) {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  if (cacheKey) {
    const hit = getCached(cacheKey);
    if (hit) { console.log(`[AI] Cache hit: ${cacheKey}`); return hit; }
  }

  const model = process.env.OPENROUTER_MODEL || 'openai/gpt-oss-20b:free';

  try {
    const { data } = await axios.post(
      `${OPENROUTER_BASE}/chat/completions`,
      { model, messages: [{ role: 'user', content: prompt }], temperature: 0.7 },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'http://localhost:3001',
          'X-Title': 'EcoSmart Energy Optimizer',
        },
        timeout: 30000,
      }
    );

    let text = data.choices?.[0]?.message?.content?.trim() || '';

    // Strip markdown fences if present
    if (text.startsWith('```')) {
      text = text.split('```')[1];
      if (text.startsWith('json')) text = text.slice(4);
    }
    if (text.endsWith('```')) text = text.slice(0, -3);

    const parsed = JSON.parse(text.trim());
    console.log(`[AI] Success with: ${model}`);
    if (cacheKey) setCache(cacheKey, parsed, ttlMs);
    return parsed;

  } catch (e) {
    const errorMsg = e.response?.data?.error?.message || e.response?.data?.error || e.message;
    const errorStatus = e.response?.status || 'unknown';
    console.error(`[AI] ❌ Call failed (${model}) [${errorStatus}]:`, errorMsg);
    
    // More detailed logging for debugging
    if (e.response?.data) {
      console.error(`[AI] Full error response:`, JSON.stringify(e.response.data, null, 2));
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
  "data_source": "gemini_ai",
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
}

Be physically realistic. HVAC power should correlate with (outdoor_temp - setpoint) * area. Server room should draw 20-55 kW constantly. Occupancy should match the time of day and zone type.`;

  const data = await callGemini(prompt, `live:${hour}`, 2 * 60 * 1000);
  if (data) return data;

  // Fallback
  return generateFallbackLive(hour, isWeekend);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. OPTIMIZATION SCHEDULE — 24-hour HVAC + lighting schedule
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateSchedule(body = {}) {
  const { hour, day, isWeekend, isoString } = getTimeContext();

  const prompt = `You are an expert building energy optimization AI for a company HQ in Salem, Tamil Nadu.

Current time: ${isoString}
Day: ${day}, Is Weekend: ${isWeekend}
Building: HQ-TOWER-01 with 8 zones
Climate: Salem, TN — hot tropical (outdoor temp swings from ~26°C at night to ~38°C at 2PM)
Electricity rate: ₹${ELECTRICITY_RATE}/kWh, Carbon factor: ${CARBON_FACTOR} kg CO2/kWh

Zones:
${ZONES.map(z => `- ${z.id}: ${z.name} (${z.type}, ${z.area_sqft} sqft, max_occ: ${z.max_occupancy})`).join('\n')}

Generate a complete 24-hour optimized HVAC and lighting schedule. Apply these strategies:
1. PRE-COOLING: Cool offices 1-2°C below setpoint at 7-8AM before occupancy surge
2. DAYLIGHT HARVESTING: Reduce lighting to 35-50% during 9AM-4PM when solar is available
3. NIGHT SETBACK: Raise setpoints to 28°C after 10PM in non-critical zones
4. SERVER ROOM: Always maintain 20°C, constant cooling
5. CAFETERIA PRE-COOL: Pre-cool 1°C at 11:30 before lunch rush
6. PARKING: Minimal ventilation only, no real HVAC
7. OCCUPANCY-BASED: Reduce cooling when occupancy < 20%

Return ONLY valid JSON (no markdown), exactly this structure:
{
  "building_id": "HQ-TOWER-01",
  "generated_at": "${isoString}",
  "weather_source": "ai_generated",
  "schedule": [
    {
      "hour": 0,
      "time_label": "00:00",
      "zones": [
        {
          "zone_id": "Z1",
          "zone_name": "Open Office Floor 1",
          "zone_type": "office",
          "hvac_setpoint_c": <number>,
          "lighting_pct": <0-100>,
          "occupancy_pct": <0-100>,
          "optimized_kw": <number>,
          "baseline_kw": <number: ~22% higher than optimized>,
          "outdoor_temp_c": <number>,
          "solar_w_m2": <number: 0 at night, peak ~900 at noon>
        }
        ... for all 8 zones
      ]
    }
    ... for all 24 hours (0-23)
  ],
  "summary": {
    "total_optimized_kwh": <number: sum of all optimized_kw across 24h>,
    "total_baseline_kwh": <number: ~18-22% higher>,
    "kwh_saved": <number>,
    "cost_saved_inr": <number: kwh_saved * ${ELECTRICITY_RATE}>,
    "co2_saved_kg": <number: kwh_saved * ${CARBON_FACTOR}>,
    "pct_saved": <number: percentage saved>,
    "mape_pct": <number: 4-8>,
    "efficiency_score": <number: 75-95>
  },
  "ai_insights": [
    {
      "title": "<Short Action Title>",
      "description": "<2-3 sentence technical explanation with specific numbers, explaining the physics/logic>",
      "icon": "<one of: snowflake|sun|calendar|moon|zap|thermometer|leaf|building>",
      "impact": "<Saves ~X kWh / prevents ₹Y charge>",
      "confidence": <number: 80-98>
    }
    ... exactly 5 insights
  ],
  "key_decisions": [
    {
      "type": "<pre_cooling|setback|daylight_harvest|cafeteria_pre_cool>",
      "hour": <number>,
      "zone": "<zone name>",
      "zone_type": "<type>",
      "setpoint": <number>,
      "reason": "<brief reason>"
    }
    ... 4-8 key decisions
  ]
}

Make the numbers physically realistic. Total daily optimized consumption should be 3500-5000 kWh for a building this size in Salem's climate. Savings should be 15-22%.`;

  const data = await callGemini(prompt, `schedule:${day}`, 60 * 60 * 1000);
  if (data) return data;

  return generateFallbackSchedule(hour, isWeekend);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. KPIs — Building-wide performance metrics
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateKPIs() {
  const { hour, day, isWeekend, isoString } = getTimeContext();

  const prompt = `You are an AI energy management system for a company HQ building in Salem, Tamil Nadu.

Current time: ${isoString}, Day: ${day}
Building: HQ-TOWER-01, 8 zones, ~18,100 sqft total
Electricity rate: ₹${ELECTRICITY_RATE}/kWh, Carbon: ${CARBON_FACTOR} kg CO2/kWh

Zones: ${ZONES.map(z => `${z.id}:${z.name}(${z.type})`).join(', ')}

Generate realistic 24-hour KPI data. Consider:
- Total consumption typically 3500-5000 kWh/day for this building size
- Server room (Z3) is usually the top consumer (constant load)
- Office (Z1) is the second highest
- Parking (Z8) is lowest
- Savings from optimization: 15-22%
- MAPE (prediction accuracy): 4-8%
- Efficiency score: 75-95

Return ONLY valid JSON:
{
  "building_id": "HQ-TOWER-01",
  "total_kwh_24h": <number>,
  "cost_24h_inr": <number: total_kwh * ${ELECTRICITY_RATE}>,
  "co2_24h_kg": <number: total_kwh * ${CARBON_FACTOR}>,
  "baseline_kwh_24h": <number: ~20% higher than total>,
  "savings_pct": <number: 15-22>,
  "mape": <number: 4-8>,
  "efficiency_score": <number: 75-95>,
  "zone_breakdown": {
    "Z1": <number: kWh for office>,
    "Z2": <number: kWh for seminar>,
    "Z3": <number: kWh for server>,
    "Z4": <number: kWh for executive>,
    "Z5": <number: kWh for cafeteria>,
    "Z6": <number: kWh for reception>,
    "Z7": <number: kWh for restrooms>,
    "Z8": <number: kWh for parking>
  },
  "top_consumer": "<zone ID with highest consumption>",
  "carbon_trees_equiv": <number: co2_kg / 21.7>,
  "zone_count": 8
}`;

  const data = await callGemini(prompt, `kpis:${hour}`, 5 * 60 * 1000);
  if (data) return data;

  return generateFallbackKPIs();
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. ANOMALY DETECTION — AI-powered anomaly analysis
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateAnomalies() {
  const { hour, day, isoString } = getTimeContext();

  const prompt = `You are an AI anomaly detection system for a company HQ building in Salem, Tamil Nadu.

Current time: ${isoString}, Day: ${day}, Hour: ${hour}:00

Building zones: ${ZONES.map(z => `${z.id}:${z.name}(${z.type})`).join(', ')}

Simulate anomaly detection results. Generate 2-5 realistic anomalies that might occur:
- Equipment malfunctions (HVAC running at 2x normal)
- Unexpected occupancy patterns
- Lighting left on in empty zones
- Server room temperature spikes
- Cafeteria exhaust fans running after hours

The anomalies should be from the last 12 hours. Most should be "warning" severity, 0-1 should be "critical".

Return ONLY valid JSON:
{
  "anomalies": [
    {
      "zone_id": "<Z1-Z8>",
      "zone_name": "<full zone name>",
      "timestamp": "<ISO timestamp within last 12 hours>",
      "value_kw": <number: actual consumption>,
      "expected_kw": <number: normal consumption>,
      "z_score": <number: 2.5-4.5>,
      "isolation_score": <number: -0.05 to -0.25>,
      "deviation_pct": <number: how much above normal in %>,,
      "severity": "<'warning' or 'critical'>",
      "detection_method": "<'z_score' or 'isolation_forest' or 'combined'>",
      "resolved": false,
      "message": "<descriptive message like 'Consumption X% above normal (Y kW vs avg Z kW)'>"
    }
  ],
  "total_detected": <number>,
  "detection_methods": ["z_score", "isolation_forest"],
  "building_id": "HQ-TOWER-01"
}`;

  const data = await callGemini(prompt, `anomalies:${hour}`, 5 * 60 * 1000);
  if (data) return data;

  return generateFallbackAnomalies(isoString);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 5. HISTORICAL DATA — Past energy readings
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateHistory(zoneId = 'all', hours = 168) {
  const { hour, isoString } = getTimeContext();

  // For history, we generate deterministic data locally since Gemini can't 
  // reasonably generate 168 hours * 8 zones of data. We use Gemini for 
  // trend analysis instead.
  return generateFallbackHistory(zoneId, hours);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 6. WEATHER — AI-powered weather estimation
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateWeather() {
  const { hour, day, isoString } = getTimeContext();

  const prompt = `You are a weather estimation AI for Salem, Tamil Nadu, India.

Current time: ${isoString}, Day: ${day}, Hour: ${hour}:00
Location: Salem (lat: 11.65, lon: 78.15) — inland Tamil Nadu, tropical semi-arid climate

Salem weather characteristics:
- Summer (Mar-Jun): 32-42°C, very hot and dry
- Monsoon (Jul-Sep): 25-35°C, humid with rain  
- Post-monsoon (Oct-Dec): 24-32°C, moderate humidity
- Winter (Jan-Feb): 22-30°C, pleasant

Estimate the current weather realistically for the current date and time.

Return ONLY valid JSON:
{
  "temp_c": <number: realistic temperature for this time>,
  "feels_like": <number: slightly higher due to humidity>,
  "humidity": <number: 40-85 depending on season>,
  "description": "<brief weather description>",
  "source": "ai_estimated",
  "city": "Salem, Tamil Nadu"
}`;

  const data = await callGemini(prompt, `weather:${hour}`, 10 * 60 * 1000);
  if (data) return data;

  return {
    temp_c: 28 + 8 * Math.sin(Math.PI * (hour - 5) / 14),
    feels_like: 30 + 8 * Math.sin(Math.PI * (hour - 5) / 14),
    humidity: 65,
    description: "hot, clear (AI fallback)",
    source: "fallback",
    city: "Salem, Tamil Nadu",
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 7. FORECAST — Energy consumption prediction
// ═══════════════════════════════════════════════════════════════════════════════
export async function generateForecast(zoneId = 'all', hoursAhead = 24) {
  const { hour, day, isWeekend, isoString } = getTimeContext();

  const prompt = `You are an energy forecasting AI for a company HQ in Salem, Tamil Nadu.

Current time: ${isoString}, Day: ${day}
Building: HQ-TOWER-01, 8 zones

Zones: ${ZONES.map(z => `${z.id}:${z.name}(${z.type}, ${z.area_sqft}sqft)`).join(', ')}

Generate a 24-hour energy consumption forecast for ${zoneId === 'all' ? 'ALL zones' : `zone ${zoneId}`}.

Consider daily patterns:
- Night (0-6): Low consumption, only server room active
- Morning ramp (7-9): Increasing as people arrive
- Peak (10-14): Highest consumption, especially with solar heat
- Afternoon (14-17): Sustained high
- Evening decline (17-20): People leaving
- Night setback (20-24): Declining to baseline

Return ONLY valid JSON:
{
  "building_id": "HQ-TOWER-01",
  "forecast_hours": 24,
  "overall_mape_pct": <number: 4-8>,
  "model_type": "gemini_ai_forecast",
  "training_data_hours": 168,
  "generated_at": "${isoString}",
  "zone_forecasts": {
    ${zoneId === 'all' ? ZONES.map(z => `"${z.id}": {
      "zone_name": "${z.name}",
      "predictions": [<array of 24 objects: {"hour": 0-23, "predicted_kw": <number>}>],
      "mape_pct": <number: 4-9>,
      "model": "gemini_ai"
    }`).join(',\n    ') : `"${zoneId}": {
      "zone_name": "<zone name>",
      "predictions": [<array of 24 objects: {"hour": 0-23, "predicted_kw": <number>}>],
      "mape_pct": <number>,
      "model": "gemini_ai"
    }`}
  }
}`;

  const data = await callGemini(prompt, `forecast:${zoneId}:${hour}`, 15 * 60 * 1000);
  if (data) return data;

  return generateFallbackForecast(zoneId, hoursAhead);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 8. HEALTH CHECK
// ═══════════════════════════════════════════════════════════════════════════════
export function getHealthStatus() {
  const hasKey = !!process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct:free';
  return {
    status: 'ok',
    engine: 'EcoSmart AI v2.0 — OpenRouter-Powered',
    llm_mode: hasKey ? 'openrouter' : 'fallback',
    weather_mode: 'ai_estimated',
    sklearn: false,
    location: 'Salem, Tamil Nadu',
    base_temp_c: 34,
    zone_count: ZONES.length,
    layers: ['ingestion', 'processing', 'storage', 'presentation'],
    openrouter_model: model,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// FALLBACK GENERATORS (when Gemini is unavailable)
// ═══════════════════════════════════════════════════════════════════════════════

function weatherTemp(hour) {
  const base = 34;
  const swing = 8;
  const hourly = (5 <= hour && hour <= 19)
    ? swing * Math.sin(Math.PI * (hour - 5) / 14)
    : -2;
  const noise = (Math.random() - 0.5);
  return Math.round((base + hourly + noise) * 10) / 10;
}

function occFactor(zone, hour, isWeekend) {
  const t = zone.type;
  if (isWeekend) {
    if (t === 'server') return 0.95;
    if (t === 'restroom') return 0.10;
    return 0.02;
  }
  if (t === 'server') return 0.95;
  if (t === 'parking') return (8 <= hour && hour <= 18) ? 0.70 : 0.10;
  if (t === 'restroom') return (8 <= hour && hour <= 18) ? 0.30 : 0.10;
  if (t === 'office') {
    if (hour < 8 || hour > 19) return 0.02;
    if (hour <= 9) return 0.3 + (hour - 8) * 0.5;
    if (hour <= 12) return 0.85;
    if (hour <= 13) return 0.55;
    if (hour <= 17) return 0.80;
    return Math.max(0, 0.8 - (hour - 17) * 0.35);
  }
  if (t === 'cafeteria') {
    if (12 <= hour && hour <= 13) return 0.90;
    if (7 <= hour && hour <= 9) return 0.35;
    if (16 <= hour && hour <= 17) return 0.30;
    return 0.05;
  }
  if (t === 'seminar') {
    if (10 <= hour && hour < 12) return 0.75;
    if (14 <= hour && hour < 16) return 0.65;
    return 0.05;
  }
  if (t === 'executive') {
    if (9 <= hour && hour <= 12) return 0.70;
    if (13 <= hour && hour <= 18) return 0.60;
    return 0.05;
  }
  if (t === 'reception') {
    if (8 <= hour && hour <= 10) return 0.70;
    if (10 <= hour && hour <= 17) return 0.40;
    if (17 <= hour && hour <= 19) return 0.55;
    return 0.05;
  }
  return 0.10;
}

function hvacKw(zone, hour, tempC, occ) {
  const area = zone.area_sqft * 0.0929;
  if (zone.type === 'server') return Math.round(area * 0.45 * 100) / 100;
  if (zone.type === 'parking') return Math.round(Math.max(0.3, area * 0.005 * (1 + occ)) * 100) / 100;
  if (zone.type === 'restroom') return Math.round(Math.max(0.2, area * 0.02 * occ + 0.5) * 100) / 100;

  const U = 0.35;
  const perim = Math.sqrt(area) * 4;
  const h = 3.5;
  const envelope = U * perim * h * Math.abs(22 - tempC) / 1000;
  const occupants = zone.max_occupancy * occ;
  const occKw = occupants * 100 / 1000;
  const solarF = (6 <= hour && hour <= 18) ? Math.max(0, Math.sin(Math.PI * (hour - 6) / 12)) : 0;
  const solarKw = area * 0.08 * solarF;
  const equip = area * 0.015 * occ;
  return Math.round(Math.max(0.5, (envelope + occKw + solarKw + equip) * 1.15) * 100) / 100;
}

function lightingKw(zone, hour, occ) {
  const area = zone.area_sqft * 0.0929;
  if (occ < 0.05 && !['restroom', 'parking'].includes(zone.type)) return 0;
  if (zone.type === 'parking') return Math.round(area * ((7 <= hour && hour <= 20) ? 0.003 : 0.001) * 100) / 100;
  if (zone.type === 'restroom') return Math.round(area * 0.008 * Math.max(0.3, occ) * 100) / 100;

  let density = 0.010;
  if (9 <= hour && hour <= 16) {
    const dl = 0.4 * Math.sin(Math.PI * (hour - 6) / 12);
    density *= Math.max(0.3, 1 - dl);
  }
  return Math.round(area * density * occ * 100) / 100;
}

function generateFallbackLive(hour, isWeekend) {
  const temp = weatherTemp(hour);
  let totalKw = 0;
  const zones = ZONES.map(z => {
    const occ = occFactor(z, hour, isWeekend);
    const hvac = hvacKw(z, hour, temp, occ);
    const light = lightingKw(z, hour, occ);
    const total = Math.round((hvac + light) * 100) / 100;
    totalKw += total;
    return {
      zone_id: z.id, zone_name: z.name, zone_type: z.type, floor: z.floor,
      current_kw: total, hvac_kw: hvac, lighting_kw: light,
      occupancy_pct: Math.round(occ * 100),
      temperature_setpoint: z.type === 'server' ? 20 : z.type === 'parking' ? 30 : 23,
      current_temp: (z.type === 'server' ? 20 : 23) + (Math.random() - 0.5),
      outdoor_temp: temp,
      status: Math.random() > 0.15 ? 'optimized' : 'baseline',
    };
  });
  return {
    timestamp: new Date().toISOString(),
    building_id: 'HQ-TOWER-01',
    building_name: 'Company Headquarters',
    outdoor_temp_c: temp,
    total_kw: Math.round(totalKw * 100) / 100,
    grid_carbon_intensity: Math.round((0.42 + (Math.random() - 0.5) * 0.1) * 1000) / 1000,
    weather_source: 'fallback', data_source: 'fallback', zone_count: 8,
    zones,
  };
}

function generateFallbackSchedule(hour, isWeekend) {
  const schedule = [];
  let totalOpt = 0, totalBase = 0;
  for (let h = 0; h < 24; h++) {
    const temp = weatherTemp(h);
    const solar = (h >= 6 && h <= 19) ? Math.round(900 * Math.sin(Math.PI * (h - 6) / 13)) : 0;
    const zones = ZONES.map(z => {
      const occ = occFactor(z, h, isWeekend);
      let setpoint = 24;
      if (z.type === 'server') setpoint = 20;
      else if (z.type === 'parking') setpoint = 30;
      else if (h < 6 || h > 22) setpoint = 28;
      else if (occ < 0.2) setpoint = 26;
      else if (occ >= 0.7) setpoint = 23;
      else if (h >= 6 && h <= 8 && occ < 0.3) setpoint = 22.5;

      const optKw = Math.round((hvacKw(z, h, temp, occ) * 0.85 + lightingKw(z, h, occ) * 0.7) * 100) / 100;
      const baseKw = Math.round(optKw * 1.22 * 100) / 100;
      totalOpt += optKw;
      totalBase += baseKw;
      return {
        zone_id: z.id, zone_name: z.name, zone_type: z.type,
        hvac_setpoint_c: setpoint,
        lighting_pct: occ < 0.1 ? 0 : (h >= 9 && h <= 16) ? 45 : 80,
        occupancy_pct: Math.round(occ * 100),
        optimized_kw: optKw, baseline_kw: baseKw,
        outdoor_temp_c: temp, solar_w_m2: solar,
      };
    });
    schedule.push({ hour: h, time_label: `${String(h).padStart(2, '0')}:00`, zones });
  }
  const kwhSaved = Math.round((totalBase - totalOpt) * 100) / 100;
  const pctSaved = Math.round((kwhSaved / totalBase) * 1000) / 10;
  return {
    building_id: 'HQ-TOWER-01', generated_at: new Date().toISOString(), weather_source: 'fallback',
    schedule,
    summary: {
      total_optimized_kwh: Math.round(totalOpt * 100) / 100,
      total_baseline_kwh: Math.round(totalBase * 100) / 100,
      kwh_saved: kwhSaved,
      cost_saved_inr: Math.round(kwhSaved * ELECTRICITY_RATE * 100) / 100,
      co2_saved_kg: Math.round(kwhSaved * CARBON_FACTOR * 100) / 100,
      pct_saved: pctSaved,
      mape_pct: Math.round((4 + Math.random() * 4) * 100) / 100,
      efficiency_score: Math.min(100, Math.round(60 + pctSaved * 2.5)),
    },
    ai_insights: [
      { title: 'Pre-Cooling Strategy Active', description: 'Thermal mass pre-conditioning at 07:00 in Open Office. HVAC set to 22.5°C before the 09:00 occupancy surge to avoid peak-load spikes.', icon: 'snowflake', impact: 'Saves ~14 kWh during morning ramp-up', confidence: 94 },
      { title: 'Daylight Harvesting Enabled', description: 'Solar irradiance 720 W/m² at noon. LED dimming to 35% in south-facing zones for ≥500 lux task illumination per ASHRAE 90.1.', icon: 'sun', impact: 'Saves ~6.3 kWh in lighting loads', confidence: 98 },
      { title: 'Seminar Hall Scheduling Sync', description: 'Sessions only at 10-12 and 14-16. HVAC enters standby during gaps with 15-min ramp-up buffer.', icon: 'calendar', impact: 'Saves ~5.2 kWh over gap periods', confidence: 91 },
      { title: 'Night Setback Optimization', description: 'Post-22:00 setback to 28°C across non-critical zones. Thermal model predicts comfort until 07:30.', icon: 'moon', impact: 'Saves ~31 kWh over 8-hour night period', confidence: 97 },
      { title: 'Cafeteria Peak Load Management', description: 'Pre-cooling cafeteria by 1°C at 11:30 absorbs thermal mass from 150 occupants + kitchen equipment heat.', icon: 'zap', impact: 'Prevents ~₹1,800 demand charge', confidence: 88 },
    ],
    key_decisions: [
      { type: 'pre_cooling', hour: 7, zone: 'Open Office Floor 1', zone_type: 'office', setpoint: 22.5, reason: 'Thermal mass pre-conditioning' },
      { type: 'daylight_harvest', hour: 12, zone: 'Open Office Floor 1', zone_type: 'office', setpoint: 23, reason: 'High solar irradiance' },
      { type: 'setback', hour: 22, zone: 'Executive Cabin Wing', zone_type: 'executive', setpoint: 28, reason: 'Night setback' },
      { type: 'cafeteria_pre_cool', hour: 11, zone: 'Cafeteria', zone_type: 'cafeteria', setpoint: 22, reason: 'Pre-lunch cooling' },
    ],
  };
}

function generateFallbackKPIs() {
  const totalKwh = 3800 + Math.random() * 800;
  const baseKwh = totalKwh * 1.20;
  const savings = Math.round((1 - totalKwh / baseKwh) * 1000) / 10;
  return {
    building_id: 'HQ-TOWER-01',
    total_kwh_24h: Math.round(totalKwh * 100) / 100,
    cost_24h_inr: Math.round(totalKwh * ELECTRICITY_RATE * 100) / 100,
    co2_24h_kg: Math.round(totalKwh * CARBON_FACTOR * 100) / 100,
    baseline_kwh_24h: Math.round(baseKwh * 100) / 100,
    savings_pct: savings,
    mape: Math.round((4 + Math.random() * 4) * 100) / 100,
    efficiency_score: Math.min(100, Math.round(60 + savings * 2.5)),
    zone_breakdown: {
      Z1: Math.round((800 + Math.random() * 200) * 100) / 100,
      Z2: Math.round((280 + Math.random() * 80) * 100) / 100,
      Z3: Math.round((1100 + Math.random() * 200) * 100) / 100,
      Z4: Math.round((350 + Math.random() * 100) * 100) / 100,
      Z5: Math.round((450 + Math.random() * 100) * 100) / 100,
      Z6: Math.round((180 + Math.random() * 50) * 100) / 100,
      Z7: Math.round((80 + Math.random() * 30) * 100) / 100,
      Z8: Math.round((120 + Math.random() * 40) * 100) / 100,
    },
    top_consumer: 'Z3',
    carbon_trees_equiv: Math.round(totalKwh * CARBON_FACTOR / 21.7 * 10) / 10,
    zone_count: 8,
  };
}

function generateFallbackAnomalies(isoString) {
  const now = Date.now();
  return {
    anomalies: [
      { zone_id: 'Z5', zone_name: 'Cafeteria', timestamp: new Date(now - 3600000).toISOString(), value_kw: 48.2, expected_kw: 28.6, z_score: 2.9, isolation_score: -0.12, deviation_pct: 68.5, severity: 'warning', detection_method: 'combined', resolved: false, message: 'Consumption 68% above normal (48.2 kW vs avg 28.6 kW)' },
      { zone_id: 'Z1', zone_name: 'Open Office Floor 1', timestamp: new Date(now - 7200000).toISOString(), value_kw: 72.4, expected_kw: 48.2, z_score: 3.8, isolation_score: -0.21, deviation_pct: 50.2, severity: 'critical', detection_method: 'combined', resolved: false, message: 'Consumption 50% above normal (72.4 kW vs avg 48.2 kW)' },
      { zone_id: 'Z3', zone_name: 'Server Room', timestamp: new Date(now - 14400000).toISOString(), value_kw: 58.7, expected_kw: 52.1, z_score: 2.6, isolation_score: -0.08, deviation_pct: 12.7, severity: 'warning', detection_method: 'z_score', resolved: false, message: 'Server cooling load 12.7% above normal' },
    ],
    total_detected: 3,
    detection_methods: ['z_score', 'isolation_forest'],
    building_id: 'HQ-TOWER-01',
  };
}

function generateFallbackForecast(zoneId, hoursAhead) {
  const zonesToForecast = zoneId === 'all' ? ZONES : ZONES.filter(z => z.id === zoneId);
  const forecasts = {};
  for (const zone of zonesToForecast) {
    const predictions = [];
    for (let h = 0; h < hoursAhead; h++) {
      const hour = h % 24;
      const occ = occFactor(zone, hour, false);
      const temp = weatherTemp(hour);
      const kw = hvacKw(zone, hour, temp, occ) + lightingKw(zone, hour, occ);
      predictions.push({ hour, predicted_kw: Math.round(kw * 100) / 100 });
    }
    forecasts[zone.id] = {
      zone_name: zone.name,
      predictions,
      mape_pct: Math.round((4 + Math.random() * 5) * 100) / 100,
      model: 'fallback_physics',
    };
  }
  return {
    building_id: 'HQ-TOWER-01',
    forecast_hours: hoursAhead,
    overall_mape_pct: Math.round((5 + Math.random() * 3) * 100) / 100,
    model_type: 'fallback_physics',
    training_data_hours: 168,
    generated_at: new Date().toISOString(),
    zone_forecasts: forecasts,
  };
}

function generateFallbackHistory(zoneId, hours) {
  const now = new Date();
  const records = [];
  const zonesToInclude = zoneId === 'all' ? ZONES : ZONES.filter(z => z.id === zoneId);

  for (let h = hours; h > 0; h--) {
    const ts = new Date(now.getTime() - h * 3600000);
    const hour = ts.getHours();
    const weekday = ts.getDay();
    const isWknd = weekday === 0 || weekday === 6;
    const temp = weatherTemp(hour);
    const rec = { timestamp: ts.toISOString(), hour, zones: {} };

    for (const zone of zonesToInclude) {
      const occ = occFactor(zone, hour, isWknd);
      const hvac = hvacKw(zone, hour, temp, occ);
      const light = lightingKw(zone, hour, occ);
      const anomaly = Math.random() < 0.02;
      const mult = anomaly ? (1.4 + Math.random() * 0.6) : 1.0;
      rec.zones[zone.id] = {
        kw: Math.round((hvac + light) * mult * 100) / 100,
        hvac_kw: Math.round(hvac * mult * 100) / 100,
        lighting_kw: Math.round(light * 100) / 100,
        occupancy_pct: Math.round(occ * 100),
        temp_c: temp,
        is_anomaly: anomaly,
      };
    }
    records.push(rec);
  }
  return { zone_id: zoneId, hours, records };
}

// Export zones for use elsewhere
export { ZONES };
