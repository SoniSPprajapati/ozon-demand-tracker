import mongoose from 'mongoose';

const dailySnapshotSchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    position: { type: Number, required: true },
    price: { type: Number, required: true },
    rating: { type: Number, default: 0 },
    reviewsCount: { type: Number, default: 0 },
    source: { type: String, required: true },
    isMock: { type: Boolean, default: false },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    ozonProductId: { type: String, required: true, unique: true, index: true },
    titleRu: { type: String, required: true },
    titleEn: { type: String, default: '' },
    categoryId: { type: String, default: null, index: true },
    url: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    sellerName: { type: String, default: '' },
    lastSeenAt: { type: String, default: '', index: true },
    source: { type: String, required: true, index: true },
    isMock: { type: Boolean, default: false, index: true },
    dailySnapshots: { type: [dailySnapshotSchema], default: [] },
  },
  { timestamps: true }
);

productSchema.index({ titleRu: 'text', titleEn: 'text' });
productSchema.index({ 'dailySnapshots.date': 1, categoryId: 1 });

export const Product = mongoose.model('Product', productSchema);
