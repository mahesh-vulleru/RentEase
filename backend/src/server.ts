import app from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';

async function startServer(): Promise<void> {
  await connectDatabase();
  app.listen(env.port, () => {
    console.log(`RentEase backend running on http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
