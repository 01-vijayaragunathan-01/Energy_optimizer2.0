import { Router } from 'express';
import { getAnomalies, getAnomalyHistory, acknowledgeAnomaly, checkAnomalies } from '../controllers/anomalyController.js';

const router = Router();

router.get('/anomalies',                     getAnomalies);
router.post('/anomalies/check',              checkAnomalies);
router.get('/anomalies/history',             getAnomalyHistory);
router.patch('/anomalies/:id/acknowledge',   acknowledgeAnomaly);

export default router;
