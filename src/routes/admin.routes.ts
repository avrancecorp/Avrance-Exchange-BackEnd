import { Router } from 'express';
import { adminController } from '../controllers/admin.controller.js';
import { adminAuthenticate } from '../middlewares/adminAuth.middleware.js';

const router = Router();

// Public route - Admin login
router.post('/login', adminController.login);

// Protected routes - require admin authentication
router.use(adminAuthenticate);

// Admin profile
router.get('/me', adminController.getMe);
router.post('/change-password', adminController.changePassword);

// Dashboard
router.get('/dashboard', adminController.getDashboardStats);

// Users
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);
router.put('/users/:id', adminController.updateUser);
router.patch('/users/:id/status', adminController.toggleUserStatus);
router.delete('/users/:id', adminController.deleteUser);

// Projects
router.get('/projects', adminController.getProjects);
router.get('/projects/:id', adminController.getProjectById);
router.post('/projects', adminController.createProject);
router.put('/projects/:id', adminController.updateProject);
router.delete('/projects/:id', adminController.deleteProject);

// KYC
router.get('/kyc', adminController.getKYCSubmissions);
router.get('/kyc/stats', adminController.getKYCStats);
router.get('/kyc/:id', adminController.getKYCById);
router.post('/kyc/:id/approve', adminController.approveKYC);
router.post('/kyc/:id/reject', adminController.rejectKYC);

// Transactions
router.get('/transactions', adminController.getTransactions);
router.get('/transactions/stats', adminController.getTransactionStats);
router.get('/transactions/:id', adminController.getTransactionById);
router.post('/transactions/:id/flag', adminController.flagTransaction);
router.post('/transactions/:id/unflag', adminController.unflagTransaction);

// Audit Logs
router.get('/audit-logs', adminController.getAuditLogs);
router.get('/audit-logs/stats', adminController.getAuditStats);
router.get('/audit-logs/recent', adminController.getRecentAuditLogs);
router.get('/audit-logs/:entityType/:entityId', adminController.getAuditLogsByEntity);

export default router;
