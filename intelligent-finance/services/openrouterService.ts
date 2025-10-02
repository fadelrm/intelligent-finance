import { Transaction, Category, AccountType, AuditFinding } from "../types";
import { Insight } from '../components/Insights';
import { authService } from './authService';

const getOpenRouterClient = () => {
    const user = authService.getSession();
    if (!user) {
        return null;
    }
    const apiKey = authService.getOpenRouterApiKey(user.id);
    if (!apiKey) {
        return null;
    }
    return { apiKey };
}

export interface ClassificationResult {
    id: string; // original transaction id
    categoryId: string;
    aiConfidence: number;
    aiSuggestions: string[];
}

export const batchClassifyTransactions = async (
    transactions: Transaction[],
    categories: Category[]
): Promise<ClassificationResult[]> => {
    const client = getOpenRouterClient();
    if (!client || transactions.length === 0) {
        return transactions.map(t => ({
            id: t.id,
            categoryId: categories.find(c => c.name === 'Uncategorized')?.id || '',
            aiConfidence: 0,
            aiSuggestions: []
        }));
    }

    const categoryMap = new Map(categories.map(c => [c.name, c.id]));
    const validCategoryNames = [...categoryMap.keys()];

    try {
        const transactionList = transactions.map(t => `- "${t.description}" (ID: ${t.id})`).join('\n');
        
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${client.apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.origin,
                'X-Title': 'Intelligent Finance'
            },
            body: JSON.stringify({
                model: 'google/gemini-2.0-flash-exp',
                messages: [
                    {
                        role: 'system',
                        content: `You are an expert accountant. Classify each transaction into one of the following categories: ${validCategoryNames.join(', ')}. Respond with a JSON object that matches the provided schema. For each transaction, provide the single best category, a confidence score from 0.0 to 1.0, and up to two alternative categories.`
                    },
                    {
                        role: 'user',
                        content: `Classify the following financial transactions based on their descriptions:\n${transactionList}`
                    }
                ],
                response_format: {
                    type: "json_object"
                }
            })
        });

        if (!response.ok) {
            throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const jsonString = data.choices[0]?.message?.content?.trim();
        
        if (!jsonString) {
            throw new Error("No response content from OpenRouter API");
        }

        const result = JSON.parse(jsonString);

        if (result && Array.isArray(result.classifications)) {
            return result.classifications.map((item: any) => ({
                id: item.id,
                categoryId: categoryMap.get(item.category) || categoryMap.get('Uncategorized')!,
                aiConfidence: item.confidence || 0,
                aiSuggestions: (item.alternatives || []).map((alt: string) => categoryMap.get(alt)).filter(Boolean),
            }));
        }

        throw new Error("Invalid response structure from OpenRouter API");

    } catch (error) {
        console.error("Error batch classifying transactions with OpenRouter API:", error);
        throw error; // Re-throw to be caught by the App component for fallback
    }
};

const getPeriodSummary = (transactions: Transaction[], categories: Category[]) => {
    const categoryMap = new Map(categories.map(c => [c.id, c]));
    let totalRevenue = 0, totalExpenses = 0;
    const expenseByCategory = new Map<string, number>();
    const revenueByCategory = new Map<string, number>();

    transactions.forEach(t => {
        const process = (categoryId: string, amount: number) => {
             const category = categoryMap.get(categoryId);
             if (category?.type === AccountType.Revenue) {
                totalRevenue += amount;
                revenueByCategory.set(category.name, (revenueByCategory.get(category.name) || 0) + amount);
            } else if (category?.type === AccountType.Expense) {
                totalExpenses += amount;
                expenseByCategory.set(category.name, (expenseByCategory.get(category.name) || 0) + amount);
            }
        };
        if(t.splits && t.splits.length > 0) t.splits.forEach(s => process(s.categoryId, s.amount));
        else process(t.categoryId, t.amount);
    });

    const getTop = (map: Map<string, number>) => Object.fromEntries(Array.from(map.entries()).sort((a,b) => b[1]-a[1]).slice(0, 5));

    return {
        totalRevenue,
        totalExpenses,
        netIncome: totalRevenue - totalExpenses,
        topRevenueCategories: getTop(revenueByCategory),
        topExpenseCategories: getTop(expenseByCategory)
    };
};

