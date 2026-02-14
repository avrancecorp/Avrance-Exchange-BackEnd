import { Router } from 'express';
import * as uploadController from '../controllers/upload.controller.js';
import { authenticate, requireAdmin } from '../middlewares/index.js';

const router = Router();

// Public asset upload (requires authentication)
router.post(
  '/public/presign',
  authenticate,
  uploadController.getPublicUploadUrl
);

// KYC document upload (requires authentication)
router.post(
  '/kyc/presign',
  authenticate,
  uploadController.getKycUploadUrl
);

// Get KYC document URL (admin only)
router.get(
  '/kyc/document/:fileKey',
  authenticate,
  requireAdmin,
  uploadController.getKycDocumentUrl
);

export default router;
