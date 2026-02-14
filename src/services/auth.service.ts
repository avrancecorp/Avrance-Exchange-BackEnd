import { prisma } from '../lib/index.js';
import { logger } from '../lib/index.js';
import { ApiError } from '../errors/index.js';
import { ERROR_CODES, MESSAGES } from '../config/index.js';
import { emailService } from './email.service.js';
import {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  generateSecureToken,
  generatePasswordResetExpiry,
  isTokenExpired,
} from '../utils/index.js';
import type {
  RegisterDto,
  LoginDto,
  LoginResponse,
  RegisterResponse,
  UserResponse,
  RequestMeta,
} from '../types/index.js';

class AuthService {
  async register(data: RegisterDto, meta: RequestMeta): Promise<RegisterResponse> {
    const {
      email,
      password,
      firstName,
      lastName,
      dateOfBirth,
      phoneNumber,
      address,
      city,
      state,
      postalCode,
      country
    } = data;

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw ApiError.conflict(MESSAGES.EMAIL_ALREADY_EXISTS, ERROR_CODES.EMAIL_ALREADY_EXISTS);
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: firstName || null,
        lastName: lastName || null,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        phone: phoneNumber || null,
        address: address || null,
        city: city || null,
        state: state || null,
        postalCode: postalCode || null,
        country: country || null,
        emailVerified: false, // User must verify via KYC page
        phoneVerified: false,
      },
      select: { id: true, email: true, firstName: true },
    });

    logger.info(
      { userId: user.id, email, ip: meta.ipAddress },
      'User registered successfully - pending KYC verification'
    );

    // Generate access token for KYC verification step
    const accessToken = generateAccessToken({ userId: user.id, email });

    return {
      userId: user.id,
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: data.lastName || null,
      }
    };
  }

  async login(data: LoginDto, meta: RequestMeta): Promise<LoginResponse> {
    const { email, password } = data;

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        firstName: true,
        lastName: true,
        emailVerified: true,
      },
    });

    if (!user) {
      throw ApiError.unauthorized(MESSAGES.INVALID_CREDENTIALS, ERROR_CODES.INVALID_CREDENTIALS);
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);

    if (!isPasswordValid) {
      logger.warn({ email, ip: meta.ipAddress }, 'Failed login attempt - invalid password');
      throw ApiError.unauthorized(MESSAGES.INVALID_CREDENTIALS, ERROR_CODES.INVALID_CREDENTIALS);
    }

    if (!user.emailVerified) {
      throw ApiError.forbidden(MESSAGES.EMAIL_NOT_VERIFIED, ERROR_CODES.EMAIL_NOT_VERIFIED);
    }

    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
    });

    logger.info({ userId: user.id, email, ip: meta.ipAddress }, 'User logged in successfully');

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async verifyEmail(token: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { emailVerificationToken: token },
      select: {
        id: true,
        emailVerificationExpires: true,
        emailVerified: true,
      },
    });

    if (!user) {
      throw ApiError.badRequest(MESSAGES.INVALID_OR_EXPIRED_TOKEN, ERROR_CODES.INVALID_TOKEN);
    }

    if (user.emailVerified) {
      throw ApiError.badRequest('Email is already verified', ERROR_CODES.VALIDATION_ERROR);
    }

    if (isTokenExpired(user.emailVerificationExpires)) {
      throw ApiError.badRequest(MESSAGES.INVALID_OR_EXPIRED_TOKEN, ERROR_CODES.TOKEN_EXPIRED);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpires: null,
      },
    });

    logger.info({ userId: user.id }, 'Email verified successfully');
  }

  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, firstName: true },
    });

    if (!user) {
      logger.info({ email, ip: meta.ipAddress }, 'Forgot password request for non-existent email');
      return;
    }

    const passwordResetToken = generateSecureToken();
    const passwordResetExpires = generatePasswordResetExpiry();

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken,
        passwordResetExpires,
      },
    });

    logger.info({ userId: user.id, ip: meta.ipAddress }, 'Password reset token generated');

    // Send password reset email (don't await - fire and forget)
    emailService.sendPasswordResetEmail(email, passwordResetToken, user.firstName).catch((err) => {
      logger.error({ error: err, userId: user.id }, 'Failed to send password reset email');
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { passwordResetToken: token },
      select: {
        id: true,
        passwordResetExpires: true,
      },
    });

    if (!user) {
      throw ApiError.badRequest(MESSAGES.INVALID_OR_EXPIRED_TOKEN, ERROR_CODES.INVALID_TOKEN);
    }

    if (isTokenExpired(user.passwordResetExpires)) {
      throw ApiError.badRequest(MESSAGES.INVALID_OR_EXPIRED_TOKEN, ERROR_CODES.TOKEN_EXPIRED);
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    logger.info({ userId: user.id }, 'Password reset successfully');
  }

  async getCurrentUser(userId: string): Promise<UserResponse> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        emailVerified: true,
        phoneVerified: true,
        createdAt: true,
        // Profile fields
        dateOfBirth: true,
        address: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
      },
    });

    if (!user) {
      throw ApiError.notFound('User not found', ERROR_CODES.NOT_FOUND);
    }

    return user;
  }

  async updatePhoneNumber(userId: string, phoneNumber: string): Promise<UserResponse> {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        phone: phoneNumber,
        phoneVerified: false, // Reset verification status when phone number changes
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        emailVerified: true,
        phoneVerified: true,
        createdAt: true,
      },
    });

    logger.info({ userId }, 'Phone number updated successfully');

    return user;
  }
}

export const authService = new AuthService();
