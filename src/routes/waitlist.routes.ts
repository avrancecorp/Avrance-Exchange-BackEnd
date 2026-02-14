import { Router, Request, Response } from 'express';
import { PrismaClient, WaitlistStatus } from '@prisma/client';
import { authenticate, requireAdmin } from '../middlewares/auth.middleware.js';

const router = Router();
const prisma = new PrismaClient();

interface WaitlistEntry {
  id: string;
  email: string;
  status: string;
  source: string | null;
  createdAt: Date;
}

/**
 * POST /api/waitlist
 * Join the waitlist (public endpoint)
 */
router.post('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, source } = req.body;

    if (!email) {
      res.status(400).json({
        success: false,
        error: 'Email is required',
      });
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      res.status(400).json({
        success: false,
        error: 'Invalid email format',
      });
      return;
    }

    // Check if already exists
    const existing = await prisma.waitlist.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existing) {
      res.status(200).json({
        success: true,
        message: 'You are already on the waitlist!',
        data: { alreadyExists: true },
      });
      return;
    }

    // Get IP and User Agent
    const ipAddress = req.ip || req.headers['x-forwarded-for'] as string || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    // Create waitlist entry
    const waitlistEntry = await prisma.waitlist.create({
      data: {
        email: email.toLowerCase(),
        source: source || 'homepage',
        ipAddress,
        userAgent,
        status: WaitlistStatus.PENDING,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Successfully joined the waitlist!',
      data: {
        id: waitlistEntry.id,
        email: waitlistEntry.email,
      },
    });
  } catch (error) {
    console.error('Waitlist join error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to join waitlist. Please try again.',
    });
  }
});

/**
 * GET /api/waitlist/count
 * Get waitlist count (public endpoint for display)
 */
router.get('/count', async (_req: Request, res: Response): Promise<void> => {
  try {
    const count = await prisma.waitlist.count();

    res.json({
      success: true,
      data: { count },
    });
  } catch (error) {
    console.error('Waitlist count error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get waitlist count',
    });
  }
});

// ============ Admin Routes ============

/**
 * GET /api/waitlist/admin
 * Get all waitlist entries (admin only)
 */
router.get('/admin', authenticate, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      page = '1',
      limit = '20',
      status,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const skip = (pageNum - 1) * limitNum;

    // Build where clause
    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      where.email = {
        contains: search as string,
        mode: 'insensitive',
      };
    }

    // Get total count
    const total = await prisma.waitlist.count({ where });

    // Get waitlist entries
    const waitlist = await prisma.waitlist.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: {
        [sortBy as string]: sortOrder,
      },
    });

    res.json({
      success: true,
      data: {
        waitlist,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    console.error('Waitlist admin list error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get waitlist',
    });
  }
});

/**
 * GET /api/waitlist/admin/stats
 * Get waitlist statistics (admin only)
 */
router.get('/admin/stats', authenticate, requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  try {
    const [total, pending, approved, invited, registered, rejected] = await Promise.all([
      prisma.waitlist.count(),
      prisma.waitlist.count({ where: { status: WaitlistStatus.PENDING } }),
      prisma.waitlist.count({ where: { status: WaitlistStatus.APPROVED } }),
      prisma.waitlist.count({ where: { status: WaitlistStatus.INVITED } }),
      prisma.waitlist.count({ where: { status: WaitlistStatus.REGISTERED } }),
      prisma.waitlist.count({ where: { status: WaitlistStatus.REJECTED } }),
    ]);

    // Get recent signups (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentSignups = await prisma.waitlist.count({
      where: {
        createdAt: { gte: sevenDaysAgo },
      },
    });

    // Get daily signups for chart
    const dailySignups = await prisma.$queryRaw`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM "Waitlist"
      WHERE created_at >= ${sevenDaysAgo}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    res.json({
      success: true,
      data: {
        total,
        pending,
        approved,
        invited,
        registered,
        rejected,
        recentSignups,
        dailySignups,
      },
    });
  } catch (error) {
    console.error('Waitlist stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get waitlist stats',
    });
  }
});

/**
 * PATCH /api/waitlist/admin/:id
 * Update waitlist entry status (admin only)
 */
router.patch('/admin/:id', authenticate, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    const updated = await prisma.waitlist.update({
      where: { id },
      data: {
        status: status as WaitlistStatus,
        notes,
      },
    });

    res.json({
      success: true,
      message: 'Waitlist entry updated',
      data: updated,
    });
  } catch (error) {
    console.error('Waitlist update error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update waitlist entry',
    });
  }
});

/**
 * DELETE /api/waitlist/admin/:id
 * Delete waitlist entry (admin only)
 */
router.delete('/admin/:id', authenticate, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    await prisma.waitlist.delete({
      where: { id },
    });

    res.json({
      success: true,
      message: 'Waitlist entry deleted',
    });
  } catch (error) {
    console.error('Waitlist delete error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete waitlist entry',
    });
  }
});

/**
 * POST /api/waitlist/admin/export
 * Export waitlist to CSV (admin only)
 */
router.post('/admin/export', authenticate, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  try {
    const { status } = req.body;

    const where: any = {};
    if (status) {
      where.status = status;
    }

    const waitlist = await prisma.waitlist.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    // Generate CSV
    const csvHeader = 'Email,Status,Source,Signed Up At\n';
    const csvRows = waitlist.map((entry: WaitlistEntry) =>
      `${entry.email},${entry.status},${entry.source || 'N/A'},${entry.createdAt.toISOString()}`
    ).join('\n');

    const csv = csvHeader + csvRows;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=waitlist-export.csv');
    res.send(csv);
  } catch (error) {
    console.error('Waitlist export error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export waitlist',
    });
  }
});

export default router;
