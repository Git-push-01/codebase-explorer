import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config();

import { seedMockData } from './db/seed';
import componentRoutes from './routes/components';
import githubRoutes from './routes/github';
import jiraRoutes from './routes/jira';
import { requestLogger } from './middleware/requestLogger';
import { errorHandler } from './middleware/errorHandler';

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// Ensure data directory exists for SQLite
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Middleware
app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:3000'], credentials: true }));
app.use(express.json());
app.use(requestLogger);

// Seed mock data on startup
seedMockData();

// Routes
app.use('/api/components', componentRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/jira', jiraRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Global error handler (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 Codebase Explorer API running on http://localhost:${PORT}`);
});
