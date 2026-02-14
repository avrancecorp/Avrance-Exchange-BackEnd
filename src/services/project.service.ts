import { prisma } from '../lib/index.js';
import { logger } from '../lib/index.js';
import { cacheService, CACHE_TTL, CACHE_KEYS } from './cache.service.js';

class ProjectService {
  // Get all projects (CACHED - 5 min TTL)
  async getAllProjects() {
    const cacheKey = cacheService.buildKey(CACHE_KEYS.PROJECT_LIST, 'all');

    return cacheService.getOrSet(
      cacheKey,
      async () => {
        const projects = await prisma.project.findMany({
          orderBy: { createdAt: 'desc' },
        });
        logger.info({ count: projects.length }, 'Fetched all projects');
        return projects;
      },
      CACHE_TTL.PROJECT_LIST
    );
  }

  // Get project by ID (CACHED - 5 min TTL)
  async getProjectById(id: string) {
    const cacheKey = cacheService.buildKey(CACHE_KEYS.PROJECT_LIST, id);

    return cacheService.getOrSet(
      cacheKey,
      async () => {
        const project = await prisma.project.findUnique({
          where: { id },
        });

        if (!project) {
          return null;
        }

        logger.info({ projectId: id }, 'Fetched project by ID');
        return project;
      },
      CACHE_TTL.PROJECT_LIST
    );
  }

  // Get projects by asset type (CACHED)
  async getProjectsByAssetType(assetType: string) {
    const cacheKey = cacheService.buildKey(CACHE_KEYS.PROJECT_LIST, 'type', assetType);

    return cacheService.getOrSet(
      cacheKey,
      async () => {
        const projects = await prisma.project.findMany({
          where: { assetType },
          orderBy: { createdAt: 'desc' },
        });
        return projects;
      },
      CACHE_TTL.PROJECT_LIST
    );
  }

  // Get projects by status (CACHED)
  async getProjectsByStatus(status: string) {
    const cacheKey = cacheService.buildKey(CACHE_KEYS.PROJECT_LIST, 'status', status);

    return cacheService.getOrSet(
      cacheKey,
      async () => {
        const projects = await prisma.project.findMany({
          where: { status },
          orderBy: { createdAt: 'desc' },
        });
        return projects;
      },
      CACHE_TTL.PROJECT_LIST
    );
  }
}

export const projectService = new ProjectService();
