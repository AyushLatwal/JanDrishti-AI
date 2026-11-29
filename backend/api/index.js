import { connectDB } from '../src/config/db.js';
import app from '../src/app.js';

export default async function handler(req, res) {
  try {
    await connectDB();
  } catch (err) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'DB_CONNECTION_FAILED',
        message: err.message,
      },
    });
  }
  return app(req, res);
}
