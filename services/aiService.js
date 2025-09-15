const { GoogleGenerativeAI } = require('@google/generative-ai');

/**
 * AI Service using Google Gemini API for various CRM features
 */
class AIService {
    constructor() {
        this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || 'AIzaSyD20EjSlcaEG79WD_8qH7cL3EG8SlAUsAI');
        this.model = this.genAI.getGenerativeModel({ model: "gemini-pro" });
    }

    /**
     * Convert natural language query to segmentation rules
     * @param {string} naturalLanguageQuery - User's natural language query
     * @returns {Object} - Parsed rules and logic operator
     */
    async convertNaturalLanguageToRules(naturalLanguageQuery) {
        try {
            const prompt = `
            Convert this natural language query to JSON segmentation rules for a CRM system:
            
            Query: "${naturalLanguageQuery}"
            
            Available fields: totalSpend, visitCount, lastVisitDate, inactiveDays, averageOrderValue, lifetimeValue, emailOpens, emailClicks, age, gender, city, country, status
            
            Available operators: >, <, >=, <=, ==, !=, contains, not_contains
            
            Return JSON format:
            {
                "rules": [
                    {"field": "totalSpend", "operator": ">", "value": 10000},
                    {"field": "visitCount", "operator": "<", "value": 3}
                ],
                "logicOperator": "AND"
            }
            
            Only return valid JSON, no additional text.
            `;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();
            
            // Parse the JSON response
            const cleanedText = text.replace(/```json\n?|\n?```/g, '').trim();
            return JSON.parse(cleanedText);
        } catch (error) {
            console.error('Error converting natural language to rules:', error);
            throw new Error('Failed to convert natural language to rules');
        }
    }

    /**
     * Generate AI-driven message suggestions for campaigns
     * @param {string} campaignObjective - The objective of the campaign
     * @param {string} audienceType - Type of audience being targeted
     * @param {Object} customerData - Sample customer data for personalization
     * @returns {Array} - Array of message suggestions
     */
    async generateMessageSuggestions(campaignObjective, audienceType, customerData = {}) {
        try {
            const prompt = `
            Generate 3 personalized email message suggestions for a CRM campaign:
            
            Campaign Objective: ${campaignObjective}
            Audience Type: ${audienceType}
            Sample Customer Data: ${JSON.stringify(customerData)}
            
            Requirements:
            - Use customer's name and personal details
            - Match the campaign objective
            - Include relevant offers based on their purchase history
            - Keep tone professional but engaging
            - Include clear call-to-action
            - Use {name} placeholder for customer name
            - Keep messages under 200 words
            
            Return as JSON array:
            [
                {
                    "subject": "Email Subject 1",
                    "body": "Hi {name}, here's your personalized message...",
                    "tone": "friendly"
                },
                {
                    "subject": "Email Subject 2", 
                    "body": "Hi {name}, here's your personalized message...",
                    "tone": "urgent"
                },
                {
                    "subject": "Email Subject 3",
                    "body": "Hi {name}, here's your personalized message...",
                    "tone": "professional"
                }
            ]
            
            Only return valid JSON, no additional text.
            `;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();
            
            const cleanedText = text.replace(/```json\n?|\n?```/g, '').trim();
            return JSON.parse(cleanedText);
        } catch (error) {
            console.error('Error generating message suggestions:', error);
            throw new Error('Failed to generate message suggestions');
        }
    }

    /**
     * Generate campaign performance summary
     * @param {Object} campaignData - Campaign performance data
     * @returns {string} - Human-readable performance summary
     */
    async generatePerformanceSummary(campaignData) {
        try {
            const prompt = `
            Generate a human-readable campaign performance summary:
            
            Campaign Data: ${JSON.stringify(campaignData)}
            
            Create an insightful summary that includes:
            - Overall performance metrics
            - Key insights and patterns
            - Recommendations for improvement
            - Audience engagement analysis
            
            Keep it concise but informative (2-3 paragraphs).
            `;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            return response.text();
        } catch (error) {
            console.error('Error generating performance summary:', error);
            return 'Unable to generate performance summary at this time.';
        }
    }

    /**
     * Suggest optimal send times for campaigns
     * @param {Array} customerData - Array of customer data
     * @returns {Object} - Optimal send time suggestions
     */
    async suggestOptimalSendTimes(customerData) {
        try {
            const prompt = `
            Analyze customer engagement patterns and suggest optimal send times:
            
            Customer Data: ${JSON.stringify(customerData.slice(0, 10))} // Sample data
            
            Based on email opens, clicks, and visit patterns, suggest:
            - Best day of week to send
            - Best time of day to send
            - Audience-specific timing recommendations
            
            Return JSON format:
            {
                "bestDayOfWeek": "Tuesday",
                "bestTimeOfDay": "10:00 AM",
                "audienceSpecific": {
                    "highValue": "Monday 9:00 AM",
                    "inactive": "Friday 2:00 PM"
                },
                "reasoning": "Brief explanation of recommendations"
            }
            `;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();
            
            const cleanedText = text.replace(/```json\n?|\n?```/g, '').trim();
            return JSON.parse(cleanedText);
        } catch (error) {
            console.error('Error suggesting send times:', error);
            return {
                bestDayOfWeek: 'Tuesday',
                bestTimeOfDay: '10:00 AM',
                audienceSpecific: {},
                reasoning: 'Default recommendation based on general best practices'
            };
        }
    }

    /**
     * Generate lookalike audience suggestions
     * @param {Object} highPerformingSegment - Data about high-performing segment
     * @returns {Array} - Suggested lookalike audience rules
     */
    async generateLookalikeAudiences(highPerformingSegment) {
        try {
            const prompt = `
            Based on this high-performing customer segment, suggest lookalike audiences:
            
            High-Performing Segment: ${JSON.stringify(highPerformingSegment)}
            
            Suggest 3-5 similar audience segments that might perform well:
            - Similar demographic characteristics
            - Similar behavioral patterns
            - Complementary segments
            
            Return JSON format:
            {
                "suggestions": [
                    {
                        "name": "Similar High Spenders",
                        "rules": [
                            {"field": "totalSpend", "operator": ">", "value": 8000},
                            {"field": "visitCount", "operator": ">", "value": 2}
                        ],
                        "logicOperator": "AND"
                    }
                ]
            }
            `;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();
            
            const cleanedText = text.replace(/```json\n?|\n?```/g, '').trim();
            return JSON.parse(cleanedText);
        } catch (error) {
            console.error('Error generating lookalike audiences:', error);
            return { suggestions: [] };
        }
    }

    /**
     * Auto-tag campaigns based on audience and message intent
     * @param {Object} campaignData - Campaign data including rules and message
     * @returns {Array} - Suggested tags for the campaign
     */
    async autoTagCampaign(campaignData) {
        try {
            const prompt = `
            Analyze this campaign and suggest appropriate tags:
            
            Campaign Data: ${JSON.stringify(campaignData)}
            
            Suggest 3-5 relevant tags based on:
            - Audience characteristics
            - Message intent and tone
            - Campaign objective
            - Customer lifecycle stage
            
            Return JSON format:
            {
                "tags": ["Win-back", "High Value", "Seasonal", "Retention", "Upsell"]
            }
            `;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();
            
            const cleanedText = text.replace(/```json\n?|\n?```/g, '').trim();
            return JSON.parse(cleanedText);
        } catch (error) {
            console.error('Error auto-tagging campaign:', error);
            return { tags: ['General'] };
        }
    }
}

module.exports = new AIService();
