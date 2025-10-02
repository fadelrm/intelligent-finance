import React, { useState, useMemo } from 'react';
import { Card } from './common/Card';
import { DateFilter } from './common/DateFilter';
import { Transaction, Category, AccountType } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { AdjustmentsHorizontalIcon, ArrowDownIcon, ArrowUpIcon } from './common/icons';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useLocalization } from '../App';

interface ComparativeAnalysisProps {
    transactions: Transaction[];
    categories: Category[];
}

// --- UTILITIES ---
const formatCurrency = (value: number, lang: 'en' | 'id') => {
    const absValue = Math.abs(value);
    const formatted = new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(absValue);
    return value < 0 ? `- ${formatted}` : formatted;
};

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

const calculatePeriodStats = (transactions: Transaction[], categories: Category[]) => {
    const categoryMap = new Map(categories.map(c => [c.id, c]));
    const balances = new Map<string, number>();

    for (const t of transactions) {
        const process = (categoryId: string, amount: number) => {
            const category = categoryMap.get(categoryId);
            if (!category) return;

            const currentBalance = balances.get(categoryId) || 0;
            let change = 0;
            switch (category.type) {
                case AccountType.Expense: change = t.type === 'debit' ? amount : -amount; break;
                case AccountType.Revenue: change = t.type === 'credit' ? amount : -amount; break;
                default: break;
            }
            balances.set(categoryId, currentBalance + change);
        };
        if (t.splits && t.splits.length > 0) {
            t.splits.forEach(split => process(split.categoryId, split.amount));
        } else {
            process(t.categoryId, t.amount);
        }
    }

    let totalRevenue = 0, totalExpenses = 0;
    categories.forEach(cat => {
        const balance = balances.get(cat.id) || 0;
        if (cat.type === AccountType.Revenue) totalRevenue += balance;
        else if (cat.type === AccountType.Expense) totalExpenses += balance;
    });

    return { totalRevenue, totalExpenses, netIncome: totalRevenue - totalExpenses, categoryBalances: balances };
};

// --- MODAL FOR CUSTOMIZING METRICS ---
const CustomizeMetricsModal: React.FC<{
    isOpen: boolean; onClose: () => void; allMetrics: { id: string, name: string }[];
    selectedMetrics: string[]; onSave: (selected: string[]) => void;
}> = ({ isOpen, onClose, allMetrics, selectedMetrics, onSave }) => {
    const { t } = useLocalization();
    const modalRef = useFocusTrap(isOpen);
    const [localSelection, setLocalSelection] = useState(new Set(selectedMetrics));

    const handleToggle = (id: string) => {
        const newSelection = new Set(localSelection);
        if (newSelection.has(id)) newSelection.delete(id);
        else if (newSelection.size < 6) newSelection.add(id);
        else alert(t('comparative.customizeModal.limit'));
        setLocalSelection(newSelection);
    };
    
    const handleSave = () => { onSave(Array.from(localSelection)); onClose(); };
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-900 rounded-2xl shadow-xl w-full max-w-md">
                <div className="p-6 border-b dark:border-neutral-800"><h3 className="text-xl font-semibold">{t('comparative.customizeModal.title')}</h3></div>
                <div className="p-6 space-y-3 max-h-96 overflow-y-auto">
                    {allMetrics.map(metric => (
                        <div key={metric.id} className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
                             <label htmlFor={`metric-${metric.id}`} className="text-sm font-medium">{metric.name}</label>
                            <input id={`metric-${metric.id}`} type="checkbox" checked={localSelection.has(metric.id)} onChange={() => handleToggle(metric.id)} className="h-5 w-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
                        </div>
                    ))}
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex justify-end space-x-2">
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">{t('common.cancel')}</button>
                    <button onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">{t('common.save')}</button>
                </div>
            </div>
        </div>
    );
};

