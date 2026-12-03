import mongoose from 'mongoose';

const translationSchema = new mongoose.Schema(
  {
    sourceText: { type: String, required: true },
    lang: { type: String, default: 'ru->en', required: true },
    translatedText: { type: String, required: true },
    provider: { type: String, default: 'mymemory' },
  },
  { timestamps: true }
);

translationSchema.index({ sourceText: 1, lang: 1 }, { unique: true });

export const Translation = mongoose.model('Translation', translationSchema);
