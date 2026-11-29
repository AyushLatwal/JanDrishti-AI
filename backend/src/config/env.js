import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),

  YOUTUBE_API_KEY: z.string().optional().default(''),
  X_BEARER_TOKEN: z.string().optional().default(''),
  META_ACCESS_TOKEN: z.string().optional().default(''),
  META_PAGE_ID: z.string().optional().default(''),
  META_IG_BUSINESS_ID: z.string().optional().default(''),
  META_APP_ID: z.string().optional().default(''),
  META_APP_SECRET: z.string().optional().default(''),
  META_REDIRECT_URI: z.string().default('http://localhost:5000/api/v1/integrations/meta/callback'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),

  ENABLE_SCHEDULER: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  DISABLE_AUTH: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  INGESTION_CRON: z.string().default('0 */6 * * *'),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('outreach@jandrishti.gov.in'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

