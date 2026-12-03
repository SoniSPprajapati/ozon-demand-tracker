import mongoose from 'mongoose';

const configSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    excludeKeywords: { type: [String], default: [] },
    trackedNiches: { type: [String], default: [] },
    schedulerSettings: {
      trackedNichesIntervalDays: { type: Number, default: 1 },
      highPriorityCategoryIntervalDays: { type: Number, default: 1 },
      mediumCategoryIntervalDays: { type: Number, default: 3 },
      leafCategoryIntervalDays: { type: Number, default: 7 },
      categoryTreeRefreshDays: { type: Number, default: 7 },
      maxProductsPerTarget: { type: Number, default: 35 },
      maxAutocompleteSeedsPerTarget: { type: Number, default: 5 },
    },
    trendWeights: {
      queryRankClimb: { type: Number, default: 5.0 },
      queryConsistency: { type: Number, default: 1.5 },
      queryFreshness: { type: Number, default: 2.0 },
      queryVolumeDelta: { type: Number, default: 1.0 },
      newQueryDaysThreshold: { type: Number, default: 7 },

      productReviewsVelocity: { type: Number, default: 3.0 },
      productReviewsPct: { type: Number, default: 0.25 },
      productRankClimb: { type: Number, default: 4.0 },
      productRatingBonus: { type: Number, default: 1.5 },
      minReviewsForGrowth: { type: Number, default: 20 },
      minShowsForGrowth: { type: Number, default: 100 },

      categoryQueryHeat: { type: Number, default: 0.45 },
      categoryProductHeat: { type: Number, default: 0.45 },
      categoryBreadth: { type: Number, default: 2.5 },

      opportunityDemand: { type: Number, default: 1.0 },
      opportunityCompetitionPenalty: { type: Number, default: 0.65 },
      highReviewThreshold: { type: Number, default: 500 },
      compHighReviewShare: { type: Number, default: 0.45 },
      compLogReviews: { type: Number, default: 0.35 },
      compTopEstablishedShare: { type: Number, default: 0.2 },
    },
    activeMode: {
      type: String,
      enum: ['mock', 'csv', 'live'],
      default: 'mock',
    },
  },
  { timestamps: true }
);

export const Config = mongoose.model('Config', configSchema);
