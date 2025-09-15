const express = require('express');
const router = express.Router();
const { ensureAuth } = require('../../middleware/auth');
const {
    previewAudience,
    createCampaign,
    getCampaigns,
    getCampaign,
    convertNaturalLanguageToRules,
    generateMessageSuggestions,
    generatePerformanceSummary,
    suggestOptimalSendTimes,
    generateLookalikeAudiences,
    autoTagCampaign
} = require('../../controllers/campaignController');

// Basic campaign routes
router.post('/preview',
    //  ensureAuth,
    previewAudience);

router.post('/',
    //  ensureAuth,
    createCampaign);

router.get('/',
    //  ensureAuth,
    getCampaigns);

router.get('/:id',
    //  ensureAuth,
    getCampaign);

// AI-powered endpoints
router.post('/ai/natural-language-rules',
    //  ensureAuth,
    convertNaturalLanguageToRules);

router.post('/ai/message-suggestions',
    //  ensureAuth,
    generateMessageSuggestions);

router.post('/ai/performance-summary/:campaignId',
    //  ensureAuth,
    generatePerformanceSummary);

router.post('/ai/suggest-send-times',
    //  ensureAuth,
    suggestOptimalSendTimes);

router.post('/ai/lookalike-audiences',
    //  ensureAuth,
    generateLookalikeAudiences);

router.post('/ai/auto-tag/:campaignId',
    //  ensureAuth,
    autoTagCampaign);

module.exports = router;