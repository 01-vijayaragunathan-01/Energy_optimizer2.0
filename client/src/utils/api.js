// ─── Real API (proxied through Vite proxy → Node :3001 → FastAPI :8000) ───────
const BASE = '/api';

export const api = {
  getHealth:          ()               => fetch(`${BASE}/health`).then(r => r.json()),
  getLive:            ()               => fetch(`${BASE}/live`).then(r => r.json()),
  getHistory:         (zone='all', h=168) => fetch(`${BASE}/history?zone_id=${zone}&hours=${h}`).then(r => r.json()),
  
  // Schedule
  optimize:           (body = {})      => fetch(`${BASE}/schedule/generate`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(r => r.json()),
  generateSchedule:   (body = {})      => fetch(`${BASE}/schedule/generate`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(r => r.json()),
  getLatestSchedule:  ()               => fetch(`${BASE}/schedule/latest`).then(r => r.json()),
  getScheduleHistory: (limit=10)       => fetch(`${BASE}/schedules?limit=${limit}`).then(r => r.json()),

  // Anomalies
  getAnomalies:       ()               => fetch(`${BASE}/anomalies`).then(r => r.json()),
  checkAnomalies:     ()               => fetch(`${BASE}/anomalies/check`, { method:'POST' }).then(r => r.json()),
  getAnomalyHistory:  (days=7)         => fetch(`${BASE}/anomalies/history?days=${days}`).then(r => r.json()),
  acknowledgeAnomaly: (id)             => fetch(`${BASE}/anomalies/${id}/acknowledge`, { method:'PATCH' }).then(r => r.json()),

  // KPIs & Zones
  getKPIs:            ()               => fetch(`${BASE}/kpis`).then(r => r.json()),
  getZones:           ()               => fetch(`${BASE}/zones`).then(r => r.json()),
  
  // Weather
  getWeather:         ()               => fetch(`${BASE}/weather`).then(r => r.json()),
  
  // Auth
  register: async (body = {}) => {
    const r = await fetch(`${BASE}/auth/register`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Registration failed');
    return data;
  },
  login: async (body = {}) => {
    const r = await fetch(`${BASE}/auth/login`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Login failed');
    return data;
  },
};

// ─── Mock fallbacks (used when backend is unreachable) ────────────────────────
export const mockLive = () => ({
  timestamp: new Date().toISOString(),
  building_id: "HQ-TOWER-01",
  outdoor_temp_c: 36.2,
  total_kw: 184.7,
  grid_carbon_intensity: 0.82,
  weather_source: "simulated",
  zones: [
    { zone_id:"Z1", zone_name:"Open Office Floor 1",  zone_type:"office",     current_kw:48.2,  hvac_kw:32.1, lighting_kw:16.1, occupancy_pct:78, temperature_setpoint:23.0, current_temp:23.2, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z2", zone_name:"Seminar Hall",         zone_type:"seminar",    current_kw:12.4,  hvac_kw:9.8,  lighting_kw:2.6,  occupancy_pct:40, temperature_setpoint:22.5, current_temp:22.6, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z3", zone_name:"Server Room",          zone_type:"server",     current_kw:52.1,  hvac_kw:40.2, lighting_kw:1.9,  occupancy_pct:5,  temperature_setpoint:20.0, current_temp:20.1, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z4", zone_name:"Executive Cabin Wing", zone_type:"executive",  current_kw:28.6,  hvac_kw:19.4, lighting_kw:9.2,  occupancy_pct:55, temperature_setpoint:23.5, current_temp:23.3, outdoor_temp:36.2, status:"baseline"  },
    { zone_id:"Z5", zone_name:"Cafeteria",            zone_type:"cafeteria",  current_kw:32.8,  hvac_kw:24.1, lighting_kw:8.7,  occupancy_pct:85, temperature_setpoint:24.0, current_temp:24.2, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z6", zone_name:"Reception & Lobby",    zone_type:"reception",  current_kw:10.6,  hvac_kw:7.9,  lighting_kw:2.7,  occupancy_pct:30, temperature_setpoint:22.0, current_temp:22.1, outdoor_temp:36.2, status:"optimized" },
    { zone_id:"Z7", zone_name:"Restrooms & Common",   zone_type:"restroom",   current_kw:4.2,   hvac_kw:3.1,  lighting_kw:1.1,  occupancy_pct:20, temperature_setpoint:26.0, current_temp:26.2, outdoor_temp:36.2, status:"baseline"  },
    { zone_id:"Z8", zone_name:"Parking Basement",     zone_type:"parking",    current_kw:8.5,   hvac_kw:2.1,  lighting_kw:6.4,  occupancy_pct:10, temperature_setpoint:30.0, current_temp:30.5, outdoor_temp:36.2, status:"baseline"  },
  ],
});

export const mockKPIs = () => ({
  total_kwh_24h: 4420, cost_24h_inr: 37570, co2_24h_kg: 3625,
  baseline_kwh_24h: 5392, savings_pct: 18.2, mape: 6.4, efficiency_score: 84,
  carbon_trees_equiv: 167, top_consumer: "Z3",
});

export const mockAnomalies = () => ({
  anomalies: [
    { zone_id:"Z5", zone_name:"Cafeteria", timestamp:new Date(Date.now()-3600000).toISOString(), value_kw:48.2, expected_kw:28.6, z_score:2.9, isolation_score:-0.12, severity:"warning",  detection_method:"combined", message:"Consumption 68% above normal" },
    { zone_id:"Z1", zone_name:"Open Office Floor 1", timestamp:new Date(Date.now()-7200000).toISOString(), value_kw:72.4, expected_kw:48.2, z_score:3.8, isolation_score:-0.21, severity:"critical", detection_method:"combined", message:"Consumption 50% above normal" },
  ],
  total_detected: 2,
  detection_methods: ["z_score", "isolation_forest"],
});

export const mockSchedule = () => {
  const data = mockLive();
  const zones = data.zones.map(z => z.zone_id);
  const zoneNames = Object.fromEntries(data.zones.map(z => [z.zone_id, z.zone_name]));
  const zoneTypes = Object.fromEntries(data.zones.map(z => [z.zone_id, z.zone_type]));
  
  const schedule = Array.from({length:24},(_,h) => ({
    hour: h, time_label: `${String(h).padStart(2,'0')}:00`,
    zones: zones.map(zid => {
      const occ      = zid==="Z3" ? 5 : (h>=8&&h<=18) ? (30+Math.random()*60) : 5;
      const setpoint = zid==="Z3" ? 20 : occ<15 ? 28 : occ<40 ? 25 : 23;
      const kw       = zid==="Z3" ? 52 : (occ/100*40+5+Math.random()*4);
      return {
        zone_id:zid, zone_name:zoneNames[zid], zone_type:zoneTypes[zid],
        hvac_setpoint_c:setpoint, lighting_pct:occ<10?0:(h>=9&&h<=16)?45:80,
        occupancy_pct:Math.round(occ), optimized_kw:Math.round(kw*10)/10,
        baseline_kw:Math.round(kw*1.22*10)/10,
        outdoor_temp_c:28+8*Math.sin(Math.PI*(h-6)/13),
        solar_w_m2:h>=6&&h<=19?Math.round(900*Math.sin(Math.PI*(h-6)/13)):0,
      };
    }),
  }));
  return {
    building_id:"HQ-TOWER-01", generated_at:new Date().toISOString(),
    weather_source:"simulated",
    schedule,
    summary:{ total_optimized_kwh:4420,total_baseline_kwh:5392,kwh_saved:972,cost_saved_inr:8262,co2_saved_kg:798,pct_saved:18.2,mape_pct:6.4,efficiency_score:84 },
    ai_insights:[
      { title:"Pre-Cooling Strategy Active",   description:"Thermal mass pre-conditioning at 07:00. HVAC set to 22.5°C — 1.5° below comfort — to absorb building thermal mass before the 09:00 occupancy surge per ASHRAE 55.",          icon:"snowflake", impact:"Saves ~14 kWh during morning ramp-up", confidence:94 },
    ],
    key_decisions:[],
  };
};

export const mockHistory = () => {
  const records = Array.from({length:168},(_,i) => {
    const h  = i % 24;
    const ts = new Date(Date.now()-(167-i)*3600000);
    return {
      timestamp:ts.toISOString(), hour:h,
      zones:{
        Z1:{ kw:30+20*Math.sin(Math.PI*(h-6)/12)+Math.random()*5, occupancy_pct:h>=8&&h<=18?70:5, temp_c:35 },
      },
    };
  });
  return { zone_id:"all", hours:168, records };
};
