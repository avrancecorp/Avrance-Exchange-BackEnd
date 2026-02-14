import type { Request, Response, NextFunction } from 'express';
import { projectService } from '../services/project.service.js';
import { sendSuccess } from '../utils/index.js';
import { HTTP_STATUS } from '../config/index.js';

export const getAllProjects = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { assetType, status } = req.query;

    let projects;

    if (assetType && typeof assetType === 'string') {
      projects = await projectService.getProjectsByAssetType(assetType);
    } else if (status && typeof status === 'string') {
      projects = await projectService.getProjectsByStatus(status);
    } else {
      projects = await projectService.getAllProjects();
    }

    sendSuccess(res, HTTP_STATUS.OK, { projects });
  } catch (error) {
    next(error);
  }
};

export const getProjectById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const project = await projectService.getProjectById(id);

    if (!project) {
      sendSuccess(res, HTTP_STATUS.NOT_FOUND, null, 'Project not found');
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, { project });
  } catch (error) {
    next(error);
  }
};
