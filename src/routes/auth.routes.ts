import { Router } from 'express';
import { authController } from '../controllers/index.js';
import { validate, authenticate } from '../middlewares/index.js';
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/index.js';

const router = Router();

router.post(
  '/register',
  validate(registerSchema),
  authController.register
);

router.post(
  '/login',
  validate(loginSchema),
  authController.login
);

router.post(
  '/verify-email',
  validate(verifyEmailSchema),
  authController.verifyEmail
);

router.post(
  '/forgot-password',
  validate(forgotPasswordSchema),
  authController.forgotPassword
);

router.post(
  '/reset-password',
  validate(resetPasswordSchema),
  authController.resetPassword
);

router.get(
  '/me',
  authenticate,
  authController.getCurrentUser
);

// Phone verification routes
router.post(
  '/phone/send-otp',
  authenticate,
  authController.sendPhoneVerification
);

router.post(
  '/phone/verify',
  authenticate,
  authController.verifyPhone
);

router.post(
  '/phone/resend-otp',
  authenticate,
  authController.resendPhoneVerification
);

// Email OTP verification routes
router.post(
  '/email/send-otp',
  authenticate,
  authController.sendEmailVerification
);

router.post(
  '/email/verify-otp',
  authenticate,
  authController.verifyEmailOTPController
);

router.post(
  '/email/resend-otp',
  authenticate,
  authController.resendEmailVerification
);

// Update phone number
router.put(
  '/phone/update',
  authenticate,
  authController.updatePhoneNumber
);

export default router;
