import { prisma } from '../lib/prisma.js';
import { ApiError } from '../errors/ApiError.js';
import { hashPassword, verifyPassword } from '../utils/password.util.js';
import { generateAccessToken } from '../utils/jwt.util.js';

export class AdminService {
  // Admin Login
  async login(email: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw ApiError.unauthorized('Invalid credentials');
    }

    if (user.role !== 'ADMIN') {
      throw ApiError.forbidden('Admin access required');
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Account is deactivated');
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      throw ApiError.unauthorized('Invalid credentials');
    }

    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    };
  }

  // Dashboard Stats
  async getDashboardStats() {
    const [totalUsers, totalProjects, activeUsers, verifiedUsers, recentUsers] =
      await Promise.all([
        prisma.user.count(),
        prisma.project.count(),
        prisma.user.count({ where: { isActive: true } }),
        prisma.user.count({ where: { emailVerified: true } }),
        prisma.user.findMany({
          take: 5,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            emailVerified: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
      ]);

    return {
      totalUsers,
      totalProjects,
      activeUsers,
      verifiedUsers,
      recentUsers,
    };
  }

  // Get Users with pagination
  async getUsers(page: number, limit: number, search?: string) {
    const skip = (page - 1) * limit;

    const where = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' as const } },
            { firstName: { contains: search, mode: 'insensitive' as const } },
            { lastName: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          emailVerified: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: users,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // Get User by ID
  async getUserById(id: string) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }

  // Update User
  async updateUser(id: string, data: { firstName?: string; lastName?: string }) {
    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  // Toggle User Status
  async toggleUserStatus(id: string) {
    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  // Delete User
  async deleteUser(id: string) {
    const user = await prisma.user.findUnique({ where: { id } });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (user.role === 'ADMIN') {
      throw ApiError.badRequest('Cannot delete admin user');
    }

    await prisma.user.delete({ where: { id } });
    return { message: 'User deleted successfully' };
  }

  // Get Projects with pagination
  async getProjects(page: number, limit: number, search?: string) {
    const skip = (page - 1) * limit;

    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { issuerName: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.project.count({ where }),
    ]);

    return {
      data: projects,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // Get Project by ID
  async getProjectById(id: string) {
    const project = await prisma.project.findUnique({ where: { id } });

    if (!project) {
      throw ApiError.notFound('Project not found');
    }

    return project;
  }

  // Create Project
  async createProject(data: {
    name: string;
    description?: string;
    imageUrl?: string;
    assetType: string;
    status: string;
    term: string;
    totalSupply: string;
    apy: string;
    amount: string;
    issuerName: string;
    issuerAvatar?: string;
  }) {
    return prisma.project.create({ data });
  }

  // Update Project
  async updateProject(id: string, data: Partial<{
    name: string;
    description: string;
    imageUrl: string;
    assetType: string;
    status: string;
    term: string;
    totalSupply: string;
    apy: string;
    amount: string;
    issuerName: string;
    issuerAvatar: string;
  }>) {
    const project = await prisma.project.findUnique({ where: { id } });

    if (!project) {
      throw ApiError.notFound('Project not found');
    }

    return prisma.project.update({ where: { id }, data });
  }

  // Delete Project
  async deleteProject(id: string) {
    const project = await prisma.project.findUnique({ where: { id } });

    if (!project) {
      throw ApiError.notFound('Project not found');
    }

    await prisma.project.delete({ where: { id } });
    return { message: 'Project deleted successfully' };
  }

  // Change Password
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    const isPasswordValid = await verifyPassword(currentPassword, user.passwordHash);
    if (!isPasswordValid) {
      throw ApiError.badRequest('Current password is incorrect');
    }

    const newPasswordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash },
    });

    return { message: 'Password changed successfully' };
  }
}

export const adminService = new AdminService();
