import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './db.js';
import { attachUser, csrfGuard } from './auth.js';
import { api } from './api.js';
import { admin } from './admin.js';
import { startBackupSchedule } from './backup.js';

const app = express();
const root = path.dirname(fileURLToPath(import.meta.url));
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: null
    }
  },
  crossOriginEmbedderPolicy: false
}));

app.use(express.json({ limit: '50kb' }));
app.use(attachUser);
app.use('/api', csrfGuard, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api/admin', admin);
app.use('/api', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use(express.static(path.join(root, '..', 'public'), { maxAge: 0, extensions: ['html'] }));
app.get('*', (_req, res) => res.sendFile(path.join(root, '..', 'public', 'index.html')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.status && err.status < 500 ? err.message : 'Something went wrong' });
});

startBackupSchedule();

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`BubbleMC site running on http://localhost:${port}`));
