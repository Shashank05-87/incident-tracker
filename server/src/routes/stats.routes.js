import { Router } from 'express';

import { getStats } from '../controllers/stats.controller.js';
import { validate } from '../middleware/validate.js';
import * as schemas from '../validators/stats.schemas.js';

const router = Router();

router.get('/', validate({ query: schemas.statsQuery }), getStats);

export default router;
