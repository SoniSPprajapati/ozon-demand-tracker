import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { apiRouter } from './routes/apiRoutes.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.clientOrigin === '*' ? true : [env.clientOrigin, 'http://127.0.0.1:5173'] }));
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
