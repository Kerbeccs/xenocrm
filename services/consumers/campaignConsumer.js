const Campaign = require('../../models/Campaign');
const CommunicationLog = require('../../models/CommunicationLog');
const Customer = require('../../models/Customer');
const segmentService = require('../segmentService');
const dummyVendorService = require('../dummyVendorService');
const messageBroker = require('../messageBroker');
const aiService = require('../aiService');

/**
 * Consumer service for processing campaign delivery asynchronously
 */
class CampaignConsumer {
    constructor() {
        this.isProcessing = false;
        this.batchSize = 10; // Process customers in batches
    }

    /**
     * Start consuming campaign delivery messages
     */
    async start() {
        try {
            await messageBroker.consume('campaign.delivery', this.processCampaignDelivery.bind(this));
            console.log('Campaign consumer started');
        } catch (error) {
            console.error('Failed to start campaign consumer:', error);
        }
    }

    /**
     * Process campaign delivery from message queue
     * @param {Object} message - Message from queue
     */
    async processCampaignDelivery(message) {
        if (this.isProcessing) {
            console.log('Campaign processing already in progress, skipping...');
            return;
        }

        this.isProcessing = true;
        
        try {
            const { data } = message;
            const { campaignId, rules, logicOperator, messageTemplate } = data;

            // Get campaign
            const campaign = await Campaign.findById(campaignId);
            if (!campaign) {
                throw new Error(`Campaign not found: ${campaignId}`);
            }

            // Find matching customers
            const matchingCustomers = await segmentService.findMatchingCustomers(rules, logicOperator || 'AND');
            
            console.log(`Processing campaign ${campaignId} for ${matchingCustomers.length} customers`);

            // Process customers in batches
            const batches = this.createBatches(matchingCustomers, this.batchSize);
            
            for (const batch of batches) {
                await this.processCustomerBatch(campaign, batch, messageTemplate);
                
                // Small delay between batches to prevent overwhelming the system
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            // Update campaign with final stats
            await this.updateCampaignStats(campaignId);

            // Publish analytics event
            await messageBroker.publishCampaignAnalytics({
                type: 'CAMPAIGN_PROCESSED',
                campaignId: campaignId,
                audienceSize: matchingCustomers.length,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('Error processing campaign delivery:', error);
            
            // Publish error event
            await messageBroker.publishCampaignAnalytics({
                type: 'CAMPAIGN_PROCESSING_ERROR',
                error: error.message,
                data: message.data,
                timestamp: new Date().toISOString()
            });
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Process a batch of customers for campaign delivery
     * @param {Object} campaign - Campaign object
     * @param {Array} customers - Array of customer objects
     * @param {string} messageTemplate - Message template
     */
    async processCustomerBatch(campaign, customers, messageTemplate) {
        const deliveryPromises = customers.map(async (customer) => {
            try {
                // Generate personalized message using AI
                const personalizedMessage = await this.generatePersonalizedMessage(
                    messageTemplate, 
                    customer, 
                    campaign
                );

                // Create communication log
                const log = new CommunicationLog({
                    campaign: campaign._id,
                    customer: customer._id,
                    messageContent: personalizedMessage,
                    status: 'PENDING'
                });
                await log.save();

                // Send message via dummy vendor service
                await dummyVendorService.sendMessage(
                    log._id,
                    customer.email,
                    personalizedMessage
                );

                console.log(`Message queued for customer: ${customer.email}`);

            } catch (error) {
                console.error(`Error processing customer ${customer.email}:`, error);
            }
        });

        // Wait for all deliveries in this batch to complete
        await Promise.all(deliveryPromises);
    }

    /**
     * Generate personalized message using AI
     * @param {string} template - Base message template
     * @param {Object} customer - Customer data
     * @param {Object} campaign - Campaign data
     * @returns {string} - Personalized message
     */
    async generatePersonalizedMessage(template, customer, campaign) {
        try {
            // Use AI to enhance the message based on customer data
            const customerData = customer.getSegmentationData();
            
            // Generate AI-enhanced message
            const aiSuggestions = await aiService.generateMessageSuggestions(
                campaign.name,
                'Customer Segment',
                customerData
            );

            // Use the first AI suggestion or fall back to template
            let personalizedMessage = template;
            
            if (aiSuggestions && aiSuggestions.length > 0) {
                personalizedMessage = aiSuggestions[0].body;
            }

            // Replace placeholders
            personalizedMessage = personalizedMessage.replace(/{name}/g, customer.name);
            personalizedMessage = personalizedMessage.replace(/\[Customer Name\]/g, customer.name);
            
            // Add customer-specific details
            if (customer.totalSpend > 0) {
                personalizedMessage = personalizedMessage.replace(/{totalSpend}/g, customer.totalSpend);
            }
            
            if (customer.visitCount > 0) {
                personalizedMessage = personalizedMessage.replace(/{visitCount}/g, customer.visitCount);
            }

            return personalizedMessage;

        } catch (error) {
            console.error('Error generating personalized message:', error);
            
            // Fall back to simple template replacement
            return template
                .replace(/{name}/g, customer.name)
                .replace(/\[Customer Name\]/g, customer.name);
        }
    }

    /**
     * Create batches from an array
     * @param {Array} array - Array to batch
     * @param {number} batchSize - Size of each batch
     * @returns {Array} - Array of batches
     */
    createBatches(array, batchSize) {
        const batches = [];
        for (let i = 0; i < array.length; i += batchSize) {
            batches.push(array.slice(i, i + batchSize));
        }
        return batches;
    }

    /**
     * Update campaign statistics
     * @param {string} campaignId - Campaign ID
     */
    async updateCampaignStats(campaignId) {
        try {
            const logs = await CommunicationLog.find({ campaign: campaignId });
            
            const sentCount = logs.filter(log => log.status === 'SENT').length;
            const failedCount = logs.filter(log => log.status === 'FAILED').length;
            const pendingCount = logs.filter(log => log.status === 'PENDING').length;

            await Campaign.findByIdAndUpdate(campaignId, {
                sentCount,
                failedCount,
                audienceSize: logs.length
            });

            console.log(`Updated campaign ${campaignId} stats: ${sentCount} sent, ${failedCount} failed, ${pendingCount} pending`);

        } catch (error) {
            console.error('Error updating campaign stats:', error);
        }
    }
}

module.exports = new CampaignConsumer();
