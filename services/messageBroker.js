const amqp = require('amqplib');

/**
 * Message Broker Service using RabbitMQ for pub-sub architecture
 */
class MessageBroker {
    constructor() {
        this.connection = null;
        this.channel = null;
        this.queues = {
            CUSTOMER_INGESTION: 'customer.ingestion',
            ORDER_INGESTION: 'order.ingestion',
            CAMPAIGN_DELIVERY: 'campaign.delivery',
            DELIVERY_RECEIPTS: 'delivery.receipts',
            CAMPAIGN_ANALYTICS: 'campaign.analytics'
        };
    }

    /**
     * Initialize connection to RabbitMQ
     */
    async connect() {
        try {
            const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
            this.connection = await amqp.connect(rabbitmqUrl);
            this.channel = await this.connection.createChannel();
            
            // Declare all queues
            await this.declareQueues();
            
            console.log('Connected to RabbitMQ');
        } catch (error) {
            console.error('Failed to connect to RabbitMQ:', error);
            throw error;
        }
    }

    /**
     * Declare all required queues
     */
    async declareQueues() {
        const queues = Object.values(this.queues);
        
        for (const queueName of queues) {
            await this.channel.assertQueue(queueName, {
                durable: true, // Queue survives broker restarts
                arguments: {
                    'x-message-ttl': 3600000 // 1 hour TTL
                }
            });
        }
    }

    /**
     * Publish message to a queue
     * @param {string} queueName - Name of the queue
     * @param {Object} message - Message to publish
     */
    async publish(queueName, message) {
        try {
            if (!this.channel) {
                await this.connect();
            }

            const messageBuffer = Buffer.from(JSON.stringify(message));
            
            await this.channel.sendToQueue(queueName, messageBuffer, {
                persistent: true, // Message survives broker restarts
                timestamp: Date.now()
            });
            
            console.log(`Message published to ${queueName}:`, message);
        } catch (error) {
            console.error(`Failed to publish message to ${queueName}:`, error);
            throw error;
        }
    }

    /**
     * Consume messages from a queue
     * @param {string} queueName - Name of the queue
     * @param {Function} handler - Message handler function
     */
    async consume(queueName, handler) {
        try {
            if (!this.channel) {
                await this.connect();
            }

            await this.channel.consume(queueName, async (msg) => {
                if (msg) {
                    try {
                        const message = JSON.parse(msg.content.toString());
                        await handler(message);
                        
                        // Acknowledge message after successful processing
                        this.channel.ack(msg);
                    } catch (error) {
                        console.error(`Error processing message from ${queueName}:`, error);
                        
                        // Reject message and requeue it
                        this.channel.nack(msg, false, true);
                    }
                }
            });

            console.log(`Started consuming from ${queueName}`);
        } catch (error) {
            console.error(`Failed to consume from ${queueName}:`, error);
            throw error;
        }
    }

    /**
     * Publish customer data for ingestion
     * @param {Object} customerData - Customer data to ingest
     */
    async publishCustomerIngestion(customerData) {
        await this.publish(this.queues.CUSTOMER_INGESTION, {
            type: 'CUSTOMER_INGESTION',
            data: customerData,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Publish order data for ingestion
     * @param {Object} orderData - Order data to ingest
     */
    async publishOrderIngestion(orderData) {
        await this.publish(this.queues.ORDER_INGESTION, {
            type: 'ORDER_INGESTION',
            data: orderData,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Publish campaign delivery request
     * @param {Object} campaignData - Campaign delivery data
     */
    async publishCampaignDelivery(campaignData) {
        await this.publish(this.queues.CAMPAIGN_DELIVERY, {
            type: 'CAMPAIGN_DELIVERY',
            data: campaignData,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Publish delivery receipt for processing
     * @param {Object} receiptData - Delivery receipt data
     */
    async publishDeliveryReceipt(receiptData) {
        await this.publish(this.queues.DELIVERY_RECEIPTS, {
            type: 'DELIVERY_RECEIPTS',
            data: receiptData,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Publish campaign analytics data
     * @param {Object} analyticsData - Campaign analytics data
     */
    async publishCampaignAnalytics(analyticsData) {
        await this.publish(this.queues.CAMPAIGN_ANALYTICS, {
            type: 'CAMPAIGN_ANALYTICS',
            data: analyticsData,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Close connection
     */
    async close() {
        try {
            if (this.channel) {
                await this.channel.close();
            }
            if (this.connection) {
                await this.connection.close();
            }
            console.log('RabbitMQ connection closed');
        } catch (error) {
            console.error('Error closing RabbitMQ connection:', error);
        }
    }
}

module.exports = new MessageBroker();
