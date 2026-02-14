import type { Request, Response, NextFunction } from 'express';
import { getUploadUrl, getDownloadUrl } from '../services/s3.service.js';
import { sendSuccess } from '../utils/index.js';
import { HTTP_STATUS } from '../config/index.js';

/**
 * Get presigned URL for uploading to public bucket
 */
export const getPublicUploadUrl = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { fileName, contentType, folder = 'assets' } = req.body;

    if (!fileName || !contentType) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'fileName and contentType are required',
      });
      return;
    }

    const result = await getUploadUrl('public', folder, fileName, contentType);

    if (!result) {
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Failed to generate upload URL',
      });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, result);
  } catch (error) {
    next(error);
  }
};

/**
 * Get presigned URL for uploading KYC documents
 */
export const getKycUploadUrl = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = req.user?.userId;
    const { fileName, contentType, documentType } = req.body;

    if (!userId) {
      res.status(HTTP_STATUS.UNAUTHORIZED).json({
        success: false,
        message: 'User not authenticated',
      });
      return;
    }

    if (!fileName || !contentType || !documentType) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'fileName, contentType, and documentType are required',
      });
      return;
    }

    // Organize KYC files by user and document type
    const folder = `kyc/${userId}/${documentType}`;
    const result = await getUploadUrl('kyc', folder, fileName, contentType);

    if (!result) {
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Failed to generate upload URL',
      });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, result);
  } catch (error) {
    next(error);
  }
};

/**
 * Get presigned URL for viewing KYC document (admin only)
 */
export const getKycDocumentUrl = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { fileKey } = req.params;

    if (!fileKey) {
      res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'fileKey is required',
      });
      return;
    }

    const downloadUrl = await getDownloadUrl('kyc', decodeURIComponent(fileKey));

    if (!downloadUrl) {
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Failed to generate download URL',
      });
      return;
    }

    sendSuccess(res, HTTP_STATUS.OK, { downloadUrl });
  } catch (error) {
    next(error);
  }
};
