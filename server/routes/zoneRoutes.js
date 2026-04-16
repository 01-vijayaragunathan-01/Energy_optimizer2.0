import { Router } from 'express';
import { getZones, createZone } from '../controllers/zoneController.js';

const router = Router();

router.get('/zones', getZones);
router.post('/zones', createZone);

export default router;
