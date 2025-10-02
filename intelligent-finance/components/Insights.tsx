import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { Card } from './common/Card';
import { DateFilter } from './common/DateFilter';
import { Transaction, Category, Account, AccountType, AuditFinding } from '../types';
import { LightbulbIcon, ArrowTrendingUpIcon, ShieldExclamationIcon, ArrowUpIcon, ArrowDownIcon, ExclamationCircleIcon, CheckCircleIcon, SparklesIcon } from './common/icons';
import { generateFinancialInsights, runFinancialAudit } from '../services/geminiService';
import { Loading } from './common/Loading';
import { AIAuditModal } from './AIAuditModal';
import { useLocalization, Language } from '../App';

interface InsightsProps {
    transactions: Transaction[];
    categories: Category[];
    accounts: Account[];
    onApplyAuditFixes: (fixes: { transactionId: string, newCategoryId: string }[]) => void;
    language: Language;
}

const formatCurrency = (value: number, short = false) => {
    const absValue = Math.abs(value);
    
    if (short) {
        if (absValue >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(1)} M`;
        if (absValue >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1)} Jt`;
        if (absValue >= 1_000) return `Rp ${(value / 1_000).toFixed(1)} Rb`;
    }

    const formatted = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(absValue);
    return value < 0 ? `- ${formatted}` : formatted;
};

const getPeriodStats = (transactions: Transaction[], categories: Category[]) => {
    const categoryMap = new Map(categories.map(c => [c.id, c]));
    const revenueCategoryIds = new Set(categories.filter(c => c.type === AccountType.Revenue).map(c => c.id));
    const expenseCategoryIds = new Set(categories.filter(c => c.type === AccountType.Expense).map(c => c.id));

    let totalRevenue = 0;
    let totalExpenses = 0;
    const expenseByCategory = new Map<string, number>();
    const revenueByCategory = new Map<string, number>();

    transactions.forEach(t => {
        const process = (categoryId: string, amount: number) => {
             if (revenueCategoryIds.has(categoryId)) {
                totalRevenue += amount;
                revenueByCategory.set(categoryId, (revenueByCategory.get(categoryId) || 0) + amount);
            } else if (expenseCategoryIds.has(categoryId)) {
                totalExpenses += amount;
                expenseByCategory.set(categoryId, (expenseByCategory.get(categoryId) || 0) + amount);
            }
        };
        if(t.splits && t.splits.length > 0) {
            t.splits.forEach(s => process(s.categoryId, s.amount));
        } else {
            process(t.categoryId, t.amount);
        }
    });

    const netIncome = totalRevenue - totalExpenses;
    const profitMargin = totalRevenue > 0 ? (netIncome / totalRevenue) * 100 : (netIncome === 0 ? 0 : -100);

    const getTopCategories = (map: Map<string, number>, count = 5) => {
        return Array.from(map.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, count)
            .map(([id, amount]) => ({ name: categoryMap.get(id)?.name || 'Unknown', amount }));
    };

    return { totalRevenue, totalExpenses, netIncome, profitMargin, topRevenue: getTopCategories(revenueByCategory), topExpenses: getTopCategories(expenseByCategory) };
};

export type InsightSeverity = 'good' | 'warning' | 'critical' | 'info';

export interface Insight {
    title: string;
    observation: string;
    implication: string;
    suggestion: string;
    severity: InsightSeverity;
}

const severityConfig = {
    good: { bg: 'bg-green-50 dark:bg-green-900/50', border: 'border-green-500', iconBg: 'bg-green-100 dark:bg-green-900', iconText: 'text-green-600 dark:text-green-300', icon: <CheckCircleIcon className="h-6 w-6"/> },
    warning: { bg: 'bg-yellow-50 dark:bg-yellow-900/50', border: 'border-yellow-500', iconBg: 'bg-yellow-100 dark:bg-yellow-900', iconText: 'text-yellow-600 dark:text-yellow-300', icon: <ExclamationCircleIcon className="h-6 w-6"/> },
    critical: { bg: 'bg-red-50 dark:bg-red-900/50', border: 'border-red-500', iconBg: 'bg-red-100 dark:bg-red-900', iconText: 'text-red-600 dark:text-red-300', icon: <ShieldExclamationIcon className="h-6 w-6"/> },
    info: { bg: 'bg-blue-50 dark:bg-blue-900/50', border: 'border-blue-500', iconBg: 'bg-blue-100 dark:bg-blue-900', iconText: 'text-blue-600 dark:text-blue-300', icon: <LightbulbIcon className="h-6 w-6"/> },
};

