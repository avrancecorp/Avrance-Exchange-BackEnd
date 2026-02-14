import twilio from 'twilio';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

// Initialize Twilio client
const twilioClient = env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN
  ? twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN)
  : null;

// Log Twilio initialization status
if (twilioClient) {
  console.log('✓ Twilio client initialized successfully');
  console.log('  Account SID:', env.TWILIO_ACCOUNT_SID?.substring(0, 10) + '...');
  console.log('  Messaging Service SID:', env.TWILIO_MESSAGING_SERVICE_SID?.substring(0, 10) + '...');
} else {
  console.warn('✗ Twilio client NOT initialized - SMS will not be sent');
}

// OTP expiry time in minutes
const OTP_EXPIRY_MINUTES = 10;

/**
 * Generate a random 6-digit OTP
 */
const generateOTP = (): string => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Send SMS via Twilio
 */
export const sendSMS = async (to: string, message: string): Promise<boolean> => {
  if (!twilioClient) {
    console.warn('Twilio not configured, SMS not sent');
    return false;
  }

  try {
    const result = await twilioClient.messages.create({
      body: message,
      messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID,
      to: to,
    });
    console.log(`SMS sent successfully to ${to}. SID: ${result.sid}`);
    return true;
  } catch (error: any) {
    console.error('Failed to send SMS:', {
      error: error.message,
      code: error.code,
      moreInfo: error.moreInfo,
      to,
    });
    return false;
  }
};

/**
 * Send OTP to phone number
 */
export const sendPhoneOTP = async (userId: string, phoneNumber: string): Promise<{ success: boolean; message: string; otp?: string }> => {
  try {
    console.log(`[SMS Service] Starting OTP send for user ${userId}, phone: ${phoneNumber}`);

    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    console.log(`[SMS Service] Generated OTP: ${otp}`);

    // Store OTP in database
    await prisma.phoneVerification.upsert({
      where: { userId },
      update: {
        phoneNumber,
        otp,
        expiresAt,
        verified: false,
      },
      create: {
        userId,
        phoneNumber,
        otp,
        expiresAt,
      },
    });

    console.log(`[SMS Service] OTP stored in database`);

    // Send SMS
    const message = `Your TradeREA verification code is: ${otp}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`;

    console.log(`[SMS Service] Attempting to send SMS to ${phoneNumber}...`);
    const sent = await sendSMS(phoneNumber, message);
    console.log(`[SMS Service] SMS send result: ${sent}`);

    // Always return success with OTP for testing (Twilio delivery issues)
    // TODO: Remove OTP from response before production launch
    return {
      success: true,
      message: sent ? 'OTP sent successfully via SMS' : 'OTP generated (SMS delivery pending)',
      otp: otp
    };
  } catch (error) {
    console.error('[SMS Service] Failed to send phone OTP:', error);
    return { success: false, message: 'Failed to send OTP' };
  }
};

/**
 * Verify phone OTP
 */
export const verifyPhoneOTP = async (userId: string, otp: string): Promise<{ success: boolean; message: string }> => {
  try {
    const verification = await prisma.phoneVerification.findUnique({
      where: { userId },
    });

    if (!verification) {
      return { success: false, message: 'No OTP request found. Please request a new OTP.' };
    }

    if (verification.verified) {
      return { success: false, message: 'Phone already verified' };
    }

    if (new Date() > verification.expiresAt) {
      return { success: false, message: 'OTP expired. Please request a new one.' };
    }

    if (verification.otp !== otp) {
      return { success: false, message: 'Invalid OTP' };
    }

    // Mark as verified
    await prisma.phoneVerification.update({
      where: { userId },
      data: { verified: true },
    });

    // Update user's phone number
    await prisma.user.update({
      where: { id: userId },
      data: {
        phone: verification.phoneNumber,
        phoneVerified: true,
      },
    });

    return { success: true, message: 'Phone verified successfully' };
  } catch (error) {
    console.error('Failed to verify phone OTP:', error);
    return { success: false, message: 'Verification failed' };
  }
};

/**
 * Resend OTP
 */
export const resendPhoneOTP = async (userId: string): Promise<{ success: boolean; message: string }> => {
  try {
    const verification = await prisma.phoneVerification.findUnique({
      where: { userId },
    });

    if (!verification) {
      return { success: false, message: 'No previous OTP request found' };
    }

    if (verification.verified) {
      return { success: false, message: 'Phone already verified' };
    }

    return sendPhoneOTP(userId, verification.phoneNumber);
  } catch (error) {
    console.error('Failed to resend OTP:', error);
    return { success: false, message: 'Failed to resend OTP' };
  }
};
