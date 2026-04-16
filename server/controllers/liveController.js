import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import EnergyReading from '../models/EnergyReading.js';

// In-memory cache
let cache = null;
let cachedAt = null;
const TTL = 15_000; // 15s
let lastSavedAt = 0;

const isFresh = () => cachedAt && (Date.now() - cachedAt) < TTL;

export const getLive = async (req, res) => {
  const t0 = Date.now();
  try {
    if (isFresh()) {
      return res.json({ ...cache, cached: true, latency_ms: Date.now() - t0 });
    }
    const data = await getAI('/api/building/live');
    cache = data; cachedAt = Date.now();

    // Save to Atlas every 5 minutes
    if (getDBStatus() && (Date.now() - lastSavedAt) > 5 * 60_000) {
      lastSavedAt = Date.now();
      EnergyReading.create({
        building_id:           data.building_id,
        timestamp:             new Date(data.timestamp),
        outdoor_temp_c:        data.outdoor_temp_c,
        total_kw:              data.total_kw,
        grid_carbon_intensity: data.grid_carbon_intensity,
        weather_source:        data.weather_source || 'simulated',
        zones:                 data.zones,
      }).catch(e => console.warn('[DB] EnergyReading save failed:', e.message));
    }

    res.json({ ...data, cached: false, latency_ms: Date.now() - t0 });
  } catch (e) {
    if (cache) return res.json({ ...cache, cached: true, stale: true, latency_ms: Date.now() - t0 });
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getDbHistory = async (req, res) => {
  if (!getDBStatus()) return res.json({ source: 'none', records: [], message: 'DB offline' });
  try {
    const limit   = parseInt(req.query.limit) || 168;
    const records = await EnergyReading
      .find({ building_id: 'HQ-TOWER-01' })
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
    res.json({ source: 'mongodb', total: records.length, records: records.reverse() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const getHistory = async (req, res) => {
  try {
    const data = await getAI('/api/building/history', {
      zone_id: req.query.zone_id || 'all',
      hours:   req.query.hours   || 168,
    });
    res.json(data);
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};
