import cors from 'cors';
import express from 'express';
import { env } from './lib/env';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { authRouter } from './modules/auth/auth.routes';
import { adminCreaturesRouter, creaturesRouter } from './modules/creatures/creatures.routes';
import { oceansRouter } from './modules/oceans/oceans.routes';
import { progressRouter } from './modules/progress/progress.routes';
import { quizRouter } from './modules/quiz/quiz.routes';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

  app.use('/api/auth', authRouter);
  app.use('/api/oceans', oceansRouter);
  app.use('/api/creatures', creaturesRouter);
  app.use('/api/quiz', quizRouter);
  app.use('/api/progress', progressRouter);
  app.use('/api/admin/creatures', adminCreaturesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
