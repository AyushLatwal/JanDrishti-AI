import { Router } from 'express';
import mongoose from 'mongoose';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import * as authCtrl from '../controllers/authController.js';
import * as schemeCtrl from '../controllers/schemeController.js';
import * as analyticsCtrl from '../controllers/analyticsController.js';
import * as integrationsCtrl from '../controllers/integrationsController.js';

const router = Router();

// Health & Integration Status
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    },
  });
});

router.get('/integrations/status', authenticate, analyticsCtrl.integrationsStatus);
router.get('/integrations/accounts', authenticate, integrationsCtrl.listConnectedAccounts);
router.delete('/integrations/accounts/:id', authenticate, authorize('admin', 'nodal_officer'), integrationsCtrl.disconnectAccount);
router.get('/integrations/meta/auth-url', authenticate, integrationsCtrl.getMetaAuthUrl);
router.get('/integrations/meta/callback', integrationsCtrl.metaOAuthCallback);
router.get('/integrations/gemini/usage', authenticate, integrationsCtrl.geminiUsage);
router.post('/integrations/gemini/usage/reset', authenticate, authorize('admin', 'nodal_officer'), integrationsCtrl.resetUsage);
router.post('/integrations/gemini/test', authenticate, authorize('admin', 'nodal_officer'), integrationsCtrl.geminiTest);
router.get('/integrations/gemini/keys', authenticate, integrationsCtrl.getGeminiKeys);
router.post('/integrations/gemini/keys', authenticate, authorize('admin', 'nodal_officer'), validate(integrationsCtrl.addGeminiKeySchema), integrationsCtrl.createGeminiKey);
router.delete('/integrations/gemini/keys/:id', authenticate, authorize('admin', 'nodal_officer'), integrationsCtrl.removeGeminiKey);

// Auth
router.post('/auth/register', authLimiter, validate(authCtrl.registerSchema), authCtrl.register);
router.post('/auth/login', authLimiter, validate(authCtrl.loginSchema), authCtrl.login);
router.get('/auth/me', authenticate, authCtrl.me);

// Schemes
router.get('/schemes', authenticate, schemeCtrl.listSchemes);
router.post('/schemes', authenticate, authorize('admin', 'nodal_officer'), validate(schemeCtrl.createSchemeSchema), schemeCtrl.createScheme);
router.get('/schemes/:id', authenticate, schemeCtrl.getScheme);
router.patch('/schemes/:id', authenticate, authorize('admin', 'nodal_officer'), validate(schemeCtrl.updateSchemeSchema), schemeCtrl.updateScheme);
router.delete('/schemes/:id', authenticate, authorize('admin', 'nodal_officer'), schemeCtrl.deleteScheme);

// Real Social Media Ingestion
router.post('/ingestion/sync', authenticate, authorize('admin', 'nodal_officer'), validate(analyticsCtrl.syncSchema), analyticsCtrl.triggerSync);
router.get('/ingestion/logs', authenticate, analyticsCtrl.ingestionLogs);

// Analytics & Viral Content
router.get('/analytics/overview', authenticate, analyticsCtrl.overview);
router.get('/analytics/trends', authenticate, analyticsCtrl.trends);
router.get('/analytics/platforms', authenticate, analyticsCtrl.platforms);
router.get('/analytics/viral', authenticate, analyticsCtrl.viral);
router.get('/analytics/heatmap', authenticate, analyticsCtrl.heatmap);
router.post('/analytics/heatmap/scan', authenticate, authorize('admin', 'nodal_officer'), analyticsCtrl.scanRegions);

// Public Sentiment
router.get('/sentiment/topics', authenticate, analyticsCtrl.topics);
router.get('/sentiment/comments', authenticate, analyticsCtrl.comments);
router.post('/sentiment/analyze', authenticate, authorize('admin', 'nodal_officer'), analyticsCtrl.analyzeSentiment);

// Influencer & Public Voice Intelligence
router.get('/creators', authenticate, analyticsCtrl.listCreators);
router.get('/creators/:id', authenticate, analyticsCtrl.getCreator);
router.post('/creators/recalculate', authenticate, authorize('admin', 'nodal_officer'), analyticsCtrl.recalcCreators);

// AI Recommendations
router.get('/ai-insights', authenticate, analyticsCtrl.listInsights);
router.post('/ai-insights/generate', authenticate, authorize('admin', 'nodal_officer'), analyticsCtrl.generateInsights);

// AI Public Problem Detection System
router.get('/problems', authenticate, analyticsCtrl.listProblems);
router.post('/problems/detect', authenticate, authorize('admin', 'nodal_officer'), analyticsCtrl.detectProblems);
router.post('/problems/chat', authenticate, validate(analyticsCtrl.chatProblemSchema), analyticsCtrl.chatProblems);
router.patch('/problems/:id', authenticate, authorize('admin', 'nodal_officer'), validate(analyticsCtrl.updateProblemSchema), analyticsCtrl.updateProblemStatus);

export default router;

