import { Request, Response, NextFunction } from 'express';
import { adminService } from '../services/admin.service.js';
import { kycService } from '../services/kyc.service.js';
import { transactionService } from '../services/transaction.service.js';
import { auditService } from '../services/audit.service.js';
import { sendSuccess } from '../utils/response.util.js';
import { KYCStatus, KYCType, TransactionType, TransactionStatus, AuditAction, AuditEntityType } from '@prisma/client';

export class AdminController {
  // Login
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const result = await adminService.login(email, password);

      // Log audit for login
      await auditService.logLogin(
        result.user.id,
        result.user.email,
        req.ip,
        req.headers['user-agent'] as string
      );

      sendSuccess(res, result, 'Login successful');
    } catch (error) {
      next(error);
    }
  }

  // Get current admin
  async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await adminService.getUserById(req.user!.userId);
      sendSuccess(res, user);
    } catch (error) {
      next(error);
    }
  }

  // Dashboard Stats
  async getDashboardStats(_req: Request, res: Response, next: NextFunction) {
    try {
      const stats = await adminService.getDashboardStats();
      sendSuccess(res, stats);
    } catch (error) {
      next(error);
    }
  }

  // Users
  async getUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string | undefined;

      const result = await adminService.getUsers(page, limit, search);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async getUserById(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await adminService.getUserById(req.params.id);
      sendSuccess(res, user);
    } catch (error) {
      next(error);
    }
  }

  async updateUser(req: Request, res: Response, next: NextFunction) {
    try {
      // Get old user data for audit log
      const oldUser = await adminService.getUserById(req.params.id);
      const user = await adminService.updateUser(req.params.id, req.body);

      // Log audit
      await auditService.logUserAction(
        req.user!.userId,
        req.user!.email || '',
        'UPDATE',
        req.params.id,
        `Updated user: ${user.email}`,
        oldUser,
        user
      );

      sendSuccess(res, user, 'User updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async toggleUserStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await adminService.toggleUserStatus(req.params.id);

      // Log audit
      await auditService.logUserAction(
        req.user!.userId,
        req.user!.email || '',
        'UPDATE',
        req.params.id,
        `${user.isActive ? 'Activated' : 'Deactivated'} user: ${user.email}`
      );

      sendSuccess(res, user, 'User status updated');
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      // Get user data for audit log before deleting
      const user = await adminService.getUserById(req.params.id);
      const result = await adminService.deleteUser(req.params.id);

      // Log audit
      await auditService.logUserAction(
        req.user!.userId,
        req.user!.email || '',
        'DELETE',
        req.params.id,
        `Deleted user: ${user.email}`,
        user,
        null
      );

      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  // Projects
  async getProjects(req: Request, res: Response, next: NextFunction) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string | undefined;

      const result = await adminService.getProjects(page, limit, search);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async getProjectById(req: Request, res: Response, next: NextFunction) {
    try {
      const project = await adminService.getProjectById(req.params.id);
      sendSuccess(res, project);
    } catch (error) {
      next(error);
    }
  }

  async createProject(req: Request, res: Response, next: NextFunction) {
    try {
      const project = await adminService.createProject(req.body);

      // Log audit
      await auditService.logProjectAction(
        req.user!.userId,
        req.user!.email || '',
        'CREATE',
        project.id,
        `Created project: ${project.name}`,
        null,
        project
      );

      res.status(201).json({ success: true, data: project, message: 'Project created successfully' });
    } catch (error) {
      next(error);
    }
  }

  async updateProject(req: Request, res: Response, next: NextFunction) {
    try {
      // Get old project data for audit log
      const oldProject = await adminService.getProjectById(req.params.id);
      const project = await adminService.updateProject(req.params.id, req.body);

      // Log audit
      await auditService.logProjectAction(
        req.user!.userId,
        req.user!.email || '',
        'UPDATE',
        project.id,
        `Updated project: ${project.name}`,
        oldProject,
        project
      );

      sendSuccess(res, project, 'Project updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async deleteProject(req: Request, res: Response, next: NextFunction) {
    try {
      // Get project data for audit log before deleting
      const project = await adminService.getProjectById(req.params.id);
      const result = await adminService.deleteProject(req.params.id);

      // Log audit
      await auditService.logProjectAction(
        req.user!.userId,
        req.user!.email || '',
        'DELETE',
        req.params.id,
        `Deleted project: ${project.name}`,
        project,
        null
      );

      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  // Change Password
  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { currentPassword, newPassword } = req.body;
      const result = await adminService.changePassword(
        req.user!.userId,
        currentPassword,
        newPassword
      );
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  // ============ KYC ============
  async getKYCSubmissions(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        status: req.query.status as KYCStatus | undefined,
        type: req.query.type as KYCType | undefined,
        search: req.query.search as string | undefined,
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 10,
      };
      const result = await kycService.getAll(filters);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async getKYCById(req: Request, res: Response, next: NextFunction) {
    try {
      const submission = await kycService.getById(req.params.id);
      sendSuccess(res, submission);
    } catch (error) {
      next(error);
    }
  }

  async approveKYC(req: Request, res: Response, next: NextFunction) {
    try {
      const { notes } = req.body;
      const submission = await kycService.approve(req.params.id, req.user!.userId, notes);

      // Log audit
      await auditService.logKYCAction(
        req.user!.userId,
        req.user!.email || '',
        'APPROVE',
        req.params.id,
        `Approved KYC submission for ${submission.fullName}`
      );

      sendSuccess(res, submission, 'KYC approved successfully');
    } catch (error) {
      next(error);
    }
  }

  async rejectKYC(req: Request, res: Response, next: NextFunction) {
    try {
      const { reason, notes } = req.body;
      const submission = await kycService.reject(req.params.id, req.user!.userId, reason, notes);

      // Log audit
      await auditService.logKYCAction(
        req.user!.userId,
        req.user!.email || '',
        'REJECT',
        req.params.id,
        `Rejected KYC submission for ${submission.fullName}: ${reason}`
      );

      sendSuccess(res, submission, 'KYC rejected');
    } catch (error) {
      next(error);
    }
  }

  async getKYCStats(_req: Request, res: Response, next: NextFunction) {
    try {
      const stats = await kycService.getStats();
      sendSuccess(res, stats);
    } catch (error) {
      next(error);
    }
  }

  // ============ Transactions ============
  async getTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        type: req.query.type as TransactionType | undefined,
        status: req.query.status as TransactionStatus | undefined,
        isFlagged: req.query.flagged === 'true' ? true : req.query.flagged === 'false' ? false : undefined,
        userId: req.query.userId as string | undefined,
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        search: req.query.search as string | undefined,
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 10,
      };
      const result = await transactionService.getAll(filters);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async getTransactionById(req: Request, res: Response, next: NextFunction) {
    try {
      const transaction = await transactionService.getById(req.params.id);
      sendSuccess(res, transaction);
    } catch (error) {
      next(error);
    }
  }

  async flagTransaction(req: Request, res: Response, next: NextFunction) {
    try {
      const { reason } = req.body;
      const transaction = await transactionService.flag(req.params.id, req.user!.userId, reason);

      // Log audit
      await auditService.logTransactionAction(
        req.user!.userId,
        req.user!.email || '',
        'FLAG',
        req.params.id,
        `Flagged transaction: ${reason}`,
        { reason }
      );

      sendSuccess(res, transaction, 'Transaction flagged');
    } catch (error) {
      next(error);
    }
  }

  async unflagTransaction(req: Request, res: Response, next: NextFunction) {
    try {
      const transaction = await transactionService.unflag(req.params.id);

      // Log audit
      await auditService.logTransactionAction(
        req.user!.userId,
        req.user!.email || '',
        'UNFLAG',
        req.params.id,
        'Unflagged transaction'
      );

      sendSuccess(res, transaction, 'Transaction unflagged');
    } catch (error) {
      next(error);
    }
  }

  async getTransactionStats(_req: Request, res: Response, next: NextFunction) {
    try {
      const stats = await transactionService.getStats();
      sendSuccess(res, stats);
    } catch (error) {
      next(error);
    }
  }

  // ============ Audit Logs ============
  async getAuditLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        action: req.query.action as AuditAction | undefined,
        entityType: req.query.entityType as AuditEntityType | undefined,
        entityId: req.query.entityId as string | undefined,
        adminId: req.query.adminId as string | undefined,
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 20,
      };
      const result = await auditService.getAll(filters);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async getAuditLogsByEntity(req: Request, res: Response, next: NextFunction) {
    try {
      const { entityType, entityId } = req.params;
      const logs = await auditService.getByEntity(entityType as AuditEntityType, entityId);
      sendSuccess(res, logs);
    } catch (error) {
      next(error);
    }
  }

  async getRecentAuditLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const logs = await auditService.getRecent(limit);
      sendSuccess(res, logs);
    } catch (error) {
      next(error);
    }
  }

  async getAuditStats(_req: Request, res: Response, next: NextFunction) {
    try {
      const stats = await auditService.getStats();
      sendSuccess(res, stats);
    } catch (error) {
      next(error);
    }
  }
}

export const adminController = new AdminController();
