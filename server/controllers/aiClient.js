// ── Gemini-powered AI client (replaces Python FastAPI proxy) ──────────────────
// All AI functions now run directly via Google Gemini API — no Python needed.

import {
  generateLiveSnapshot,
  generateSchedule,
  generateKPIs,
  generateAnomalies,
  generateHistory,
  generateWeather,
  generateForecast,
  getHealthStatus,
  ZONES,
} from '../services/geminiService.js';

// GET-style calls (replaces old getAI that hit Python)
export const getAI = async (path, params = {}) => {
  switch (path) {
    case '/health':
      return getHealthStatus();

    case '/api/building/live':
      return generateLiveSnapshot();

    case '/api/building/history':
      return generateHistory(params.zone_id || 'all', parseInt(params.hours) || 168);

    case '/api/zones':
      return ZONES;

    case '/api/kpis':
      return generateKPIs();

    case '/api/anomalies':
      return generateAnomalies();

    case '/api/weather':
      return generateWeather();

    default:
      throw new Error(`Unknown AI path: ${path}`);
  }
};

// POST-style calls (replaces old postAI that hit Python)
export const postAI = async (path, body = {}) => {
  switch (path) {
    case '/api/optimize':
      return generateSchedule(body);

    case '/api/forecast':
      return generateForecast(body.zone_id || 'all', body.hours_ahead || 24);

    case '/api/anomaly-detect':
      return generateAnomalies();

    default:
      throw new Error(`Unknown AI path: ${path}`);
  }
};
