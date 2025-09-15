const CommunicationLog = require('../../models/CommunicationLog');
const Campaign = require('../../models/Campaign');
const messageBroker = require('../messageBroker');

/**
 * Consumer service for processing delivery receipts in batches
 */
class DeliveryReceiptConsumer {
    constructor() {
        this.isProcessing = false;
        this.batchSize = 50; // Process receipts in batches
        this.pendingReceipts = [];
        this.batchTimeout = 5000; // 5 seconds timeout for batching
    }

    /**
     * Start consuming delivery receipt messages
     */
    async start() {
        try {
            await messageBroker.consume('delivery.receipts', this.processDeliveryReceipt.bind(this));
            console.log('Delivery receipt consumer started');
            
            // Start batch processing timer
            this.startBatchTimer();
        } catch (error) {
            console.error('Failed to start delivery receipt consumer:', error);
        }
    }

    /**
     * Process individual delivery receipt
     * @param {Object} message - Message from queue
     */
    async processDeliveryReceipt(message) {
        try {
            const { data } = message;
            const { logId, status } = data;

            // Add to pending batch
            this.pendingReceipts.push({ logId, status, timestamp: Date.now() });

            // Process immediately if batch is full
            if (this.pendingReceipts.length >= this.batchSize) {
                await this.processBatch();
            }

        } catch (error) {
            console.error('Error processing delivery receipt:', error);
        }
    }

    /**
     * Start batch processing timer
     */
    startBatchTimer() {
        setInterval(async () => {
            if (this.pendingReceipts.length > 0) {
                await this.processBatch();
            }
        }, this.batchTimeout);
    }

    /**
     * Process batch of delivery receipts
     */
    async processBatch() {
        if (this.isProcessing || this.pendingReceipts.length === 0) {
            return;
        }

        this.isProcessing = true;
        
        try {
            const batch = [...this.pendingReceipts];
            this.pendingReceipts = [];

            console.log(`Processing batch of ${batch.length} delivery receipts`);

            // Group receipts by campaign for efficient updates
            const receiptsByCampaign = {};
            
            for (const receipt of batch) {
                const log = await CommunicationLog.findById(receipt.logId);
                if (log) {
                    const campaignId = log.campaign.toString();
                    if (!receiptsByCampaign[campaignId]) {
                        receiptsByCampaign[campaignId] = [];
                    }
                    receiptsByCampaign[campaignId].push({
                        logId: receipt.logId,
                        status: receipt.status,
                        log: log
                    });
                }
            }

            // Process each campaign's receipts
            const campaignUpdatePromises = Object.entries(receiptsByCampaign).map(
                ([campaignId, receipts]) => this.updateCampaignReceipts(campaignId, receipts)
            );

            await Promise.all(campaignUpdatePromises);

            console.log(`Successfully processed batch of ${batch.length} delivery receipts`);

        } catch (error) {
            console.error('Error processing delivery receipt batch:', error);
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Update delivery receipts for a specific campaign
     * @param {string} campaignId - Campaign ID
     * @param {Array} receipts - Array of receipt data
     */
    async updateCampaignReceipts(campaignId, receipts) {
        try {
            // Update individual logs
            const logUpdatePromises = receipts.map(async ({ logId, status, log }) => {
                if (log) {
                    log.status = status;
                    log.updatedAt = new Date();
                    return log.save();
                }
            });

            await Promise.all(logUpdatePromises);

            // Update campaign statistics
            await this.updateCampaignStats(campaignId);

            // Publish analytics event
            await messageBroker.publishCampaignAnalytics({
                type: 'DELIVERY_RECEIPTS_PROCESSED',
                campaignId: campaignId,
                receiptCount: receipts.length,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error(`Error updating campaign ${campaignId} receipts:`, error);
        }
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

    /**
     * Get pending receipts count
     * @returns {number} - Number of pending receipts
     */
    getPendingCount() {
        return this.pendingReceipts.length;
    }

    /**
     * Force process pending receipts
     */
    async forceProcessPending() {
        if (this.pendingReceipts.length > 0) {
            await this.processBatch();
        }
    }
}

module.exports = new DeliveryReceiptConsumer();
