import { Router } from 'express';
import * as service from './oceans.service';

export const oceansRouter = Router();

oceansRouter.get('/', async (_req, res, next) => {
  try {
    res.json({ oceans: await service.listOceans() });
  } catch (err) {
    next(err);
  }
});

oceansRouter.get('/:slug', async (req, res, next) => {
  try {
    res.json({ ocean: await service.getOcean(req.params.slug) });
  } catch (err) {
    next(err);
  }
});
