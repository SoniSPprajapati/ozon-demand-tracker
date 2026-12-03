import cron from 'node-cron';
import { env } from '../config/env.js';
import { runScannerJob } from '../services/scannerService.js';
import { logger } from '../utils/logger.js';

let cronTask = null;
let isJobRunning = false;

export function getSchedulerRuntimeState() {
  return {
    cronEnabled: env.enableCron,
    cronSchedule: env.cronSchedule,
    isJobRunning,
    scheduled: Boolean(cronTask),
  };
}

export async function triggerWorkerRun(options = {}) {
  if (isJobRunning) {
    return { alreadyRunning: true, message: 'A scan job is already in progress.' };
  }
  isJobRunning = true;
  try {
    const runLog = await runScannerJob(options);
    return { alreadyRunning: false, runLog };
  } finally {
    isJobRunning = false;
  }
}

export function startScheduler() {
  if (!env.enableCron) {
    logger.info('Cron scheduler disabled (ENABLE_CRON=false).');
    return null;
  }
  if (!cron.validate(env.cronSchedule)) {
    logger.warn(`Invalid CRON_SCHEDULE "${env.cronSchedule}", scheduler not started.`);
    return null;
  }
  if (cronTask) return cronTask;

  cronTask = cron.schedule(env.cronSchedule, async () => {
    logger.info(`Cron trigger fired (${env.cronSchedule})`);
    await triggerWorkerRun({ trigger: 'cron', includeGoogleTrends: true });
  });

  logger.info(`Cron scheduler started with schedule: ${env.cronSchedule}`);
  return cronTask;
}

export function stopScheduler() {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }
}
