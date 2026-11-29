import cron from 'node-cron';
import { env } from '../config/env.js';
import { Scheme } from '../models/Scheme.js';
import { syncSchemeData } from '../services/social/ingestionService.js';
import { logger } from '../utils/logger.js';

let scheduledTask = null;

export function startScheduler() {
  if (!env.ENABLE_SCHEDULER) {
    logger.info('Automated ingestion scheduler is disabled (ENABLE_SCHEDULER=false)');
    return;
  }

  scheduledTask = cron.schedule(env.INGESTION_CRON, async () => {
    logger.info('Running scheduled social media ingestion');
    const activeSchemes = await Scheme.find({ status: { $in: ['Active', 'Monitoring'] } }).lean();
    for (const scheme of activeSchemes) {
      try {
        await syncSchemeData(scheme._id);
      } catch (err) {
        logger.error({ err, schemeId: scheme._id }, 'Scheduled sync failed for scheme');
      }
    }
  });

  logger.info({ cron: env.INGESTION_CRON }, 'Automated ingestion scheduler started');
}

export function stopScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

