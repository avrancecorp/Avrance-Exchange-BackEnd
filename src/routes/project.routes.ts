import { Router } from 'express';
import * as projectController from '../controllers/project.controller.js';

const router = Router();

router.get('/', projectController.getAllProjects);
router.get('/:id', projectController.getProjectById);

export default router;
