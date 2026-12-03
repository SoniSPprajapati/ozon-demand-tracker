import mongoose from 'mongoose';

const trendSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    type: {
      type: String,
      enum: ['query', 'product', 'category', 'opportunity'],
      required: true,
      index: true,
    },
    refId: { type: String, required: true, index: true },
    categoryId: { type: String, default: null, index: true },
    labelRu: { type: String, default: '' },
    labelEn: { type: String, default: '' },
    status: {
      type: String,
      enum: ['computed', 'insufficient_data', 'low_confidence'],
      default: 'computed',
      index: true,
    },
    lowConfidence: { type: Boolean, default: false },
    score: { type: Number, default: null, index: true }, // Bounded 0-100 when computed; null when insufficient_data/low_confidence
    scoreLabel: { type: String, default: 'ESTIMATE' },
    delta: { type: Number, default: null },
    isEstimated: { type: Boolean, default: true },
    estimateDisclaimer: {
      type: String,
      default: 'Estimated relative index based on observed snapshots (no exact search volume).',
    },
    source: { type: String, required: true, index: true },
    isMock: { type: Boolean, default: false, index: true },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

trendSchema.index({ date: 1, type: 1, refId: 1 }, { unique: true });
trendSchema.index({ date: 1, type: 1, score: -1 });

export const Trend = mongoose.model('Trend', trendSchema);
