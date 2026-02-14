import type { Request, Response, NextFunction } from 'express';
import { authService } from '../services/index.js';
import { sendPhoneOTP, verifyPhoneOTP, resendPhoneOTP } from '../services/sms.service.js';
import { sendEmailOTP, verifyEmailOTP, resendEmailOTP } from '../services/emailOtp.service.js';
import { sendSuccess } from '../utils/index.js';
import { HTTP_STATUS, MESSAGES } from '../config/index.js';
import type {
  RegisterDto,
  LoginDto,
  VerifyEmailDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from '../types/index.js';

const getRequestMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = req.body as RegisterDto;
    const result = await authService.register(body, getRequestMeta(req));

    sendSuccess(res, HTTP_STATUS.CREATED, result, MESSAGES.REGISTRATION_SUCCESS);
  } catch (error) {
    next(error);
  }
};

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = req.body as LoginDto;
    const result = await authService.login(body, getRequestMeta(req));

    sendSuccess(res, HTTP_STATUS.OK, result, MESSAGES.LOGIN_SUCCESS);
  } catch (error) {
    next(error);
  }
};

export const verifyEmail = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = req.body as VerifyEmailDto;
    await authService.verifyEmail(body.token);

    sendSuccess(res, HTTP_STATUS.OK, null, MESSAGES.EMAIL_VERIFIED);
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = req.body as ForgotPasswordDto;
    await authService.forgotPassword(body.email, getRequestMeta(req));

    sendSuccess(res, HTTP_STATUS.OK, null, MESSAGES.PASSWORD_RESET_EMAIL_SENT);
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = req.body as ResetPasswordDto;
    await authService.resetPassword(body.token, body.password);

    sendSuccess(res, HTTP_STATUS.OK, null, MESSAGES.PASSWORD_RESET_SUCCESS);
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const user = await authService.getCurrentUser(userId);

    sendSuccess(res, HTTP_STATUS.OK, { user });
  } catch (error) {
    next(error);
  }
};

// Phone verification - send OTP
export const sendPhoneVerification = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { phoneNumber } = req.body;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const result = await sendPhoneOTP(userId, phoneNumber);

    if (!result.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({ success: false, message: result.message });
      return;
    }

    // Include OTP in response for testing (Twilio delivery issues)
    sendSuccess(res, HTTP_STATUS.OK, { otp: result.otp }, result.message);
  } catch (error) {
    next(error);
  }
};

// Phone verification - verify OTP
export const verifyPhone = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { otp } = req.body;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const result = await verifyPhoneOTP(userId, otp);

    if (!result.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({ success: false, message: result.message });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, null, result.message);
  } catch (error) {
    next(error);
  }
};

// Phone verification - resend OTP
export const resendPhoneVerification = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const result = await resendPhoneOTP(userId);

    if (!result.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({ success: false, message: result.message });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, null, result.message);
  } catch (error) {
    next(error);
  }
};

// Email verification - send OTP
export const sendEmailVerification = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { email } = req.body;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const result = await sendEmailOTP(userId, email);

    if (!result.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({ success: false, message: result.message });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, null, result.message);
  } catch (error) {
    next(error);
  }
};

// Email verification - verify OTP
export const verifyEmailOTPController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { otp } = req.body;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const result = await verifyEmailOTP(userId, otp);

    if (!result.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({ success: false, message: result.message });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, null, result.message);
  } catch (error) {
    next(error);
  }
};

// Email verification - resend OTP
export const resendEmailVerification = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    const result = await resendEmailOTP(userId);

    if (!result.success) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({ success: false, message: result.message });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, null, result.message);
  } catch (error) {
    next(error);
  }
};

// Update phone number
export const updatePhoneNumber = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { phoneNumber } = req.body;

    if (!userId) {
      throw new Error('User ID not found in request');
    }

    if (!phoneNumber) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'Phone number is required'
      });
      return;
    }

    const result = await authService.updatePhoneNumber(userId, phoneNumber);

    sendSuccess(res, HTTP_STATUS.OK, result, 'Phone number updated successfully');
  } catch (error) {
    next(error);
  }
};
