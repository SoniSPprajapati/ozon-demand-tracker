import mongoose from 'mongoose';

const runLogSchema = new mongoose.Schema(
  {
    startedAt: { type: Date, required: true, default: Date.now, index: true },
    endedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['running', 'success', 'partial', 'blocked', 'failed'],
      default: 'running',
      index: true,
    },
    trigger: {
      type: String,
      enum: ['cron', 'manual', 'csv-import', 'seed'],
      default: 'manual',
    },
    adapterUsed: { type: String, required: true },
    isMock: { type: Boolean, default: false },
    counts: {
      categoriesScanned: { type: Number, default: 0 },
      queriesSaved: { type: Number, default: 0 },
      productsSaved: { type: Number, default: 0 },
      translatedNew: { type: Number, default: 0 },
      translatedCached: { type: Number, default: 0 },
      skippedExcluded: { type: Number, default: 0 },
      blockedRequests: { type: Number, default: 0 },
      errors: { type: Number, default: 0 },
    },
    errorMessages: { type: [String], default: [] },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export const RunLog = mongoose.model('RunLog', runLogSchema);
