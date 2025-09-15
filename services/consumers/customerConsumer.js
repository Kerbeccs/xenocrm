const Customer = require('../../models/Customer');
const messageBroker = require('../messageBroker');

/**
 * Consumer service for processing customer data ingestion asynchronously
 */
class CustomerConsumer {
    constructor() {
        this.isProcessing = false;
    }

    /**
     * Start consuming customer ingestion messages
     */
    async start() {
        try {
            await messageBroker.consume('customer.ingestion', this.processCustomerData.bind(this));
            console.log('Customer consumer started');
        } catch (error) {
            console.error('Failed to start customer consumer:', error);
        }
    }

    /**
     * Process customer data from message queue
     * @param {Object} message - Message from queue
     */
    async processCustomerData(message) {
        if (this.isProcessing) {
            console.log('Customer processing already in progress, skipping...');
            return;
        }

        this.isProcessing = true;
        
        try {
            const { data } = message;
            
            // Validate required fields
            if (!data.name || !data.email) {
                throw new Error('Missing required fields: name and email');
            }

            // Check if customer already exists
            const existingCustomer = await Customer.findOne({ email: data.email });
            
            if (existingCustomer) {
                // Update existing customer
                Object.assign(existingCustomer, data);
                await existingCustomer.save();
                console.log(`Updated existing customer: ${data.email}`);
            } else {
                // Create new customer
                const customer = new Customer(data);
                await customer.save();
                console.log(`Created new customer: ${data.email}`);
            }

            // Publish analytics event
            await messageBroker.publishCampaignAnalytics({
                type: 'CUSTOMER_CREATED',
                customerId: existingCustomer?._id || customer._id,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('Error processing customer data:', error);
            
            // Publish error event
            await messageBroker.publishCampaignAnalytics({
                type: 'CUSTOMER_PROCESSING_ERROR',
                error: error.message,
                data: message.data,
                timestamp: new Date().toISOString()
            });
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Process bulk customer data
     * @param {Array} customersData - Array of customer data
     */
    async processBulkCustomerData(customersData) {
        try {
            const results = {
                created: 0,
                updated: 0,
                errors: []
            };

            for (let i = 0; i < customersData.length; i++) {
                try {
                    const customerData = customersData[i];
                    
                    // Validate required fields
                    if (!customerData.name || !customerData.email) {
                        results.errors.push({
                            index: i,
                            error: 'Missing required fields: name and email',
                            data: customerData
                        });
                        continue;
                    }

                    // Check if customer already exists
                    const existingCustomer = await Customer.findOne({ email: customerData.email });
                    
                    if (existingCustomer) {
                        // Update existing customer
                        Object.assign(existingCustomer, customerData);
                        await existingCustomer.save();
                        results.updated++;
                    } else {
                        // Create new customer
                        const customer = new Customer(customerData);
                        await customer.save();
                        results.created++;
                    }

                } catch (error) {
                    results.errors.push({
                        index: i,
                        error: error.message,
                        data: customersData[i]
                    });
                }
            }

            console.log(`Bulk customer processing completed: ${results.created} created, ${results.updated} updated, ${results.errors.length} errors`);
            
            return results;

        } catch (error) {
            console.error('Error in bulk customer processing:', error);
            throw error;
        }
    }
}

module.exports = new CustomerConsumer();