export const generateFinancialInsights = async (
    currentTxs: Transaction[],
    previousTxs: Transaction[],
    categories: Category[],
    language: 'en' | 'id'
): Promise<{ narrative: string, insights: Insight[] }> => {
    const client = getOpenRouterClient();
    if (!client) {
        throw new Error("OpenRouter API client not available. Please set your API key in Settings.");
    }
    
    const currentPeriodSummary = getPeriodSummary(currentTxs, categories);
    const previousPeriodSummary = getPeriodSummary(previousTxs, categories);

    const dataSummary = { currentPeriod: currentPeriodSummary, previousPeriod: previousPeriodSummary };
    
    const narrativeSystemInstruction = {
        id: "Anda adalah seorang analis keuangan yang ramah dan berwawasan luas untuk pemilik usaha kecil di Indonesia. Semua angka keuangan dalam Rupiah Indonesia (IDR). Saat menyebutkan mata uang, gunakan format 'Rp 1.234.567'. Jadilah memberi semangat namun tetap lugas. Fokus pada angka-angka yang paling berdampak.",
        en: "You are a friendly and insightful financial analyst for a small business owner. All financial figures are in Indonesian Rupiah (IDR). When mentioning currency, use the format 'Rp 1,234,567'. Be encouraging but direct. Focus on the most impactful numbers."
    };

    const insightsSystemInstruction = {
        id: "Anda adalah seorang penasihat keuangan yang cerdas di Indonesia. Semua angka keuangan dalam Rupiah Indonesia (IDR). Saat menyebutkan mata uang dalam observasi dan saran Anda, gunakan format 'Rp 1.234.567'. Tujuan Anda adalah memberikan wawasan yang spesifik, didukung data, dan dapat ditindaklanjuti. Untuk setiap wawasan, berikan judul, observasi berbasis data, implikasi bisnis, saran konkret, dan tingkat keparahan ('good', 'warning', 'critical', 'info'). Balas dengan objek JSON yang sesuai dengan skema yang disediakan.",
        en: "You are a sharp financial advisor. All financial figures are in Indonesian Rupiah (IDR). When mentioning currency in your observations and suggestions, use the format 'Rp 1,234,567'. Your goal is to provide specific, data-backed, and actionable insights. For each insight, provide a title, a data-driven observation, the business implication, a concrete suggestion, and a severity level ('good', 'warning', 'critical', 'info'). Respond with a JSON object matching the provided schema."
    };

    try {
        const narrativeResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${client.apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.origin,
                'X-Title': 'Intelligent Finance'
            },
            body: JSON.stringify({
                model: 'google/gemini-2.0-flash-exp',
                messages: [
                    {
                        role: 'system',
                        content: narrativeSystemInstruction[language]
                    },
                    {
                        role: 'user',
                        content: `Analyze the following financial data summary and provide a concise, natural language paragraph (3-4 sentences) summarizing the business performance. Highlight key changes between the periods. Data: ${JSON.stringify(dataSummary)}`
                    }
                ]
            })
        });

        const insightsResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${client.apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.origin,
                'X-Title': 'Intelligent Finance'
            },
            body: JSON.stringify({
                model: 'google/gemini-2.0-flash-exp',
                messages: [
                    {
                        role: 'system',
                        content: insightsSystemInstruction[language]
                    },
                    {
                        role: 'user',
                        content: `Analyze this financial data and identify up to 4 key insights. Focus on significant changes, outliers, or important trends. Data: ${JSON.stringify(dataSummary)}`
                    }
                ],
                response_format: {
                    type: "json_object"
                }
            })
        });

        if (!narrativeResponse.ok || !insightsResponse.ok) {
            throw new Error(`OpenRouter API error: ${narrativeResponse.status} ${insightsResponse.status}`);
        }

        const narrativeData = await narrativeResponse.json();
        const insightsData = await insightsResponse.json();
        
        const narrative = narrativeData.choices[0]?.message?.content || '';
        const insightsResult = JSON.parse(insightsData.choices[0]?.message?.content || '{}');

        return {
            narrative,
            insights: insightsResult.insights || []
        };
    } catch (error) {
        console.error("Error generating financial insights from OpenRouter API:", error);
        throw new Error("Failed to communicate with the AI model for insights.");
    }
};

