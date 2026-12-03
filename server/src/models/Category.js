import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    ozonId: { type: String, required: true, unique: true, index: true },
    nameRu: { type: String, required: true },
    nameEn: { type: String, default: '' },
    parentId: { type: String, default: null, index: true },
    level: { type: Number, default: 0 }, // 0=root, 1=sub, 2=leaf
    path: { type: [String], default: [] },
    isExcluded: { type: Boolean, default: false, index: true },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium',
      index: true,
    },
    lastScannedAt: { type: Date, default: null },
    source: { type: String, default: 'mock', index: true },
    isMock: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

categorySchema.index({ nameRu: 'text', nameEn: 'text' });

export const Category = mongoose.model('Category', categorySchema);