const InsightCard: React.FC<{ insight: Insight }> = ({ insight }) => {
    const { t } = useLocalization();
    const classes = severityConfig[insight.severity] || severityConfig.info;
    return (
        <div className={`p-5 rounded-2xl border-l-4 ${classes.bg} ${classes.border}`}>
            <div className="flex items-start">
                <div className={`flex-shrink-0 p-3 rounded-full ${classes.iconBg} ${classes.iconText}`}>{classes.icon}</div>
                <div className="ml-4 flex-1">
                    <h3 className="font-semibold">{insight.title}</h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1">{insight.observation}</p>
                    <p className="text-sm italic text-neutral-500 dark:text-neutral-400 mt-2">{insight.implication}</p>
                    <div className="mt-3 p-3 bg-white/50 dark:bg-black/20 rounded-lg"><p className="text-sm"><strong className="font-medium">{t('insights.suggestion')}:</strong> {insight.suggestion}</p></div>
                </div>
            </div>
        </div>
    );
};

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

interface StatCardProps {
    title: string;
    value: string;
    subtitle?: string;
    severity?: 'good' | 'average' | 'warning' | 'neutral';
}

const StatCard: React.FC<StatCardProps> = ({ title, value, subtitle, severity = 'neutral' }) => {
    const severityClasses = {
        good: 'border-l-green-500',
        average: 'border-l-yellow-500',
        warning: 'border-l-red-500',
        neutral: 'border-l-neutral-300 dark:border-l-neutral-700'
    };
    
    const valueColorClass = {
        good: 'text-green-600 dark:text-green-400',
        average: 'text-yellow-600 dark:text-yellow-400',
        warning: 'text-red-600 dark:text-red-400',
        neutral: 'text-neutral-800 dark:text-neutral-100'
    };

    return (
        <Card contentClassName="!p-5" className={`${severityClasses[severity]} border-l-4`}>
            <div>
                <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400 truncate">{title}</p>
                <p className={`text-3xl font-bold mt-2 ${valueColorClass[severity]}`}>{value}</p>
                {subtitle && <p className="text-xs text-neutral-400 mt-1">{subtitle}</p>}
            </div>
        </Card>
    );
};

const BusinessHealthScore: React.FC<{ currentStats: ReturnType<typeof getPeriodStats>; previousStats: ReturnType<typeof getPeriodStats>; }> = ({ currentStats, previousStats }) => {
    const { t } = useLocalization();
    const score = useMemo(() => {
        let totalScore = 0;
        const profitMargin = currentStats.profitMargin;
        totalScore += Math.max(0, Math.min(25, (profitMargin / 25) * 25));
        if (currentStats.netIncome > previousStats.netIncome) totalScore += 15;
        if (currentStats.netIncome > 0) totalScore += 30;
        else if (currentStats.netIncome > previousStats.netIncome) totalScore += 10;
        if (currentStats.totalRevenue > previousStats.totalRevenue) totalScore += 15;
        const expenseGrowth = previousStats.totalExpenses > 0 ? ((currentStats.totalExpenses - previousStats.totalExpenses) / Math.abs(previousStats.totalExpenses)) * 100 : (currentStats.totalExpenses > 0 ? 100 : 0);
        const revenueGrowthPercent = previousStats.totalRevenue > 0 ? ((currentStats.totalRevenue - previousStats.totalRevenue) / Math.abs(previousStats.totalRevenue)) * 100 : (currentStats.totalRevenue > 0 ? 100 : 0);
        if (expenseGrowth < revenueGrowthPercent || currentStats.totalExpenses < previousStats.totalExpenses) totalScore += 15;
        return Math.round(totalScore);
    }, [currentStats, previousStats]);

    const { severity, label } = useMemo((): { severity: 'good' | 'average' | 'warning'; label: string } => {
        if (score >= 80) return { severity: 'good', label: t('insights.health.excellent') };
        if (score >= 60) return { severity: 'good', label: t('insights.health.good') };
        if (score >= 40) return { severity: 'average', label: t('insights.health.average') };
        return { severity: 'warning', label: t('insights.health.needsAttention') };
    }, [score, t]);
    
    return (
       <StatCard 
            title={t('insights.health.title')}
            value={score.toString()}
            subtitle={label}
            severity={severity}
       />
    );
};

