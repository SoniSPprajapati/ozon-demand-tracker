import mongoose from 'mongoose';

const dailyAppearanceSchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    position: { type: Number, required: true }, // 1-based rank in autocomplete or import
    popularityHint: { type: Number, default: null }, // e.g. Wordstat monthly shows if from CSV
    source: { type: String, required: true },
    isMock: { type: Boolean, default: false },
  },
  { _id: false }
);

const querySchema = new mongoose.Schema(
  {
    textRu: { type: String, required: true, unique: true },
    textEn: { type: String, default: '' },
    categoryId: { type: String, default: null, index: true },
    seedKeyword: { type: String, default: '' },
    firstSeenAt: { type: String, required: true, index: true }, // YYYY-MM-DD
    lastSeenAt: { type: String, required: true, index: true }, // YYYY-MM-DD
    source: { type: String, required: true, index: true },
    isMock: { type: Boolean, default: false, index: true },
    dailyAppearances: { type: [dailyAppearanceSchema], default: [] },
  },
  { timestamps: true }
);

querySchema.index({ textRu: 'text', textEn: 'text' });
querySchema.index({ 'dailyAppearances.date': 1, categoryId: 1 });

export const Query = mongoose.model('Query', querySchema);
