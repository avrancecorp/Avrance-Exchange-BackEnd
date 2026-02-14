import { PrismaClient, KYCStatus, KYCType } from '@prisma/client';
import { emailService } from './email.service.js';

const prisma = new PrismaClient();

interface KYCFilters {
  status?: KYCStatus;
  type?: KYCType;
  search?: string;
  page?: number;
  limit?: number;
}

export const kycService = {
  // Get all KYC submissions with filters
  async getAll(filters: KYCFilters = {}) {
    const { status, type, search, page = 1, limit = 10 } = filters;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (type) {
      where.type = type;
    }

    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { companyName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [submissions, total] = await Promise.all([
      prisma.kYCSubmission.findMany({
        where,
        skip,
        take: limit,
        orderBy: { submittedAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          documents: true,
        },
      }),
      prisma.kYCSubmission.count({ where }),
    ]);

    return {
      submissions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  // Get KYC submission by ID
  async getById(id: string) {
    return prisma.kYCSubmission.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            createdAt: true,
          },
        },
        documents: true,
      },
    });
  },

  // Get KYC submissions by user ID
  async getByUserId(userId: string) {
    return prisma.kYCSubmission.findMany({
      where: { userId },
      include: { documents: true },
      orderBy: { submittedAt: 'desc' },
    });
  },

  // Approve KYC submission
  async approve(id: string, adminId: string, notes?: string) {
    const submission = await prisma.kYCSubmission.update({
      where: { id },
      data: {
        status: 'APPROVED',
        reviewedBy: adminId,
        reviewedAt: new Date(),
        notes,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        documents: true,
      },
    });

    // Send approval email to user
    if (submission.user?.email) {
      await emailService.sendKycApprovedEmail(
        submission.user.email,
        submission.user.firstName
      );
    }

    return submission;
  },

  // Reject KYC submission
  async reject(id: string, adminId: string, reason: string, notes?: string) {
    const submission = await prisma.kYCSubmission.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedBy: adminId,
        reviewedAt: new Date(),
        rejectionReason: reason,
        notes,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        documents: true,
      },
    });

    // Send rejection email to user
    if (submission.user?.email) {
      await emailService.sendKycRejectedEmail(
        submission.user.email,
        reason,
        submission.user.firstName
      );
    }

    return submission;
  },

  // Set status to under review
  async setUnderReview(id: string, adminId: string) {
    return prisma.kYCSubmission.update({
      where: { id },
      data: {
        status: 'UNDER_REVIEW',
        reviewedBy: adminId,
      },
    });
  },

  // Get stats
  async getStats() {
    const [pending, underReview, approved, rejected, total] = await Promise.all([
      prisma.kYCSubmission.count({ where: { status: 'PENDING' } }),
      prisma.kYCSubmission.count({ where: { status: 'UNDER_REVIEW' } }),
      prisma.kYCSubmission.count({ where: { status: 'APPROVED' } }),
      prisma.kYCSubmission.count({ where: { status: 'REJECTED' } }),
      prisma.kYCSubmission.count(),
    ]);

    return { pending, underReview, approved, rejected, total };
  },

  // Create KYC submission (for user)
  async create(data: {
    userId: string;
    type: KYCType;
    fullName: string;
    dateOfBirth?: Date;
    nationality?: string;
    address?: string;
    city?: string;
    country?: string;
    postalCode?: string;
    phone?: string;
    companyName?: string;
    companyRegistration?: string;
    businessType?: string;
    employmentStatus?: string;
    annualIncome?: string;
    sourceOfFunds?: string;
    investmentGoals?: string;
    riskTolerance?: string;
  }) {
    return prisma.kYCSubmission.create({
      data: {
        ...data,
        status: 'PENDING',
      },
      include: { documents: true },
    });
  },

  // Add document to KYC submission
  async addDocument(data: {
    submissionId: string;
    type: string;
    fileName: string;
    fileUrl: string;
    fileSize?: number;
    mimeType?: string;
  }) {
    return prisma.kYCDocument.create({
      data: data as any,
    });
  },
};
