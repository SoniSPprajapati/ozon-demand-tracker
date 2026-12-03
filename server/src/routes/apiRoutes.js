import { Router } from 'express';
import multer from 'multer';
import {
  getHealth,
  getSystemStatus,
  getConfig,
  updateConfig,
  listCategories,
  toggleCategoryExclusion,
  listQueries,
  listProducts,
  triggerWorker,
  listRuns,
  uploadWordstatCsv,
  importWordstatRaw,
  uploadOzonSellerCsv,
  downloadSampleTemplate,
  translatePreview,
  deleteAllMockData,
  syncGoogleTrends,
  listGoogleTrendsDaily,
  getGoogleTrendsInterest,
} from '../controllers/apiController.js';
import {
  getTrendsOverview,
  getRisingQueries,
  getRisingProducts,
  getCategoryHeat,
  getOpportunities,
  getTrackedNichesSummary,
  getTrackedNicheHistory,
  exportTrendsCsv,
  recomputeTrends,
} from '../controllers/trendsController.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max CSV upload
});

export const apiRouter = Router();

apiRouter.get('/health', getHealth);
apiRouter.get('/status', getSystemStatus);

apiRouter.get('/config', getConfig);
apiRouter.put('/config', updateConfig);

apiRouter.get('/categories', listCategories);
apiRouter.patch('/categories/:ozonId', toggleCategoryExclusion);

apiRouter.get('/queries', listQueries);
apiRouter.get('/products', listProducts);

apiRouter.post('/worker/run', triggerWorker);
apiRouter.get('/worker/runs', listRuns);

apiRouter.post('/imports/wordstat', upload.single('file'), uploadWordstatCsv);
apiRouter.post('/imports/wordstat-raw', importWordstatRaw);
apiRouter.post('/imports/ozon-seller', upload.single('file'), uploadOzonSellerCsv);
apiRouter.get('/imports/templates/:type', downloadSampleTemplate);

apiRouter.post('/translate', translatePreview);
apiRouter.delete('/mock-data', deleteAllMockData);

// Google Trends (geo=RU) endpoints
apiRouter.post('/google-trends/sync', syncGoogleTrends);
apiRouter.get('/google-trends/daily', listGoogleTrendsDaily);
apiRouter.get('/google-trends/interest', getGoogleTrendsInterest);

// Phase 2: Trend & Opportunity endpoints
apiRouter.get('/trends/overview', getTrendsOverview);
apiRouter.get('/trends/queries', getRisingQueries);
apiRouter.get('/trends/products', getRisingProducts);
apiRouter.get('/trends/categories', getCategoryHeat);
apiRouter.get('/trends/opportunities', getOpportunities);
apiRouter.get('/trends/niches', getTrackedNichesSummary);
apiRouter.get('/trends/niches/:keyword', getTrackedNicheHistory);
apiRouter.get('/trends/export', exportTrendsCsv);
apiRouter.post('/trends/recompute', recomputeTrends);
