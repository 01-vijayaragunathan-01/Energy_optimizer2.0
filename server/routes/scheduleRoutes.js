import { Router } from 'express';
import { optimize, getScheduleHistory, generateSchedule, getLatestSchedule } from '../controllers/scheduleController.js';

const router = Router();

router.post('/optimize',         optimize);
router.post('/schedule/generate', generateSchedule);
router.get('/schedule/latest',   getLatestSchedule);
router.get('/schedules',         getScheduleHistory);
router.get('/schedules',   getScheduleHistory);

export default router;
