import { GoogleGenAI, Type } from "@google/genai";
import { Transaction, Category, AccountType, AuditFinding } from "../types";
import { Insight } from '../components/Insights';
import { authService } from './authService';

const getAiClient = (): GoogleGenAI | null => {
    const user = authService.getSession();
    if (!user) {
        return null;
    }
    const apiKey = authService.getGeminiApiKey(user.id);
    if (!apiKey) {
        return null;
    }
    return new GoogleGenAI({ apiKey });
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
    const ai = getAiClient();
    if (!ai || transactions.length === 0) {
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
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Classify the following financial transactions based on their descriptions:\n${transactionList}`,
            config: {
                systemInstruction: `You are an expert accountant. Classify each transaction into one of the following categories: ${validCategoryNames.join(', ')}. Respond with a JSON object that matches the provided schema. For each transaction, provide the single best category, a confidence score from 0.0 to 1.0, and up to two alternative categories.`,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        classifications: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    id: { type: Type.STRING, description: "The original transaction ID provided." },
                                    category: { type: Type.STRING, description: "The most appropriate category name.", enum: validCategoryNames },
                                    confidence: { type: Type.NUMBER, description: "Your confidence in this classification, from 0.0 to 1.0." },
                                    alternatives: { type: Type.ARRAY, description: "Up to two alternative category names.", items: { type: Type.STRING, enum: validCategoryNames } }
                                },
                                required: ["id", "category", "confidence"]
                            }
                        }
                    },
                    required: ["classifications"]
                }
            }
        });

        const jsonString = response.text.trim();
        const result = JSON.parse(jsonString);

        if (result && Array.isArray(result.classifications)) {
            return result.classifications.map((item: any) => ({
                id: item.id,
                categoryId: categoryMap.get(item.category) || categoryMap.get('Uncategorized')!,
                aiConfidence: item.confidence || 0,
                aiSuggestions: (item.alternatives || []).map((alt: string) => categoryMap.get(alt)).filter(Boolean),
            }));
        }

        throw new Error("Invalid response structure from Gemini API");

    } catch (error) {
        console.error("Error batch classifying transactions with Gemini API:", error);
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
    const ai = getAiClient();
    if (!ai) {
        throw new Error("Gemini API client not available. Please set your API key in Settings.");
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


    const narrativePromise = ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Analyze the following financial data summary and provide a concise, natural language paragraph (3-4 sentences) summarizing the business performance. Highlight key changes between the periods. Data: ${JSON.stringify(dataSummary)}`,
        config: {
            systemInstruction: narrativeSystemInstruction[language]
        }
    });

    const insightsPromise = ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Analyze this financial data and identify up to 4 key insights. Focus on significant changes, outliers, or important trends. Data: ${JSON.stringify(dataSummary)}`,
        config: {
            systemInstruction: insightsSystemInstruction[language],
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    insights: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                title: { type: Type.STRING },
                                observation: { type: Type.STRING },
                                implication: { type: Type.STRING },
                                suggestion: { type: Type.STRING },
                                severity: { type: Type.STRING, enum: ['good', 'warning', 'critical', 'info'] },
                            },
                            required: ["title", "observation", "implication", "suggestion", "severity"]
                        }
                    }
                },
                required: ["insights"]
            }
        }
    });

    try {
        const [narrativeResponse, insightsResponse] = await Promise.all([narrativePromise, insightsPromise]);
        
        const narrative = narrativeResponse.text;
        const insightsResult = JSON.parse(insightsResponse.text.trim());

        return {
            narrative,
            insights: insightsResult.insights || []
        };
    } catch (error) {
        console.error("Error generating financial insights from Gemini API:", error);
        throw new Error("Failed to communicate with the AI model for insights.");
    }
};


export const runFinancialAudit = async (
    transactions: Transaction[],
    categories: Category[],
    language: 'en' | 'id'
): Promise<AuditFinding[]> => {
    const ai = getAiClient();
    if (!ai) {
        throw new Error("Gemini API client not available. Please set your API key in Settings.");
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
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: `Audit the following transactions based on the provided categories. Identify common accounting errors. Data: ${JSON.stringify({ transactions: transactionInfo, categories: categoryInfo })}`,
            config: {
                systemInstruction: systemInstruction[language],
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        findings: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    transactionId: { type: Type.STRING },
                                    issue: { type: Type.STRING },
                                    suggestion: { type: Type.STRING },
                                    reasoning: { type: Type.STRING },
                                    recommendedCategoryId: { type: Type.STRING },
                                },
                                required: ["transactionId", "issue", "suggestion", "reasoning", "recommendedCategoryId"]
                            }
                        }
                    },
                    required: ["findings"]
                }
            }
        });

        const result = JSON.parse(response.text.trim());
        return result.findings || [];

    } catch (error) {
        console.error("Error running financial audit with Gemini API:", error);
        throw new Error("Failed to communicate with the AI model for the audit.");
    }
};