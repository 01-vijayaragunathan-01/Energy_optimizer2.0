import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { connectDB } from './db.js';

// Load env from server/.env first, then fallback to repo root .env
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });
// Fallback: allow a root-level .env when running from repo root
dotenv.config();

// Routes
import healthRoutes   from './routes/healthRoutes.js';
import liveRoutes     from './routes/liveRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import anomalyRoutes  from './routes/anomalyRoutes.js';
import kpiRoutes      from './routes/kpiRoutes.js';
import utilsRoutes    from './routes/utilsRoutes.js';
import zoneRoutes     from './routes/zoneRoutes.js';
import energyRoutes   from './routes/energyRoutes.js';
import weatherRoutes  from './routes/weatherRoutes.js';
import authRoutes     from './routes/authRoutes.js';

// CRON helpers (imported lazily to avoid circular at startup)
import { refreshScheduleCache } from './controllers/scheduleController.js';
import { refreshAnomalyCache }  from './controllers/anomalyController.js';

const app  = express();
const PORT = process.env.PORT || 3001;

// Socket.IO setup
const httpServer = createServer(app);
export const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

i.on('connection', (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);
  socket.on('disconnect', () => console.log(`[SOCKET] Client disconnected: ${socket.id}`));
});

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// Response-time header
app.use((req, res, next) => {
  const t0 = Date.now();
  res.on('finish', () => {
    if (!res.headersSent) return;
    try { res.setHeader('X-Response-Time', `${Date.now() - t0}ms`); } catch {}
  });
  next();
});

// ── Mount routes under /api ───────────────────────────────────────────────────
app.use('/api', healthRoutes);
app.use('/api', liveRoutes);
app.use('/api', scheduleRoutes);
app.use('/api', anomalyRoutes);
app.use('/api', kpiRoutes);
app.use('/api', utilsRoutes);
app.use('/api', zoneRoutes);
app.use('/api', energyRoutes);
app.use('/api', weatherRoutes);
app.use('/api/auth', authRoutes);

// 404 fallback
app.use((req, res) => res.status(404).json({ error: `Route ${req.path} not found` }));

// ── CRONs ─────────────────────────────────────────────────────────────────────
// Every hour — refresh optimization schedule
cron.schedule('0 * * * *', () => {
  console.log('[CRON] Hourly schedule refresh...');
  refreshScheduleCache();
});

// Every 5 minutes — refresh anomaly detection
cron.schedule('*/5 * * * *', () => {
  refreshAnomalyCache();
});

// ── Start ─────────────────────────────────────────────────────────────────────
const start = async () => {
  await connectDB();
  
  // Start the 30s ingestion simulator dynamically
  import('./simulator.js');

  httpServer.listen(PORT, () => {
    const model = process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct:free';
    const hasKey = !!process.env.OPENROUTER_API_KEY;
    console.log(`[SERVER] EcoSmart API Gateway on http://localhost:${PORT}`);
    console.log(`[SERVER] AI Engine: OpenRouter (${hasKey ? 'key configured — ' + model : 'NO KEY — using fallback'})`);
    if (!hasKey) {
      console.warn('[SERVER] Missing OPENROUTER_API_KEY. Set it in server/.env or repo root .env and restart the server.');
    }
    console.log(`[SERVER] Layers: INGESTION → PROCESSING → STORAGE → PRESENTATION`);
  });

  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[SERVER] Port ${PORT} is already in use.`);
      console.error(`[SERVER] Run: Get-NetTCPConnection -LocalPort ${PORT} | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`);
      process.exit(1);
    } else {
      throw err;
    }
  });
};

start();