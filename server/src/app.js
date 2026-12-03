import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { apiRouter } from './routes/apiRoutes.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: (origin, cb) => {
        if (
          !origin ||
          env.clientOrigin === '*' ||
          origin === env.clientOrigin ||
          origin === 'http://127.0.0.1:5173' ||
          /^https:\/\/[a-z0-9-]+-\d+\.app\.github\.dev$/i.test(origin)
        ) {
          return cb(null, true);
        }
        return cb(new Error(`CORS blocked for origin: ${origin}`));
      },
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', apiRouter);

  app.use((err, req, res, _next) => {
    const status = err.status || 500;
    res.status(status).json({
      error: err.message || 'Internal Server Error',
    });
  });

  return app;
}
