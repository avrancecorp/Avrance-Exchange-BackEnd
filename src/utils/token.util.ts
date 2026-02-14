import crypto from 'crypto';
import { AUTH_CONSTANTS } from '../config/index.js';

export const generateSecureToken = (): string => {
  return crypto.randomBytes(AUTH_CONSTANTS.TOKEN_BYTE_LENGTH).toString('hex');
};

export const generateEmailVerificationExpiry = (): Date => {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + AUTH_CONSTANTS.EMAIL_VERIFICATION_TOKEN_EXPIRY_HOURS);
  return expiry;
};

export const generatePasswordResetExpiry = (): Date => {
  const expiry = new Date();
  expiry.setHours(expiry.getHours() + AUTH_CONSTANTS.PASSWORD_RESET_TOKEN_EXPIRY_HOURS);
  return expiry;
};

export const isTokenExpired = (expiryDate: Date | null): boolean => {
  if (!expiryDate) return true;
  return new Date() > expiryDate;
};
