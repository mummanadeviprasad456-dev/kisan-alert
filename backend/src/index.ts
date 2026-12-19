import './config/env';
import express from 'express';
import cors from 'cors';
import path from 'path';
import routes from './routes';

const app = express();
const PORT = process.env.PORT || 5000;

// Serve local uploads folder
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// ─── Middleware ───────────────────────────────────────────────────
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
].filter(Boolean) as string[];

const LOCAL_LAN_ORIGIN_REGEX =
  /^http:\/\/(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}):5173$/;

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (
      !process.env.VERCEL &&
      process.env.NODE_ENV !== 'production' &&
      LOCAL_LAN_ORIGIN_REGEX.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));


// ─── Request Logging ─────────────────────────────────────────────
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} | ${req.method} ${req.path}`);
  next();
});

// ─── Routes ──────────────────────────────────────────────────────
app.use('/api', routes);

// ─── Root ────────────────────────────────────────────────────────
app.get('/', (_req, res) => {
  res.json({
    name: 'Kisan Alert API',
    version: '1.0.0',
    docs: '/api/health',
  });
});

// ─── Error Handler ───────────────────────────────────────────────
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err.message);
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File size exceeds the 10MB limit.' });
  }
  const status = typeof err?.status === 'number' ? err.status : 500;
  res.status(status).json({
    error: err.message || 'Internal Server Error',
  });
});

// ─── Start Server ────────────────────────────────────────────────
if (!process.env.VERCEL) {
  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`
    🌾 ════════════════════════════════════════════
       Kisan Alert API Server
       Running on http://0.0.0.0:${PORT} (localhost:${PORT})
       Health: http://localhost:${PORT}/api/health
    🌾 ════════════════════════════════════════════
    `);
  });
}

export default app;
