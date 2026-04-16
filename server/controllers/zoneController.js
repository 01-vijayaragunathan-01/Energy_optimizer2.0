import Zone from '../models/Zone.js';
import { getDBStatus } from '../db.js';
import { getAI } from './aiClient.js';

export const getZones = async (req, res) => {
  try {
    if (getDBStatus()) {
      const zones = await Zone.find().sort({ zone_id: 1 });
      if (zones.length > 0) {
        return res.json(zones);
      }
    }
    // Fallback to Python engine if DB empty/offline
    const data = await getAI('/api/zones');
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};

export const createZone = async (req, res) => {
  if (!getDBStatus()) return res.status(503).json({ error: 'DB offline' });
  try {
    const zone = new Zone(req.body);
    await zone.save();
    res.status(201).json(zone);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
