import { Router } from 'express';
import { getZones, getWeather, getDbStats } from '../controllers/utilsController.js';

const router = Router();

router.get('/zones',     getZones);
router.get('/weather',   getWeather);
router.get('/db/stats',  getDbStats);

export default router;
