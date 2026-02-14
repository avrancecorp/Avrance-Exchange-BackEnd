import { Router } from 'express';
import authRoutes from './auth.routes.js';
import marketRoutes from './market.routes.js';
import projectRoutes from './project.routes.js';
import adminRoutes from './admin.routes.js';
import uploadRoutes from './upload.routes.js';
import userRoutes from './user.routes.js';
import tzeroRoutes from './tzero.routes.js';
import walletRoutes from './wallet.routes.js';
import waitlistRoutes from './waitlist.routes.js';
import blockchainRoutes from './blockchain.routes.js';

const router = Router();

// Public endpoint to check geo tracking
router.get('/geo', (req, res) => {
  res.json({
    success: true,
    data: req.geo,
  });
});

router.use('/auth', authRoutes);
router.use('/market', marketRoutes);
router.use('/projects', projectRoutes);
router.use('/admin', adminRoutes);
router.use('/upload', uploadRoutes);
router.use('/user', userRoutes);
router.use('/tzero', tzeroRoutes);
router.use('/wallet', walletRoutes);
router.use('/waitlist', waitlistRoutes);
router.use('/blockchain', blockchainRoutes);

export default router;