export const runFinancialAudit = async (
    transactions: Transaction[],
    categories: Category[],
    language: 'en' | 'id'
): Promise<AuditFinding[]> => {
    const client = getOpenRouterClient();
    if (!client) {
        throw new Error("OpenRouter API client not available. Please set your API key in Settings.");
    }

    const categoryInfo = categories.map(c => ({ id: c.id, name: c.name, type: c.type }));
    const transactionInfo = transactions.filter(t => !t.isDeleted).map(t => ({
        id: t.id,
        description: t.description,
        amount: t.amount,
        type: t.type,
        currentCategoryId: t.categoryId
    }));

    if (transactionInfo.length === 0) return [];
    
    const systemInstruction = {
        id: `Anda adalah seorang auditor keuangan ahli. Tugas Anda adalah meninjau daftar transaksi dan mengidentifikasi potensi kesalahan klasifikasi berdasarkan prinsip akuntansi standar.

Fokus pada kesalahan umum berikut:
1.  **Aset vs. Beban:** Pembelian besar peralatan (laptop, komputer, furnitur) yang dikategorikan sebagai 'Beban' sederhana harus dikategorikan ulang sebagai 'Aset' jangka panjang.
2.  **Pinjaman vs. Pendapatan:** Arus kas masuk besar yang dideskripsikan sebagai 'pinjaman' tetapi dikategorikan sebagai 'Pendapatan' harus dikategorikan ulang sebagai 'Liabilitas'.
3.  **Modal vs. Pendapatan:** Arus kas masuk yang dideskripsikan sebagai 'investasi', 'suntikan modal', atau 'modal' tetapi dikategorikan sebagai 'Pendapatan' harus dikategorikan ulang sebagai 'Ekuitas'.

Untuk setiap masalah yang Anda temukan, berikan ID transaksi, deskripsi singkat masalah, saran untuk kategori yang benar, alasan Anda, dan ID dari kategori yang direkomendasikan. Jika tidak ada masalah yang ditemukan, kembalikan array kosong. Balas dengan objek JSON yang sesuai dengan skema yang disediakan.`,
        en: `You are an expert financial auditor. Your task is to review a list of transactions and identify potential misclassifications based on standard accounting principles.

Focus on these common errors:
1.  **Asset vs. Expense:** Large purchases of equipment (laptops, computers, furniture) categorized as a simple 'Expense' should be re-categorized as a long-term 'Asset'.
2.  **Loan vs. Revenue:** Large cash inflows described as a 'loan' but categorized as 'Revenue' should be re-categorized as a 'Liability'.
3.  **Capital vs. Revenue:** Cash inflows described as 'investment', 'capital injection' but categorized as 'Revenue' should be re-categorized as 'Equity'.

For each issue you find, provide the transaction ID, a brief description of the issue, a suggestion for the correct category, your reasoning, and the ID of the recommended category. If no issues are found, return an empty array. Respond with a JSON object that matches the provided schema.`
    }

    try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${client.apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.origin,
                'X-Title': 'Intelligent Finance'
            },
            body: JSON.stringify({
                model: 'google/gemini-2.0-flash-exp',
                messages: [
                    {
                        role: 'system',
                        content: systemInstruction[language]
                    },
                    {
                        role: 'user',
                        content: `Audit the following transactions based on the provided categories. Identify common accounting errors. Data: ${JSON.stringify({ transactions: transactionInfo, categories: categoryInfo })}`
                    }
                ],
                response_format: {
                    type: "json_object"
                }
            })
        });

        if (!response.ok) {
            throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const result = JSON.parse(data.choices[0]?.message?.content || '{}');
        return result.findings || [];

    } catch (error) {
        console.error("Error running financial audit with OpenRouter API:", error);
        throw new Error("Failed to communicate with the AI model for the audit.");
    }
};

