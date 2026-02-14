import { Router } from 'express';
import * as userController from '../controllers/user.controller.js';
import { authenticate } from '../middlewares/index.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Dashboard overview
router.get('/dashboard', userController.getDashboard);

// Portfolio
router.get('/portfolio', userController.getPortfolio);

// Portfolio history for charts
router.get('/portfolio/history', userController.getHistory);

// Holdings
router.get('/holdings', userController.getHoldings);

// Transactions
router.get('/transactions', userController.getTransactions);

// Transaction stats
router.get('/transactions/stats', userController.getStats);

// Get KYC status
router.get('/kyc/status', userController.getKycStatus);

// Submit KYC documents
router.post('/kyc/submit', userController.submitKycDocuments);

// Update profile
router.put('/profile', userController.updateProfile);

export default router;
