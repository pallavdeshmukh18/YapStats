import { Router } from 'express';
import { FEATURES } from '../validators/ai.schemas.js';
import { createAIController } from '../controllers/ai.controller.js';
import { createLimit } from '../middleware/rate-limits.js';
import { routeLabel } from '../middleware/request-context.js';
import { validateAI } from '../middleware/validate-ai.js';

export function aiRoutes(dependencies) {
  const router = Router();
  const controller = createAIController(dependencies);
  const limit = createLimit(dependencies.config.aiRateLimit, dependencies.config.rateWindowMs);
  router.get('/capabilities', routeLabel('capabilities'), controller.capabilities);
  for (const feature of FEATURES) router.post(`/${feature}`, routeLabel(feature), limit, validateAI(feature), controller.generate(feature));
  return router;
}
