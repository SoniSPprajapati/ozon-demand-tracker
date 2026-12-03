import mongoose from 'mongoose';

const pointSchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    value: { type: Number, required: true }, // 0-100 relative index
    isPartial: { type: Boolean, default: false },
  },
  { _id: false }
);

const googleTrendInterestSchema = new mongoose.Schema(
  {
    keyword: { type: String, required: true, index: true },
    keywordEn: { type: String, default: 'translation unavailable' },
    window: { type: String, enum: ['7d', '90d'], required: true },
    fetchedDate: { type: String, required: true, index: true }, // YYYY-MM-DD cache key
    geo: { type: String, default: 'RU' },
    hl: { type: String, default: 'ru' },
    points: { type: [pointSchema], default: [] },
    latestValue: { type: Number, default: null },
    delta: { type: Number, default: null },
    source: { type: String, default: 'google_trends' },
    isMock: { type: Boolean, default: false, index: true },
    label: { type: String, default: 'Google Trends - relative index, not search volume' },
  },
  { timestamps: true }
);

googleTrendInterestSchema.index({ keyword: 1, window: 1, fetchedDate: 1 }, { unique: true });

export const GoogleTrendInterest = mongoose.model('GoogleTrendInterest', googleTrendInterestSchema);
