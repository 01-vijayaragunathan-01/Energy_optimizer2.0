import { Router } from 'express';
import { getLive, getHistory, getDbHistory } from '../controllers/liveController.js';

const router = Router();

router.get('/live',         getLive);
router.get('/history',      getHistory);
router.get('/history/db',   getDbHistory);

export default router;
