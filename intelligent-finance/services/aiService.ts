import { Transaction, Category, AuditFinding } from '../types';
import { Insight } from '../components/Insights';
import { authService } from './authService';
import { batchClassifyTransactions as geminiClassify, generateFinancialInsights as geminiInsights, runFinancialAudit as geminiAudit } from './geminiService';
import { batchClassifyTransactions as openrouterClassify, generateFinancialInsights as openrouterInsights, runFinancialAudit as openrouterAudit } from './openrouterService';

export interface ClassificationResult {
    id: string;
    categoryId: string;
    aiConfidence: number;
    aiSuggestions: string[];
}

export const getAIClient = () => {
    const user = authService.getSession();
    if (!user) {
        return null;
    }
    const userData = authService.getUserData(user.id);
    return {
        provider: userData.aiProvider || 'gemini',
        model: userData.aiModel || 'gemini-2.5-flash',
        geminiKey: userData.geminiApiKey,
        openrouterKey: userData.openrouterApiKey,
    };
};

export const batchClassifyTransactions = async (
    transactions: Transaction[],
    categories: Category[]
): Promise<ClassificationResult[]> => {
    const client = getAIClient();
    if (!client) {
        return transactions.map(t => ({
            id: t.id,
            categoryId: categories.find(c => c.name === 'Uncategorized')?.id || '',
            aiConfidence: 0,
            aiSuggestions: []
        }));
    }

    try {
        if (client.provider === 'openrouter' && client.openrouterKey) {
            return await openrouterClassify(transactions, categories);
        } else if (client.provider === 'gemini' && client.geminiKey) {
            return await geminiClassify(transactions, categories);
        } else {
            throw new Error(`No API key available for provider: ${client.provider}`);
        }
    } catch (error) {
        console.error(`Error with ${client.provider} classification:`, error);
        throw error;
    }
};

export const generateFinancialInsights = async (
    currentTxs: Transaction[],
    previousTxs: Transaction[],
    categories: Category[],
    language: 'en' | 'id'
): Promise<{ narrative: string, insights: Insight[] }> => {
    const client = getAIClient();
    if (!client) {
        throw new Error("AI client not available. Please set your API key in Settings.");
    }

    try {
        if (client.provider === 'openrouter' && client.openrouterKey) {
            return await openrouterInsights(currentTxs, previousTxs, categories, language);
        } else if (client.provider === 'gemini' && client.geminiKey) {
            return await geminiInsights(currentTxs, previousTxs, categories, language);
        } else {
            throw new Error(`No API key available for provider: ${client.provider}`);
        }
    } catch (error) {
        console.error(`Error with ${client.provider} insights:`, error);
        throw error;
    }
};

export const runFinancialAudit = async (
    transactions: Transaction[],
    categories: Category[],
    language: 'en' | 'id'
): Promise<AuditFinding[]> => {
    const client = getAIClient();
    if (!client) {
        throw new Error("AI client not available. Please set your API key in Settings.");
    }

    try {
        if (client.provider === 'openrouter' && client.openrouterKey) {
            return await openrouterAudit(transactions, categories, language);
        } else if (client.provider === 'gemini' && client.geminiKey) {
            return await geminiAudit(transactions, categories, language);
        } else {
            throw new Error(`No API key available for provider: ${client.provider}`);
        }
    } catch (error) {
        console.error(`Error with ${client.provider} audit:`, error);
        throw error;
    }
};

export const getAvailableModels = () => {
    return [
        // Gemini models
        { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', provider: 'gemini' as const, description: 'Fast and efficient for most tasks' },
        { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', provider: 'gemini' as const, description: 'Most capable model for complex tasks' },
        
        // OpenRouter models
        { id: 'google/gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash (via OpenRouter)', provider: 'openrouter' as const, description: 'Latest Gemini model via OpenRouter' },
        { id: 'google/gemini-pro', name: 'Gemini Pro (via OpenRouter)', provider: 'openrouter' as const, description: 'Gemini Pro via OpenRouter' },
        { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini (via OpenRouter)', provider: 'openrouter' as const, description: 'Fast and cost-effective GPT-4 model' },
        { id: 'openai/gpt-4o', name: 'GPT-4o (via OpenRouter)', provider: 'openrouter' as const, description: 'Most capable OpenAI model' },
        { id: 'anthropic/claude-3-5-sonnet', name: 'Claude 3.5 Sonnet (via OpenRouter)', provider: 'openrouter' as const, description: 'Anthropic\'s most capable model' },
    ];
};

