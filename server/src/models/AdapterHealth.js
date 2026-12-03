import mongoose from 'mongoose';

const adapterHealthSchema = new mongoose.Schema(
  {
    adapterKey: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['live', 'disabled', 'rate_limited', 'error', 'ready'],
      default: 'ready',
    },
    lastCheckedAt: { type: Date, default: null },
    lastSuccessAt: { type: Date, default: null },
    lastError: { type: String, default: '' },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const AdapterHealth = mongoose.model('AdapterHealth', adapterHealthSchema);