const CashFlowInsights: React.FC<{ transactions: Transaction[], accounts: Account[] }> = ({ transactions, accounts }) => {
    const { t } = useLocalization();
    const { burnRate, runway } = useMemo(() => {
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
        
        const recentTxs = transactions.filter(t => new Date(t.date) >= threeMonthsAgo);
        
        const netCashFlow = recentTxs.reduce((sum, t) => sum + (t.type === 'credit' ? t.amount : -t.amount), 0);
        const burnRate = netCashFlow > 0 ? 0 : -netCashFlow / 3;

        const totalCash = accounts.reduce((sum, acc) => {
            const balance = transactions.filter(t => t.accountId === acc.id).reduce((bal, t) => bal + (t.type === 'credit' ? t.amount : -t.amount), 0);
            return sum + balance;
        }, 0);

        const runway = burnRate > 0 && totalCash > 0 ? totalCash / burnRate : Infinity;
        
        return { burnRate, runway };
    }, [transactions, accounts]);

    const runwaySeverity = () => {
        if (!isFinite(runway)) return 'good';
        if (runway < 3) return 'warning';
        if (runway < 6) return 'average';
        return 'good';
    };

    return (
        <>
            <StatCard
                title={t('insights.burnRate')}
                value={formatCurrency(burnRate, true)}
                subtitle={t('insights.burnRate_desc')}
                severity={burnRate > 0 ? 'warning' : 'good'}
            />
             <StatCard
                title={t('insights.cashRunway')}
                value={isFinite(runway) ? `${runway.toFixed(1)} ${t('insights.months')}` : '∞'}
                subtitle={t('insights.cashRunway_desc')}
                severity={runwaySeverity()}
            />
        </>
    );
};


