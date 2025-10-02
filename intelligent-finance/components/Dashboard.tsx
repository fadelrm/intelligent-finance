import React, { useMemo, useState } from 'react';
import { Card } from './common/Card';
import { Transaction, Category, Account, AccountType, DashboardConfig } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { WalletIcon, ArrowUpIcon, ArrowDownIcon, AdjustmentsHorizontalIcon } from './common/icons';
import { DateFilter } from './common/DateFilter';
import { Skeleton, SkeletonCard, SkeletonChart } from './common/Skeleton';

const formatCurrency = (value: number) => {
    const absValue = Math.abs(value);
    const formatted = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(absValue);
    return value < 0 ? `- ${formatted}` : formatted;
};

const formatYAxis = (value: number): string => {
    const absValue = Math.abs(value);
    if (absValue >= 1_000_000_000) {
        return `${value / 1_000_000_000} B`; 
    }
    if (absValue >= 1_000_000) {
        return `${value / 1_000_000} M`;
    }
    if (absValue >= 1_000) {
        return `${value / 1_000} K`;
    }
    return `${value}`;
};


interface DashboardProps {
    transactions: Transaction[];
    categories: Category[];
    accounts: Account[];
    dashboardConfig: DashboardConfig;
    onUpdateDashboardConfig: (config: DashboardConfig) => void;
}

const HealthStatCard: React.FC<{ title: string; value: string; percentage: number; colorClass: string }> = ({ title, value, percentage, colorClass }) => {
    const data = [{ name: 'value', value: percentage }, { name: 'remaining', value: 100 - percentage }];
    
    return (
        <Card contentClassName="!p-5">
            <div className="flex justify-between items-start">
                <div>
                    <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{title}</p>
                    <p className="text-2xl font-bold text-neutral-800 dark:text-neutral-100 mt-2">{value}</p>
                </div>
                <div className="w-16 h-16">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={data} dataKey="value" innerRadius="70%" outerRadius="100%" startAngle={90} endAngle={450} cornerRadius={5} paddingAngle={2}>
                                <Cell key="value" fill="currentColor" className={colorClass} />
                                <Cell key="remaining" fill="currentColor" className="text-neutral-200 dark:text-neutral-700" />
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </Card>
    );
};

const SimpleStatCard: React.FC<{ title: string; value: string; icon: React.ReactNode; }> = ({ title, value, icon }) => (
    <Card contentClassName="!p-5">
        <div className="flex items-center">
            <div className="p-3 bg-neutral-100 dark:bg-neutral-800/50 rounded-lg mr-4">
                {icon}
            </div>
            <div>
                <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{title}</p>
                <p className="text-2xl font-bold text-neutral-800 dark:text-neutral-100">{value}</p>
            </div>
        </div>
    </Card>
);

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

const CustomizeDashboardModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    config: DashboardConfig;
    onSave: (newConfig: DashboardConfig) => void;
}> = ({ isOpen, onClose, config, onSave }) => {
    const [localConfig, setLocalConfig] = useState(config);
    
    const widgetLabels: { [key: string]: string } = {
        kpiHealth: 'Health Stats (Profit/Expense)',
        kpiCash: 'Cash & Revenue Stats',
        cashFlowChart: 'Cash Flow Chart (Period)',
        threeMonthChart: '3-Month Overview Chart',
        expenseBreakdown: 'Expense Breakdown Chart',
        incomeBreakdown: 'Income Breakdown Chart',
        accountBalances: 'Account Balances List',
    };

    const handleToggle = (widgetId: string) => {
        setLocalConfig(prev => ({
            ...prev,
            widgets: prev.widgets.map(w => w.id === widgetId ? { ...w, isVisible: !w.isVisible } : w)
        }));
    };
    
    const handleSave = () => {
        onSave(localConfig);
        onClose();
    };

    if(!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-xl w-full max-w-md">
                <div className="p-6 border-b dark:border-neutral-800">
                    <h3 className="text-xl font-semibold">Customize Dashboard</h3>
                </div>
                <div className="p-6 space-y-3">
                    {localConfig.widgets.map(widget => (
                        <div key={widget.id} className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
                           <label htmlFor={`widget-${widget.id}`} className="text-sm font-medium">{widgetLabels[widget.id] || widget.id}</label>
                           <input id={`widget-${widget.id}`} type="checkbox" checked={widget.isVisible} onChange={() => handleToggle(widget.id)} className="h-5 w-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"/>
                        </div>
                    ))}
                </div>
                 <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex justify-end space-x-2">
                    <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">Cancel</button>
                    <button onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">Save</button>
                </div>
            </div>
        </div>
    );
};


