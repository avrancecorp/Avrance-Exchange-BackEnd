import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { v4 as uuidv4 } from 'uuid';

// Initialize S3 client
const s3Client =
  env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
    ? new S3Client({
        region: env.AWS_REGION,
        credentials: {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        },
      })
    : null;

// Bucket types
type BucketType = 'public' | 'kyc';

// Get bucket name based on type
const getBucketName = (type: BucketType): string | undefined => {
  return type === 'public' ? env.AWS_S3_PUBLIC_BUCKET : env.AWS_S3_KYC_BUCKET;
};

// Generate unique file key
const generateFileKey = (folder: string, originalName: string): string => {
  const ext = originalName.split('.').pop() || 'jpg';
  const uniqueId = uuidv4();
  return `${folder}/${uniqueId}.${ext}`;
};

/**
 * Get presigned URL for uploading a file
 */
export const getUploadUrl = async (
  bucketType: BucketType,
  folder: string,
  fileName: string,
  contentType: string,
  expiresIn: number = 300 // 5 minutes
): Promise<{ uploadUrl: string; fileKey: string; publicUrl?: string } | null> => {
  if (!s3Client) {
    console.warn('S3 not configured');
    return null;
  }

  const bucket = getBucketName(bucketType);
  if (!bucket) {
    console.warn(`Bucket not configured for type: ${bucketType}`);
    return null;
  }

  const fileKey = generateFileKey(folder, fileName);

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: fileKey,
    ContentType: contentType,
  });

  try {
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn });

    // For public bucket, also return the public URL
    const publicUrl =
      bucketType === 'public'
        ? `https://${bucket}.s3.${env.AWS_REGION}.amazonaws.com/${fileKey}`
        : undefined;

    return { uploadUrl, fileKey, publicUrl };
  } catch (error) {
    console.error('Failed to generate upload URL:', error);
    return null;
  }
};

/**
 * Get presigned URL for downloading/viewing a file (for private KYC bucket)
 */
export const getDownloadUrl = async (
  bucketType: BucketType,
  fileKey: string,
  expiresIn: number = 900 // 15 minutes
): Promise<string | null> => {
  if (!s3Client) {
    console.warn('S3 not configured');
    return null;
  }

  const bucket = getBucketName(bucketType);
  if (!bucket) {
    console.warn(`Bucket not configured for type: ${bucketType}`);
    return null;
  }

  // For public bucket, just return the public URL
  if (bucketType === 'public') {
    return `https://${bucket}.s3.${env.AWS_REGION}.amazonaws.com/${fileKey}`;
  }

  // For private KYC bucket, generate presigned URL
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: fileKey,
  });

  try {
    return await getSignedUrl(s3Client, command, { expiresIn });
  } catch (error) {
    console.error('Failed to generate download URL:', error);
    return null;
  }
};

/**
 * Delete a file from S3
 */
export const deleteFile = async (
  bucketType: BucketType,
  fileKey: string
): Promise<boolean> => {
  if (!s3Client) {
    console.warn('S3 not configured');
    return false;
  }

  const bucket = getBucketName(bucketType);
  if (!bucket) {
    console.warn(`Bucket not configured for type: ${bucketType}`);
    return false;
  }

  const command = new DeleteObjectCommand({
    Bucket: bucket,
    Key: fileKey,
  });

  try {
    await s3Client.send(command);
    return true;
  } catch (error) {
    console.error('Failed to delete file:', error);
    return false;
  }
};

/**
 * Upload file directly (for server-side uploads)
 */
export const uploadFile = async (
  bucketType: BucketType,
  folder: string,
  fileName: string,
  buffer: Buffer,
  contentType: string
): Promise<{ fileKey: string; publicUrl?: string } | null> => {
  if (!s3Client) {
    console.warn('S3 not configured');
    return null;
  }

  const bucket = getBucketName(bucketType);
  if (!bucket) {
    console.warn(`Bucket not configured for type: ${bucketType}`);
    return null;
  }

  const fileKey = generateFileKey(folder, fileName);

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: fileKey,
    Body: buffer,
    ContentType: contentType,
  });

  try {
    await s3Client.send(command);

    const publicUrl =
      bucketType === 'public'
        ? `https://${bucket}.s3.${env.AWS_REGION}.amazonaws.com/${fileKey}`
        : undefined;

    return { fileKey, publicUrl };
  } catch (error) {
    console.error('Failed to upload file:', error);
    return null;
  }
};
