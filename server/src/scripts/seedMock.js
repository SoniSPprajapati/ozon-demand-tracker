import { connectDB, disconnectDB } from '../config/db.js';
import { runScannerJob } from '../services/scannerService.js';

async function main() {
  await connectDB();
  const runLog = await runScannerJob({
    trigger: 'seed',
    forceMock: true,
    forceAll: true,
    days: 7,
    translatorOverride: 'dictionary',
  });
  console.log('Mock seed completed:', JSON.stringify(runLog.toObject(), null, 2));
  await disconnectDB();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
