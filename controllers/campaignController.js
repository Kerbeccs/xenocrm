const Campaign = require('../models/Campaign');
const Customer = require('../models/Customer');
const CommunicationLog = require('../models/CommunicationLog');
const segmentService = require('../services/segmentService');
const dummyVendorService = require('../services/dummyVendorService');
const aiService = require('../services/aiService');
const messageBroker = require('../services/messageBroker');

/**
 * @desc    Get audience size for given rules
 * @route   POST /api/campaigns/preview
 * @access  Private
 */
exports.previewAudience = async (req, res) => {
    try {
        const { rules, logicOperator } = req.body;

        // Basic validation
        if (!rules || !Array.isArray(rules) || rules.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Please provide at least one rule'
            });
        }

        // Get matching customers
        const matchingCustomers = await segmentService.findMatchingCustomers(rules, logicOperator || 'AND');

        res.status(200).json({
            success: true,
            audienceSize: matchingCustomers.length
        });
    } catch (error) {
        console.error(`Error previewing audience: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Server error'
        });
    }
};

/**
 * @desc    Create new campaign and deliver messages asynchronously
 * @route   POST /api/campaigns
 * @access  Private
 */
exports.createCampaign = async (req, res) => {
    try {
        const { name, rules, logicOperator, messageTemplate } = req.body;

        // Basic validation
        if (!name || !rules || !messageTemplate) {
            return res.status(400).json({
                success: false,
                error: 'Please provide campaign name, rules, and message template'
            });
        }

        // Get matching customers for preview
        const matchingCustomers = await segmentService.findMatchingCustomers(rules, logicOperator || 'AND');

        // Create campaign
        const campaign = await Campaign.create({
            name,
            rules,
            logicOperator: logicOperator || 'AND',
            messageTemplate,
            audienceSize: matchingCustomers.length,
            createdBy: req.user._id
        });

        // Publish campaign delivery to message queue for async processing
        await messageBroker.publishCampaignDelivery({
            campaignId: campaign._id,
            rules,
            logicOperator: logicOperator || 'AND',
            messageTemplate
        });

        res.status(201).json({
            success: true,
            data: campaign,
            message: 'Campaign created and queued for delivery'
        });
    } catch (error) {
        console.error(`Error creating campaign: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Server error'
        });
    }
};

/**
 * @desc    Get all campaigns
 * @route   GET /api/campaigns
 * @access  Private
 */
exports.getCampaigns = async (req, res) => {
    try {
        const campaigns = await Campaign.find()
            .populate('createdBy', 'name email')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: campaigns.length,
            data: campaigns
        });
    } catch (error) {
        console.error(`Error getting campaigns: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Server error'
        });
    }
};

/**
 * @desc    Get campaign details including logs
 * @route   GET /api/campaigns/:id
 * @access  Private
 */
exports.getCampaign = async (req, res) => {
    try {
        const campaign = await Campaign.findById(req.params.id)
            .populate('createdBy', 'name email');

        if (!campaign) {
            return res.status(404).json({
                success: false,
                error: 'No campaign found'
            });
        }

        // Get communication logs for this campaign
        const logs = await CommunicationLog.find({ campaign: req.params.id })
            .populate('customer', 'name email')
            .sort({ sentAt: -1 });

        res.status(200).json({
            success: true,
            data: {
                campaign,
                logs
            }
        });
    } catch (error) {
        console.error(`Error getting campaign: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Server error'
        });
    }
};

/**
 * @desc    Update delivery receipt (now uses pub-sub)
 * @route   POST /api/delivery-receipt
 * @access  Public (called by vendor API)
 */
exports.updateDeliveryReceipt = async (req, res) => {
    try {
        const { logId, status } = req.body;

        // Basic validation
        if (!logId || !status) {
            return res.status(400).json({
                success: false,
                error: 'Please provide log ID and status'
            });
        }

        // Check status is valid
        if (!['SENT', 'FAILED'].includes(status)) {
            return res.status(400).json({
                success: false,
                error: 'Status must be either SENT or FAILED'
            });
        }

        // Publish delivery receipt to message queue for batch processing
        await messageBroker.publishDeliveryReceipt({
            logId,
            status
        });

        res.status(200).json({
            success: true,
            message: 'Delivery receipt queued for processing'
        });
    } catch (error) {
        console.error(`Error updating delivery receipt: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Server error'
        });
    }
};

/**
 * @desc    Convert natural language to segmentation rules using AI
 * @route   POST /api/campaigns/ai/natural-language-rules
 * @access  Private
 */
exports.convertNaturalLanguageToRules = async (req, res) => {
    try {
        const { naturalLanguageQuery } = req.body;

        if (!naturalLanguageQuery) {
            return res.status(400).json({
                success: false,
                error: 'Please provide a natural language query'
            });
        }

        const rules = await aiService.convertNaturalLanguageToRules(naturalLanguageQuery);

        res.status(200).json({
            success: true,
            data: rules
        });
    } catch (error) {
        console.error(`Error converting natural language to rules: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to convert natural language to rules'
        });
    }
};

