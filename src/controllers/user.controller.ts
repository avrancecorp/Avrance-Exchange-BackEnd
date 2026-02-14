import type { Request, Response, NextFunction } from 'express';
import {
  getUserPortfolio,
  getUserTransactions,
  getUserHoldings,
  getTransactionStats,
  getDashboardOverview,
  getPortfolioHistory,
} from '../services/user.service.js';
import { sendSuccess } from '../utils/index.js';
import { HTTP_STATUS } from '../config/index.js';
import { prisma } from '../lib/prisma.js';

// Get user dashboard overview
export const getDashboard = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const data = await getDashboardOverview(userId);
    sendSuccess(res, HTTP_STATUS.OK, data);
  } catch (error) {
    next(error);
  }
};

// Get user portfolio
export const getPortfolio = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const data = await getUserPortfolio(userId);
    sendSuccess(res, HTTP_STATUS.OK, data);
  } catch (error) {
    next(error);
  }
};

// Get user holdings
export const getHoldings = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const data = await getUserHoldings(userId);
    sendSuccess(res, HTTP_STATUS.OK, data);
  } catch (error) {
    next(error);
  }
};

// Get user transactions
export const getTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const { page, limit, type, status, startDate, endDate } = req.query;

    const data = await getUserTransactions(userId, {
      page: page ? parseInt(page as string, 10) : 1,
      limit: limit ? parseInt(limit as string, 10) : 10,
      type: type as string,
      status: status as string,
      startDate: startDate as string,
      endDate: endDate as string,
    });

    sendSuccess(res, HTTP_STATUS.OK, data);
  } catch (error) {
    next(error);
  }
};

// Get transaction stats
export const getStats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const data = await getTransactionStats(userId);
    sendSuccess(res, HTTP_STATUS.OK, data);
  } catch (error) {
    next(error);
  }
};

// Get KYC status
export const getKycStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    // Get latest KYC submission
    const kycSubmission = await prisma.kYCSubmission.findFirst({
      where: { userId },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
      },
    });

    if (!kycSubmission) {
      sendSuccess(res, HTTP_STATUS.OK, { hasSubmitted: false, isVerified: false, status: null });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, {
      hasSubmitted: true,
      isVerified: kycSubmission.status === 'APPROVED',
      status: kycSubmission.status,
      submittedAt: kycSubmission.submittedAt,
      reviewedAt: kycSubmission.reviewedAt,
      rejectionReason: kycSubmission.rejectionReason,
    });
  } catch (error) {
    next(error);
  }
};

// Submit KYC documents
export const submitKycDocuments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const { passportKey, proofOfAddressKey } = req.body;

    if (!passportKey || !proofOfAddressKey) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'Both passport and proof of address documents are required',
      });
      return;
    }

    // Get user info for KYC submission
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { firstName: true, lastName: true, email: true },
    });

    if (!user) {
      res.status(HTTP_STATUS.NOT_FOUND).json({
        success: false,
        message: 'User not found',
      });
      return;
    }

    // Create KYC submission with documents
    await prisma.kYCSubmission.create({
      data: {
        userId,
        fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        status: 'PENDING',
        documents: {
          create: [
            {
              type: 'PASSPORT',
              fileName: passportKey.split('/').pop() || 'passport',
              fileUrl: passportKey,
            },
            {
              type: 'PROOF_OF_ADDRESS',
              fileName: proofOfAddressKey.split('/').pop() || 'proof_of_address',
              fileUrl: proofOfAddressKey,
            },
          ],
        },
      },
    });

    sendSuccess(res, HTTP_STATUS.OK, null, 'KYC documents submitted successfully');
  } catch (error) {
    next(error);
  }
};

// Get portfolio history
export const getHistory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const { interval, startDate, endDate } = req.query;

    const data = await getPortfolioHistory(userId, {
      interval: interval as '24h' | '1w' | '1m' | '1y' | 'all',
      startDate: startDate as string,
      endDate: endDate as string,
    });

    sendSuccess(res, HTTP_STATUS.OK, data);
  } catch (error) {
    next(error);
  }
};

// Update user profile
export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new Error('User ID not found');
    }

    const { firstName, lastName, phone, address, city, state, postalCode, country } = req.body;

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        firstName,
        lastName,
        phone,
        address,
        city,
        state,
        postalCode,
        country,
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
        dateOfBirth: true,
        address: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
      },
    });

    sendSuccess(res, HTTP_STATUS.OK, { user }, 'Profile updated successfully');
  } catch (error) {
    next(error);
  }
};
