import { getAI } from './aiClient.js';
import { getDBStatus } from '../db.js';
import Schedule from '../models/Schedule.js';
import Anomaly from '../models/Anomaly.js';
import EnergyReading from '../models/EnergyReading.js';
import KPISnapshot from '../models/KPISnapshot.js';

export const getZones = async (req, res) => {
  try {
    res.json(await getAI('/api/zones'));
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getWeather = async (req, res) => {
  try {
    res.json(await getAI('/api/weather'));
  } catch (e) {
    res.status(502).json({ error: 'AI engine unavailable', detail: e.message });
  }
};

export const getDbStats = async (req, res) => {
  if (!getDBStatus()) return res.json({ connected: false });
  try {
    const [scheduleCount, anomalyCount, readingCount, kpiCount] = await Promise.all([
      Schedule.countDocuments(),
      Anomaly.countDocuments(),
      EnergyReading.countDocuments(),
      KPISnapshot.countDocuments(),
    ]);
    res.json({ connected: true, scheduleCount, anomalyCount, readingCount, kpiCount, timestamp: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