const Dashboard: React.FC<DashboardProps> = ({ transactions, categories, accounts, dashboardConfig, onUpdateDashboardConfig }) => {
    const [endDate, setEndDate] = useState(formatDateForInput(new Date()));
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 29); // Default to last 30 days
        return formatDateForInput(d);
    });
    const [activeFilter, setActiveFilter] = useState('30d');
    const [isCustomizeModalOpen, setCustomizeModalOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    
    const isWidgetVisible = (id: string) => dashboardConfig?.widgets.find(w => w.id === id)?.isVisible ?? true;
    
    const { 
        totalRevenue, 
        totalExpenses, 
        totalCashBalance, 
        profitMargin,
        expenseRatio,
        cashFlowChartData,
        expenseBreakdownData,
        incomeBreakdownData,
        accountBalancesList,
        threeMonthComparisonData
    } = useMemo(() => {
        const periodTransactions = transactions.filter(t => t.date >= startDate && t.date <= endDate);
        const cumulativeTransactions = transactions.filter(t => t.date <= endDate);
        
        const categoryMap = new Map<string, Category>(categories.map(c => [c.id, c]));
        const revenueCategoryIds = new Set(categories.filter(c => c.type === AccountType.Revenue).map(c => c.id));
        const expenseCategoryIds = new Set(categories.filter(c => c.type === AccountType.Expense).map(c => c.id));
        
        let totalRevenue = 0, totalExpenses = 0;
        const processTransaction = (t: Transaction) => {
            if (t.splits) {
                t.splits.forEach(split => {
                    const category = categoryMap.get(split.categoryId);
                    if (category?.type === AccountType.Revenue) totalRevenue += split.amount;
                    else if (category?.type === AccountType.Expense) totalExpenses += split.amount;
                });
            } else {
                if (revenueCategoryIds.has(t.categoryId)) totalRevenue += t.amount;
                else if (expenseCategoryIds.has(t.categoryId)) totalExpenses += t.amount;
            }
        };
        periodTransactions.forEach(processTransaction);

        const profitMargin = totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue) * 100 : 0;
        const expenseRatio = totalRevenue > 0 ? (totalExpenses / totalRevenue) * 100 : 0;

        const accountBalances = new Map<string, number>();
        cumulativeTransactions.forEach(t => {
            const currentBalance = accountBalances.get(t.accountId) || 0;
            const amountEffect = t.type === 'credit' ? t.amount : -t.amount;
            accountBalances.set(t.accountId, currentBalance + amountEffect);
        });

        const totalCashBalance = Array.from(accountBalances.values()).reduce((sum, bal) => sum + bal, 0);
        const accountBalancesList = accounts.map(acc => ({ name: acc.name, balance: accountBalances.get(acc.id) || 0 }));
        
        const dailyData = new Map<string, { income: number; expense: number }>();
        let currentDate = new Date(startDate);
        currentDate.setUTCHours(0,0,0,0);
        const utcEndDate = new Date(endDate);
        utcEndDate.setUTCHours(0,0,0,0);

        while (currentDate <= utcEndDate) {
            dailyData.set(currentDate.toISOString().split('T')[0], { income: 0, expense: 0 });
            currentDate.setDate(currentDate.getDate() + 1);
        }

        periodTransactions.forEach(t => {
            const dayData = dailyData.get(t.date);
            if (dayData) {
                if (t.splits) {
                    t.splits.forEach(split => {
                        const category = categoryMap.get(split.categoryId);
                        if (category?.type === AccountType.Revenue) dayData.income += split.amount;
                        else if (category?.type === AccountType.Expense) dayData.expense += split.amount;
                    });
                } else {
                    if (revenueCategoryIds.has(t.categoryId)) dayData.income += t.amount;
                    else if (expenseCategoryIds.has(t.categoryId)) dayData.expense += t.amount;
                }
            }
        });
        
        const cashFlowChartData = Array.from(dailyData.entries()).map(([date, data]) => ({
            name: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), ...data
        }));
        
        const expenseByCategory = new Map<string, number>(), incomeByCategory = new Map<string, number>();
        periodTransactions.forEach(t => {
            const process = (categoryId: string, amount: number) => {
                const category = categoryMap.get(categoryId);
                if (category?.type === AccountType.Expense) expenseByCategory.set(categoryId, (expenseByCategory.get(categoryId) || 0) + amount);
                else if (category?.type === AccountType.Revenue) incomeByCategory.set(categoryId, (incomeByCategory.get(categoryId) || 0) + amount);
            };
            if (t.splits) t.splits.forEach(s => process(s.categoryId, s.amount));
            else process(t.categoryId, t.amount);
        });
        
        const expenseBreakdownData = Array.from(expenseByCategory.entries()).map(([id, amount]) => ({ name: categoryMap.get(id)?.name || 'Unknown', value: amount })).sort((a, b) => b.value - a.value).slice(0, 6);
        const incomeBreakdownData = Array.from(incomeByCategory.entries()).map(([id, amount]) => ({ name: categoryMap.get(id)?.name || 'Unknown', value: amount })).sort((a, b) => b.value - a.value).slice(0, 6);
        
        const comparisonData = [];
        const today = new Date();
        for (let i = 2; i >= 0; i--) {
            const targetDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
            const firstDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1);
            const lastDay = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0);

            const monthTxs = transactions.filter(t => new Date(t.date) >= firstDay && new Date(t.date) <= lastDay);
            let revenue = 0, expenses = 0;
            monthTxs.forEach(t => {
                const process = (categoryId: string, amount: number) => {
                    const category = categoryMap.get(categoryId);
                    if (category?.type === AccountType.Revenue) revenue += amount;
                    else if (category?.type === AccountType.Expense) expenses += amount;
                };
                if (t.splits) t.splits.forEach(s => process(s.categoryId, s.amount));
                else process(t.categoryId, t.amount);
            });
            comparisonData.push({ name: targetDate.toLocaleString('default', { month: 'short' }), Revenue: revenue, Expenses: expenses, 'Net Income': revenue - expenses });
        }
        
        return { totalRevenue, totalExpenses, totalCashBalance, profitMargin, expenseRatio, cashFlowChartData, expenseBreakdownData, incomeBreakdownData, accountBalancesList, threeMonthComparisonData: comparisonData };
    }, [transactions, categories, accounts, startDate, endDate]);
    
    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="flex flex-wrap justify-between items-center gap-4">
                    <Skeleton height="2.5rem" width="12rem" />
                    <div className="flex items-center gap-2">
                        <Skeleton height="2.5rem" width="8rem" />
                        <Skeleton height="2.5rem" width="2.5rem" />
                    </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <SkeletonCard />
                    <SkeletonCard />
                    <SkeletonCard />
                    <SkeletonCard />
                </div>

                <SkeletonCard>
                    <SkeletonChart />
                </SkeletonCard>

                <SkeletonCard>
                    <SkeletonChart />
                </SkeletonCard>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    <SkeletonCard />
                    <SkeletonCard />
                    <SkeletonCard />
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <CustomizeDashboardModal isOpen={isCustomizeModalOpen} onClose={() => setCustomizeModalOpen(false)} config={dashboardConfig} onSave={onUpdateDashboardConfig} />

            <div className="flex flex-wrap justify-between items-center gap-4">
                <h1 className="text-3xl font-bold text-neutral-900 dark:text-neutral-50">Dashboard</h1>
                <div className="flex items-center gap-2">
                    <DateFilter activeFilter={activeFilter} startDate={startDate} endDate={endDate}
                        onFilterChange={({startDate, endDate, activeFilter}) => { setStartDate(startDate); setEndDate(endDate); setActiveFilter(activeFilter); }} />
                    <button onClick={() => setCustomizeModalOpen(true)} className="p-2 text-neutral-500 hover:text-primary-600 dark:hover:text-primary-400 rounded-md bg-neutral-100 dark:bg-neutral-800/50"><AdjustmentsHorizontalIcon className="h-5 w-5"/></button>
                </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {isWidgetVisible('kpiHealth') && <>
                    <HealthStatCard title="Profit Margin" value={`${profitMargin.toFixed(1)}%`} percentage={profitMargin} colorClass={profitMargin >= 0 ? "text-green-500" : "text-red-500"} />
                    <HealthStatCard title="Expense Ratio" value={`${expenseRatio.toFixed(1)}%`} colorClass={expenseRatio > 50 ? "text-red-500" : expenseRatio > 25 ? "text-yellow-500" : "text-green-500"} percentage={expenseRatio} />
                </>}
                {isWidgetVisible('kpiCash') && <>
                    <SimpleStatCard title="Total Cash Balance" value={formatCurrency(totalCashBalance)} icon={<WalletIcon className="h-6 w-6 text-primary-600 dark:text-primary-400" />} />
                    <SimpleStatCard title="Total Revenue" value={formatCurrency(totalRevenue)} icon={<ArrowUpIcon className="h-6 w-6 text-green-600 dark:text-green-400" />} />
                </>}
            </div>

            {isWidgetVisible('cashFlowChart') && <Card title="Cash Flow (Selected Period)">
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={cashFlowChartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.2)" />
                        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'currentColor' }} />
                        <YAxis tickLine={false} axisLine={false} tickFormatter={formatYAxis} tick={{ fill: 'currentColor' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'rgba(30,30,30,0.8)', border: 'none', color: 'white', borderRadius: '8px' }} formatter={(value: number) => formatCurrency(value)} />
                        <Legend wrapperStyle={{ fontSize: '0.8rem' }} />
                        <Bar dataKey="income" fill="#22c55e" name="Income" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="expense" fill="#ef4444" name="Expense" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </Card>}

            {isWidgetVisible('threeMonthChart') && <Card title="3-Month Financial Overview">
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={threeMonthComparisonData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.2)" />
                        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'currentColor' }} />
                        <YAxis tickLine={false} axisLine={false} tickFormatter={formatYAxis} tick={{ fill: 'currentColor' }} />
                        <Tooltip contentStyle={{ backgroundColor: 'rgba(30,30,30,0.8)', border: 'none', color: 'white', borderRadius: '8px' }} formatter={(value: number) => formatCurrency(value)} />
                        <Legend wrapperStyle={{ fontSize: '0.8rem' }} />
                        <Bar dataKey="Revenue" fill="#22c55e" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Net Income" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </Card>}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {isWidgetVisible('expenseBreakdown') && <Card title="Expense Breakdown">
                    <ResponsiveContainer width="100%" height={300}>
                         <BarChart data={expenseBreakdownData} layout="vertical" margin={{ top: 0, right: 30, left: 20, bottom: 0 }}>
                            <XAxis type="number" hide />
                            <YAxis type="category" dataKey="name" width={100} tickLine={false} axisLine={false} tick={{ fill: 'currentColor' }}/>
                            <Tooltip cursor={{ fill: 'rgba(128,128,128,0.1)' }} formatter={(value: number) => formatCurrency(value)} contentStyle={{ backgroundColor: 'rgba(30,30,30,0.8)', border: 'none', color: 'white', borderRadius: '8px' }}/>
                            <Bar dataKey="value" name="Amount" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={15}>
                                {expenseBreakdownData.map((entry, index) => <Cell key={`cell-${index}`} fillOpacity={1 - index * 0.1} />)}
                            </Bar>
                         </BarChart>
                    </ResponsiveContainer>
                </Card>}
                {isWidgetVisible('incomeBreakdown') && <Card title="Income Breakdown">
                    <ResponsiveContainer width="100%" height={300}>
                         <BarChart data={incomeBreakdownData} layout="vertical" margin={{ top: 0, right: 30, left: 20, bottom: 0 }}>
                            <XAxis type="number" hide />
                            <YAxis type="category" dataKey="name" width={100} tickLine={false} axisLine={false} tick={{ fill: 'currentColor' }}/>
                            <Tooltip cursor={{ fill: 'rgba(128,128,128,0.1)' }} formatter={(value: number) => formatCurrency(value)} contentStyle={{ backgroundColor: 'rgba(30,30,30,0.8)', border: 'none', color: 'white', borderRadius: '8px' }}/>
                            <Bar dataKey="value" name="Amount" fill="#22c55e" radius={[0, 4, 4, 0]} barSize={15}>
                                {incomeBreakdownData.map((entry, index) => <Cell key={`cell-${index}`} fillOpacity={1 - index * 0.1} />)}
                            </Bar>
                         </BarChart>
                    </ResponsiveContainer>
                </Card>}
                 {isWidgetVisible('accountBalances') && <Card title="Account Balances (as of End Date)">
                    <ul className="space-y-3">
                        {accountBalancesList.map(acc => (
                            <li key={acc.name} className="flex justify-between items-center text-sm">
                                <span className="text-neutral-600 dark:text-neutral-300">{acc.name}</span>
                                <span className="font-mono font-medium text-neutral-800 dark:text-neutral-100">{formatCurrency(acc.balance)}</span>
                            </li>
                        ))}
                    </ul>
                 </Card>}
            </div>
        </div>
    );
};

export default Dashboard;