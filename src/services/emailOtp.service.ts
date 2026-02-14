import { prisma } from '../lib/prisma.js';
import { emailService } from './email.service.js';

// OTP expiry time in minutes
const OTP_EXPIRY_MINUTES = 10;

/**
 * Generate a random 6-digit OTP
 */
const generateOTP = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Send OTP to email address
 */
export const sendEmailOTP = async (userId: string, email: string): Promise<{ success: boolean; message: string }> => {
  try {
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // Get user's first name for personalization
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true },
    });

    // Store OTP in database
    await prisma.emailVerification.upsert({
      where: { userId },
      update: {
        email,
        otp,
        expiresAt,
        verified: false,
      },
      create: {
        userId,
        email,
        otp,
        expiresAt,
      },
    });

    // Send email
    const sent = await emailService.sendVerificationOTP(email, otp, user?.firstName);

    if (!sent) {
      // For development, log OTP if email fails
      console.log(`[DEV] Email OTP for ${email}: ${otp}`);
      return { success: true, message: 'OTP generated (Email disabled in dev mode)' };
    }

    return { success: true, message: 'Verification code sent to your email' };
  } catch (error) {
    console.error('Failed to send email OTP:', error);
    return { success: false, message: 'Failed to send verification code' };
  }
};

/**
 * Verify email OTP
 */
export const verifyEmailOTP = async (userId: string, otp: string): Promise<{ success: boolean; message: string }> => {
  try {
    const verification = await prisma.emailVerification.findUnique({
      where: { userId },
    });

    if (!verification) {
      return { success: false, message: 'No verification code found. Please request a new code.' };
    }

    if (verification.verified) {
      return { success: false, message: 'Email already verified' };
    }

    if (new Date() > verification.expiresAt) {
      return { success: false, message: 'Verification code expired. Please request a new one.' };
    }

    if (verification.otp !== otp) {
      return { success: false, message: 'Invalid verification code' };
    }

    // Mark as verified
    await prisma.emailVerification.update({
      where: { userId },
      data: { verified: true },
    });

    // Update user's email verified status
    await prisma.user.update({
      where: { id: userId },
      data: {
        emailVerified: true,
      },
    });

    return { success: true, message: 'Email verified successfully' };
  } catch (error) {
    console.error('Failed to verify email OTP:', error);
    return { success: false, message: 'Verification failed' };
  }
};

/**
 * Resend email OTP
 */
export const resendEmailOTP = async (userId: string): Promise<{ success: boolean; message: string }> => {
  try {
    const verification = await prisma.emailVerification.findUnique({
      where: { userId },
    });

    if (!verification) {
      return { success: false, message: 'No previous verification request found' };
    }

    if (verification.verified) {
      return { success: false, message: 'Email already verified' };
    }

    return sendEmailOTP(userId, verification.email);
  } catch (error) {
    console.error('Failed to resend email OTP:', error);
    return { success: false, message: 'Failed to resend verification code' };
  }
};
