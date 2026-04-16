import { Router } from 'express';
import { ingestEnergy, getEnergyHistory } from '../controllers/energyController.js';

const router = Router();

router.post('/energy/ingest', ingestEnergy);
router.get('/energy/:zoneId/history', getEnergyHistory);

export default router;