/**
 * @desc    Generate AI-driven message suggestions
 * @route   POST /api/campaigns/ai/message-suggestions
 * @access  Private
 */
exports.generateMessageSuggestions = async (req, res) => {
    try {
        const { campaignObjective, audienceType, customerData } = req.body;

        if (!campaignObjective) {
            return res.status(400).json({
                success: false,
                error: 'Please provide a campaign objective'
            });
        }

        const suggestions = await aiService.generateMessageSuggestions(
            campaignObjective,
            audienceType || 'General Audience',
            customerData || {}
        );

        res.status(200).json({
            success: true,
            data: suggestions
        });
    } catch (error) {
        console.error(`Error generating message suggestions: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to generate message suggestions'
        });
    }
};

/**
 * @desc    Generate campaign performance summary using AI
 * @route   POST /api/campaigns/ai/performance-summary
 * @access  Private
 */
exports.generatePerformanceSummary = async (req, res) => {
    try {
        const { campaignId } = req.params;

        const campaign = await Campaign.findById(campaignId);
        if (!campaign) {
            return res.status(404).json({
                success: false,
                error: 'Campaign not found'
            });
        }

        // Get campaign performance data
        const logs = await CommunicationLog.find({ campaign: campaignId })
            .populate('customer', 'name email totalSpend visitCount');

        const performanceData = {
            campaign: {
                name: campaign.name,
                audienceSize: campaign.audienceSize,
                sentCount: campaign.sentCount,
                failedCount: campaign.failedCount,
                createdAt: campaign.createdAt
            },
            logs: logs.map(log => ({
                status: log.status,
                sentAt: log.sentAt,
                customer: log.customer
            }))
        };

        const summary = await aiService.generatePerformanceSummary(performanceData);

        res.status(200).json({
            success: true,
            data: {
                summary,
                performanceData
            }
        });
    } catch (error) {
        console.error(`Error generating performance summary: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to generate performance summary'
        });
    }
};

/**
 * @desc    Suggest optimal send times using AI
 * @route   POST /api/campaigns/ai/suggest-send-times
 * @access  Private
 */
exports.suggestOptimalSendTimes = async (req, res) => {
    try {
        const { customerData } = req.body;

        if (!customerData || !Array.isArray(customerData)) {
            return res.status(400).json({
                success: false,
                error: 'Please provide customer data array'
            });
        }

        const suggestions = await aiService.suggestOptimalSendTimes(customerData);

        res.status(200).json({
            success: true,
            data: suggestions
        });
    } catch (error) {
        console.error(`Error suggesting send times: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to suggest optimal send times'
        });
    }
};

/**
 * @desc    Generate lookalike audiences using AI
 * @route   POST /api/campaigns/ai/lookalike-audiences
 * @access  Private
 */
exports.generateLookalikeAudiences = async (req, res) => {
    try {
        const { highPerformingSegment } = req.body;

        if (!highPerformingSegment) {
            return res.status(400).json({
                success: false,
                error: 'Please provide high-performing segment data'
            });
        }

        const suggestions = await aiService.generateLookalikeAudiences(highPerformingSegment);

        res.status(200).json({
            success: true,
            data: suggestions
        });
    } catch (error) {
        console.error(`Error generating lookalike audiences: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to generate lookalike audiences'
        });
    }
};

/**
 * @desc    Auto-tag campaign using AI
 * @route   POST /api/campaigns/ai/auto-tag
 * @access  Private
 */
exports.autoTagCampaign = async (req, res) => {
    try {
        const { campaignId } = req.params;

        const campaign = await Campaign.findById(campaignId);
        if (!campaign) {
            return res.status(404).json({
                success: false,
                error: 'Campaign not found'
            });
        }

        const campaignData = {
            name: campaign.name,
            rules: campaign.rules,
            messageTemplate: campaign.messageTemplate,
            audienceSize: campaign.audienceSize
        };

        const tags = await aiService.autoTagCampaign(campaignData);

        res.status(200).json({
            success: true,
            data: tags
        });
    } catch (error) {
        console.error(`Error auto-tagging campaign: ${error.message}`);
        res.status(500).json({
            success: false,
            error: 'Failed to auto-tag campaign'
        });
    }
};