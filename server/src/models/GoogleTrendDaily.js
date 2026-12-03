import mongoose from 'mongoose';

const newsLinkSchema = new mongoose.Schema(
  {
    title: { type: String, default: '' },
    url: { type: String, default: '' },
    source: { type: String, default: '' },
  },
  { _id: false }
);

const googleTrendDailySchema = new mongoose.Schema(
  {
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    titleRu: { type: String, required: true },
    titleEn: { type: String, default: 'translation unavailable' },
    approxTraffic: { type: String, default: '' },
    pubDate: { type: String, default: '' },
    pictureUrl: { type: String, default: '' },
    relatedNewsLinks: { type: [newsLinkSchema], default: [] },
    geo: { type: String, default: 'RU' },
    source: { type: String, default: 'google_trends' },
    isMock: { type: Boolean, default: false, index: true },
    label: { type: String, default: 'Google Trends - relative index, not search volume' },
  },
  { timestamps: true }
);

googleTrendDailySchema.index({ date: 1, titleRu: 1 }, { unique: true });

export const GoogleTrendDaily = mongoose.model('GoogleTrendDaily', googleTrendDailySchema);
