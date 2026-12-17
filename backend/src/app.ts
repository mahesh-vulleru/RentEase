import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import adminUserRoutes from './routes/adminUserRoutes.js';
import tenantSupportRoutes from './routes/tenantSupportRoutes.js';
import adminBookingRoutes from './routes/adminBookingRoutes.js';
import verificationRoutes from './routes/verificationRoutes.js';
import { verificationQueue, submitVerification } from './routes/accountVerificationRoutes.js';
import propertyRoutes from './routes/propertyRoutes.js';
import leaseRoutes from './routes/leaseRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import maintenanceRoutes from './routes/maintenanceRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import agentRoutes from './routes/agentRoutes.js';
import ownerRoutes from './routes/ownerRoutes.js';
import tenantRoutes from './routes/tenantRoutes.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json());
app.use(morgan('dev'));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'rentease-backend', timestamp: new Date().toISOString() });
});

app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin/users', adminUserRoutes);
app.use('/api/admin/tenant-support', tenantSupportRoutes);
app.use('/api/admin/bookings', adminBookingRoutes);
app.use('/api/admin/properties', verificationRoutes);
app.use('/api/admin/owner-verifications', verificationQueue('owner'));
app.use('/api/admin/agent-verifications', verificationQueue('agent'));
app.use('/api/properties', propertyRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/leases', leaseRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.post('/api/v1/agent/verification', ...submitVerification('agent'));
app.post('/api/v1/owner/verification', ...submitVerification('owner'));
app.use('/api/v1/agent', agentRoutes);
app.use('/api/v1/owner', ownerRoutes);
app.use('/api/tenant', tenantRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