const Insights: React.FC<InsightsProps> = ({ transactions, categories, accounts, onApplyAuditFixes, language }) => {
    const { t } = useLocalization();
    const [endDate, setEndDate] = useState(formatDateForInput(new Date()));
    const [startDate, setStartDate] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 29); return formatDateForInput(d); });
    const [activeFilter, setActiveFilter] = useState('30d');
    
    const [isInsightsLoading, setIsInsightsLoading] = useState(true);
    const [insightsError, setInsightsError] = useState<string | null>(null);
    const [narrative, setNarrative] = useState('');
    const [insights, setInsights] = useState<Insight[]>([]);
    
    const [isAuditing, setIsAuditing] = useState(false);
    const [auditError, setAuditError] = useState<string | null>(null);
    const [auditResults, setAuditResults] = useState<AuditFinding[] | null>(null);


    const { currentTxs, previousTxs, currentStats, previousStats } = useMemo(() => {
        const currentPeriodStart = new Date(startDate); const currentPeriodEnd = new Date(endDate);
        const periodLength = Math.round((currentPeriodEnd.getTime() - currentPeriodStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        const previousPeriodEnd = new Date(currentPeriodStart); previousPeriodEnd.setDate(previousPeriodEnd.getDate() - 1);
        const previousPeriodStart = new Date(previousPeriodEnd); previousPeriodStart.setDate(previousPeriodStart.getDate() - (periodLength - 1));
        const currentTxs = transactions.filter(t => new Date(t.date) >= currentPeriodStart && new Date(t.date) <= currentPeriodEnd);
        const previousTxs = transactions.filter(t => new Date(t.date) >= previousPeriodStart && new Date(t.date) <= previousPeriodEnd);
        return { currentTxs, previousTxs, currentStats: getPeriodStats(currentTxs, categories), previousStats: getPeriodStats(previousTxs, categories) };
    }, [transactions, categories, startDate, endDate]);

    const getInsights = useCallback(async () => {
        setIsInsightsLoading(true);
        setInsightsError(null);
        try {
            const { narrative, insights } = await generateFinancialInsights(currentTxs, previousTxs, categories, language);
            setNarrative(narrative);
            setInsights(insights);
        } catch (err) {
            console.error(err);
            setInsightsError(t('insights.error_ai'));
            setNarrative('');
            setInsights([]);
        } finally {
            setIsInsightsLoading(false);
        }
    }, [currentTxs, previousTxs, categories, language, t]);

    useEffect(() => {
        getInsights();
    }, [getInsights]);
    
    const handleRunAudit = async () => {
        setIsAuditing(true);
        setAuditError(null);
        setAuditResults(null);
        try {
            const findings = await runFinancialAudit(transactions, categories, language);
            setAuditResults(findings);
        } catch (err: any) {
            setAuditError(err.message || t('insights.error_audit_unknown'));
        } finally {
            setIsAuditing(false);
        }
    };
    
    const handleFixesApplied = () => {
        setAuditResults(null); // Close modal on success
        // Optionally, re-run insights
        getInsights();
    };

    return (
        <div className="space-y-6">
            {auditResults !== null && (
                <AIAuditModal
                    isOpen={true}
                    onClose={() => setAuditResults(null)}
                    findings={auditResults}
                    transactions={transactions}
                    categories={categories}
                    onApplyFixes={(fixes) => {
                        onApplyAuditFixes(fixes);
                        handleFixesApplied();
                    }}
                />
            )}
            <div className="flex flex-wrap justify-between items-center gap-4">
                <h1 className="text-3xl font-bold">{t('insights.title')}</h1>
                <div className="flex items-center gap-2">
                    <button onClick={handleRunAudit} disabled={isAuditing} className="flex items-center px-3 py-2 text-sm font-medium text-primary-700 bg-primary-100 rounded-lg hover:bg-primary-200 disabled:opacity-50 disabled:cursor-not-allowed">
                        <SparklesIcon className={`h-5 w-5 mr-2 ${isAuditing ? 'animate-pulse' : ''}`}/>
                        {isAuditing ? t('insights.auditing') : t('insights.runAuditBtn')}
                    </button>
                    <DateFilter activeFilter={activeFilter} startDate={startDate} endDate={endDate}
                        onFilterChange={({startDate, endDate, activeFilter}) => { setStartDate(startDate); setEndDate(endDate); setActiveFilter(activeFilter); }} />
                </div>
            </div>
             {auditError && <p className="text-red-500 text-sm bg-red-50 dark:bg-red-900/50 p-3 rounded-lg">{auditError}</p>}

            <Card title={t('insights.summaryTitle')}>
                 {isInsightsLoading && <Loading text={t('insights.analyzing')} />}
                 {insightsError && <p className="text-red-500 text-sm">{insightsError}</p>}
                 {!isInsightsLoading && !insightsError && <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">{narrative}</p>}
            </Card>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <BusinessHealthScore currentStats={currentStats} previousStats={previousStats} />
                <CashFlowInsights transactions={transactions} accounts={accounts} />
            </div>

            <h2 className="text-xl font-bold pt-4">{t('insights.detailsTitle')}</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                 {isInsightsLoading && Array.from({ length: 4 }).map((_, i) => <Card key={i} className="h-48 animate-pulse"><div className="bg-neutral-200 dark:bg-neutral-700 h-full w-full rounded-lg"></div></Card>)}
                 {!isInsightsLoading && insights.map((insight, index) => <InsightCard key={index} insight={insight} />)}
                 {!isInsightsLoading && insights.length === 0 && !insightsError && <p className="text-sm text-center text-neutral-500 py-8 lg:col-span-2">{t('insights.noInsights')}</p>}
            </div>
        </div>
    );
};

export default Insights;