// --- MAIN COMPONENT ---
const ComparativeAnalysis: React.FC<ComparativeAnalysisProps> = ({ transactions, categories }) => {
    const { t, language } = useLocalization();
    const today = new Date();
    const [periodB, setPeriodB] = useState({ start: new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0], end: today.toISOString().split('T')[0] });
    const [periodA, setPeriodA] = useState({ start: new Date(today.getFullYear(), today.getMonth() - 1, 1).toISOString().split('T')[0], end: new Date(today.getFullYear(), today.getMonth(), 0).toISOString().split('T')[0] });
    const [comparePrevious, setComparePrevious] = useState(true);
    const [activeDateFilter, setActiveDateFilter] = useState('custom');
    
    const handlePeriodBChange = ({startDate, endDate, activeFilter}: {startDate: string, endDate: string, activeFilter: string}) => {
        setPeriodB({ start: startDate, end: endDate });
        setActiveDateFilter(activeFilter);
        if (comparePrevious) {
            const duration = (new Date(endDate).getTime() - new Date(startDate).getTime());
            const prevEnd = new Date(new Date(startDate).getTime() - (1000 * 3600 * 24));
            const prevStart = new Date(prevEnd.getTime() - duration);
            setPeriodA({ start: formatDateForInput(prevStart), end: formatDateForInput(prevEnd) });
        }
    };

    const allPossibleMetrics = useMemo(() => [
        { id: 'totalRevenue', name: t('reports.kpi.totalRevenue') }, 
        { id: 'totalExpenses', name: t('reports.kpi.totalExpenses') }, 
        { id: 'netIncome', name: t('reports.kpi.netIncome') },
        ...categories.filter(c => c.type === AccountType.Revenue || c.type === AccountType.Expense).map(c => ({ id: c.id, name: c.name }))
    ], [categories, t]);
    
    const [selectedMetricIds, setSelectedMetricIds] = useState(['totalRevenue', 'totalExpenses', 'netIncome']);
    const [isCustomizeModalOpen, setCustomizeModalOpen] = useState(false);

    const { statsA, statsB } = useMemo(() => {
        const transactionsA = transactions.filter(t => t.date >= periodA.start && t.date <= periodA.end);
        const transactionsB = transactions.filter(t => t.date >= periodB.start && t.date <= periodB.end);
        return { statsA: calculatePeriodStats(transactionsA, categories), statsB: calculatePeriodStats(transactionsB, categories) };
    }, [transactions, categories, periodA, periodB]);

    const getMetricValue = (stats: ReturnType<typeof calculatePeriodStats>, metricId: string) => {
        if (metricId === 'totalRevenue') return stats.totalRevenue;
        if (metricId === 'totalExpenses') return stats.totalExpenses;
        if (metricId === 'netIncome') return stats.netIncome;
        return stats.categoryBalances.get(metricId) || 0;
    };
    
    const chartData = [
        { name: t('reports.revenueHeader'), PeriodA: statsA.totalRevenue, PeriodB: statsB.totalRevenue }, 
        { name: t('reports.expensesHeader'), PeriodA: statsA.totalExpenses, PeriodB: statsB.totalExpenses }, 
        { name: t('reports.kpi.netIncome'), PeriodA: statsA.netIncome, PeriodB: statsB.netIncome }
    ];
    
    const StatCard: React.FC<{ title: string; valueA: number; valueB: number; positiveIsGood: boolean; }> = ({ title, valueA, valueB, positiveIsGood }) => {
        const difference = valueB - valueA;
        const percentageChange = valueA !== 0 ? (difference / Math.abs(valueA)) * 100 : (valueB !== 0 ? Infinity : 0);
        
        let colorClass = 'text-neutral-500 dark:text-neutral-400';
        let icon = null;

        if (percentageChange !== 0) {
            if ((difference > 0 && positiveIsGood) || (difference < 0 && !positiveIsGood)) {
                colorClass = 'text-green-600 dark:text-green-400';
                icon = <ArrowUpIcon className="h-4 w-4" />;
            } else {
                colorClass = 'text-red-600 dark:text-red-400';
                icon = <ArrowDownIcon className="h-4 w-4" />;
            }
        }

        return (
            <div className="bg-white dark:bg-neutral-900 p-5 rounded-xl shadow-sm border border-neutral-200 dark:border-neutral-800">
                <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400 truncate">{title}</p>
                <p className="text-3xl font-bold text-neutral-800 dark:text-neutral-100 mt-2">{formatCurrency(valueB, language)}</p>
                <div className={`flex items-center text-sm mt-2 ${colorClass}`}>
                    {icon}
                    {isFinite(percentageChange) && percentageChange !== 0 ? (
                        <span className="ml-1 font-semibold">{`${difference > 0 ? '+' : ''}${percentageChange.toFixed(1)}%`}</span>
                    ) : (
                        <span className="ml-1 font-semibold">-</span>
                    )}
                    <span className="ml-2 text-neutral-400 font-normal">{t('comparative.vs', formatCurrency(valueA, language))}</span>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-6">
             <CustomizeMetricsModal isOpen={isCustomizeModalOpen} onClose={() => setCustomizeModalOpen(false)} allMetrics={allPossibleMetrics} selectedMetrics={selectedMetricIds} onSave={setSelectedMetricIds} />
            <h1 className="text-3xl font-bold text-neutral-900 dark:text-neutral-50">{t('comparative.title')}</h1>
            
            <Card title={t('comparative.setupTitle')}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 items-end">
                    <div>
                        <label className="text-sm font-medium block mb-2">{t('comparative.analyzePeriod')}</label>
                        <DateFilter activeFilter={activeDateFilter} startDate={periodB.start} endDate={periodB.end} onFilterChange={handlePeriodBChange} />
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center">
                            <input id="compare-toggle" type="checkbox" checked={comparePrevious} onChange={e => setComparePrevious(e.target.checked)} className="h-4 w-4 rounded text-primary-600"/>
                            <label htmlFor="compare-toggle" className="ml-2 text-sm font-medium">{t('comparative.comparePrevious')}</label>
                        </div>
                        <div className="flex items-center gap-2">
                            <input type="date" value={periodA.start} onChange={e => setPeriodA(p => ({ ...p, start: e.target.value }))} disabled={comparePrevious} className="bg-neutral-100 dark:bg-neutral-800/50 p-2 rounded-lg border-neutral-300 dark:border-neutral-700 disabled:opacity-50 w-full text-sm"/>
                            <span className="text-neutral-400 text-sm">to</span>
                            <input type="date" value={periodA.end} onChange={e => setPeriodA(p => ({ ...p, end: e.target.value }))} disabled={comparePrevious} className="bg-neutral-100 dark:bg-neutral-800/50 p-2 rounded-lg border-neutral-300 dark:border-neutral-700 disabled:opacity-50 w-full text-sm"/>
                        </div>
                    </div>
                </div>
            </Card>

            <Card>
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-semibold text-lg">{t('comparative.keyMetricsTitle')}</h3>
                    <button onClick={() => setCustomizeModalOpen(true)} className="flex items-center text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700">
                        <AdjustmentsHorizontalIcon className="h-4 w-4 mr-1"/> {t('comparative.customizeBtn')}
                    </button>
                </div>
                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {selectedMetricIds.map(id => {
                        const metric = allPossibleMetrics.find(m => m.id === id);
                        if (!metric) return null;
                        
                        const category = categories.find(c => c.id === id);
                        const positiveIsGood = id === 'totalRevenue' || id === 'netIncome' || category?.type === AccountType.Revenue;

                        return <StatCard 
                            key={id} 
                            title={metric.name} 
                            valueA={getMetricValue(statsA, id)} 
                            valueB={getMetricValue(statsB, id)}
                            positiveIsGood={positiveIsGood}
                        />
                    })}
                 </div>
            </Card>

            <Card title={t('comparative.chartTitle')}>
                 <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.2)" />
                        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'currentColor', fontSize: 12 }} />
                        <YAxis tickLine={false} axisLine={false} tickFormatter={(val) => `${val/1000000} Jt`} tick={{ fill: 'currentColor', fontSize: 12 }} />
                        <Tooltip contentStyle={{ backgroundColor: 'rgba(30,30,30,0.8)', border: 'none', color: 'white', borderRadius: '8px' }} formatter={(value: number) => formatCurrency(value, language)} />
                        <Legend wrapperStyle={{ fontSize: '0.8rem' }} />
                        <Bar dataKey="PeriodA" name={`${t('comparative.period')} A`} fill="#a1a1aa" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="PeriodB" name={`${t('comparative.period')} B`} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </Card>
        </div>
    );
};

export default ComparativeAnalysis;
