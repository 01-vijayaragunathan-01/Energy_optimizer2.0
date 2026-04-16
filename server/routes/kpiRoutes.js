import { Router } from 'express';
import { getKPIs, getKPIHistory } from '../controllers/kpiController.js';

const router = Router();

router.get('/kpis',          getKPIs);
router.get('/kpis/history',  getKPIHistory);

export default router;
