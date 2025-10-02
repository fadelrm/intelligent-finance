import React, { useState, useMemo, useEffect } from 'react';
import { Card } from './common/Card';
import { DateFilter } from './common/DateFilter';
import { Transaction, Category, Account, AccountType, FinancialNote, TaxConfig, Business, PdfSettings, FixedAsset, PdfExportOptions, JournalEntry, ReportsConfig } from '../types';
import { PlusCircleIcon, PencilIcon, TrashIcon, ExportIcon, ArrowUpIcon, ArrowDownIcon, AdjustmentsHorizontalIcon } from './common/icons';
import { PdfExportModal } from './common/PdfExportModal';
import { pdfService } from '../services/pdfService';
import { InfoTooltip } from './common/InfoTooltip';
import { useLocalization } from '../App';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Skeleton, SkeletonCard, SkeletonChart } from './common/Skeleton';

// --- UTILITIES ---

const formatCurrency = (value: number, lang: 'en' | 'id') => {
    const absValue = Math.abs(value);
    const formatted = new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(absValue);
    return value < 0 ? `(${formatted.replace('Rp', '').trim()})` : formatted;
};

const formatCurrencyForCard = (value: number, lang: 'en' | 'id') => {
    const isNegative = value < 0;
    const absValue = Math.abs(value);
    
    if (absValue >= 1_000_000_000_000) return `${isNegative ? '-' : ''}Rp${(absValue / 1_000_000_000_000).toFixed(1)} T`;
    if (absValue >= 1_000_000_000) return `${isNegative ? '-' : ''}Rp${(absValue / 1_000_000_000).toFixed(1)} M`;
    if (absValue >= 1_000_000) return `${isNegative ? '-' : ''}Rp${(absValue / 1_000_000).toFixed(1)} Jt`;
    
    return new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);
};


// --- CORE ACCOUNTING ENGINE ---

const calculateCategoryBalances = (journalEntries: JournalEntry[], categories: Category[], accounts: Account[]): Map<string, number> => {
    const balances = new Map<string, number>();
    const allCategories = [...categories, ...accounts.map(a => ({ id: a.id, name: a.name, type: AccountType.Asset, isContraAsset: false }))];
    const categoryMap = new Map(allCategories.map(c => [c.id, c]));

    for (const entry of journalEntries) {
        if (entry.isReversal) continue;
        const reversedEntry = entry.reversesJournalEntryId ? journalEntries.find(je => je.id === entry.reversesJournalEntryId) : null;
        if (reversedEntry) continue;
        
        for (const leg of entry.legs) {
            const category = categoryMap.get(leg.categoryId);
            if (!category) continue;

            const currentBalance = balances.get(leg.categoryId) || 0;
            let change = 0;

            switch (category.type) {
                case AccountType.Asset:
                case AccountType.Expense:
                    change = leg.type === 'debit' ? leg.amount : -leg.amount;
                    break;
                case AccountType.Liability:
                case AccountType.Revenue:
                case AccountType.Equity:
                    change = leg.type === 'credit' ? leg.amount : -leg.amount;
                    break;
            }
             balances.set(leg.categoryId, currentBalance + change);
        }
    }
    return balances;
};

// --- REPORTING COMPONENTS ---

const ReportRow: React.FC<{ label?: string; labelKey?: string; value: number | string; isTotal?: boolean; isHeader?: boolean; isGrandTotal?: boolean; indent?: number; tooltipKey?: string; }> = 
({ label, labelKey, value, isTotal, isHeader, isGrandTotal, indent = 0, tooltipKey }) => {
    const { t, language } = useLocalization();
    const fontWeight = isTotal || isHeader || isGrandTotal ? 'font-semibold' : 'font-normal';
    const textSize = isGrandTotal ? 'text-base' : isHeader ? 'text-base' : 'text-sm';
    const bgColor = isGrandTotal ? 'bg-primary-50 dark:bg-primary-900/50' : isTotal ? 'bg-neutral-50 dark:bg-neutral-800/50' : 'bg-transparent';
    const textColor = isGrandTotal ? 'text-primary-800 dark:text-primary-200' : isHeader ? 'text-neutral-800 dark:text-neutral-100' : 'text-neutral-700 dark:text-neutral-300';
    
    const displayValue = typeof value === 'number' ? formatCurrency(value, language) : value;
    const displayText = labelKey ? t(labelKey) : label;
    const tooltipText = tooltipKey ? t(`tooltips.${tooltipKey}`) : undefined;

    return (
        <tr className={`${bgColor}`} data-header={isHeader} data-total={isTotal} data-grand-total={isGrandTotal}>
            <td className={`py-2.5 px-4 ${textSize} ${fontWeight} ${textColor}`} style={{ paddingLeft: `${1 + indent * 1.5}rem` }}>
                <div className="flex items-center gap-1.5">
                    <span>{displayText}</span>
                    {tooltipText && <InfoTooltip text={tooltipText} />}
                </div>
            </td>
            <td className={`py-2.5 px-4 text-right font-mono ${textSize} ${fontWeight} ${textColor}`}>{displayValue}</td>
        </tr>
    );
};

export const IncomeStatement: React.FC<{ periodBalances: Map<string, number>, categories: Category[], taxConfig: TaxConfig }> = ({ periodBalances, categories, taxConfig }) => {
    const { t } = useLocalization();
    const revenueCategories = categories.filter(c => c.type === AccountType.Revenue);
    const expenseCategories = categories.filter(c => c.type === AccountType.Expense);

    const totalRevenue = revenueCategories.reduce((sum, cat) => sum + (periodBalances.get(cat.id) || 0), 0);
    const totalExpenses = expenseCategories.reduce((sum, cat) => sum + (periodBalances.get(cat.id) || 0), 0);
    const netIncomeBeforeTax = totalRevenue - totalExpenses;

    const taxAmount = taxConfig.isEnabled && netIncomeBeforeTax > 0 ? netIncomeBeforeTax * (taxConfig.rate / 100) : 0;
    const netIncomeAfterTax = netIncomeBeforeTax - taxAmount;

    return (
        <table className="w-full">
            <tbody>
                <ReportRow labelKey="reports.revenueHeader" value="" isHeader tooltipKey="revenue" />
                {revenueCategories.map(cat => ( <ReportRow key={cat.id} label={cat.name} value={periodBalances.get(cat.id) || 0} indent={1} tooltipKey={cat.name.replace(/\s+/g, '')} /> ))}
                <ReportRow labelKey="reports.totalRevenue" value={totalRevenue} isTotal tooltipKey="totalRevenue" />
                
                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow labelKey="reports.expensesHeader" value="" isHeader tooltipKey="expenses" />
                {expenseCategories.map(cat => ( <ReportRow key={cat.id} label={cat.name} value={periodBalances.get(cat.id) || 0} indent={1} tooltipKey={cat.name.replace(/\s+/g, '')} /> ))}
                <ReportRow labelKey="reports.totalExpenses" value={totalExpenses} isTotal tooltipKey="totalExpenses" />

                <tr className="h-4"><td colSpan={2}></td></tr>
                
                <ReportRow labelKey="reports.netIncomeBeforeTax" value={netIncomeBeforeTax} isTotal tooltipKey="netIncomeBeforeTax" />

                {taxConfig.isEnabled && (
                    <>
                        <ReportRow label={`${taxConfig.name} (${taxConfig.rate}%)`} value={-taxAmount} />
                        <ReportRow labelKey="reports.netIncomeAfterTax" value={netIncomeAfterTax} isGrandTotal tooltipKey="netIncomeAfterTax" />
                    </>
                )}
                {!taxConfig.isEnabled && <ReportRow labelKey="reports.netIncome" value={netIncomeBeforeTax} isGrandTotal tooltipKey="netIncome" />}

            </tbody>
        </table>
    );
};

export const BalanceSheet: React.FC<{ 
    cumulativeBalances: Map<string, number>, 
    categories: Category[], 
    accounts: Account[], 
    taxConfig: TaxConfig
}> = ({ cumulativeBalances, categories, accounts, taxConfig }) => {
    
    // --- ASSETS ---
    const cashAndBankAccounts = accounts.map(acc => ({ name: acc.name, value: cumulativeBalances.get(acc.id) || 0, tooltipKey: acc.name.replace(/\s+/g, '') }));
    const totalCashAndBank = cashAndBankAccounts.reduce((sum, acc) => sum + acc.value, 0);

    const assetCategories = categories.filter(c => c.type === AccountType.Asset);
    const currentAssetsCat = assetCategories.filter(c => c.classification === 'current');
    const nonCurrentAssetsCat = assetCategories.filter(c => c.classification === 'non-current');
    
    const totalOtherCurrentAssets = currentAssetsCat.reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const totalCurrentAssets = totalCashAndBank + totalOtherCurrentAssets;

    const totalNonCurrentAssets = nonCurrentAssetsCat.reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const totalAssets = totalCurrentAssets + totalNonCurrentAssets;

    // --- LIABILITIES ---
    const liabilityCategories = categories.filter(c => c.type === AccountType.Liability);
    const currentLiabilitiesCat = liabilityCategories.filter(c => c.classification === 'current');
    const nonCurrentLiabilitiesCat = liabilityCategories.filter(c => c.classification === 'non-current' || !c.classification);
    
    const totalCurrentLiabilities = currentLiabilitiesCat.reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const totalNonCurrentLiabilities = nonCurrentLiabilitiesCat.reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const totalLiabilities = totalCurrentLiabilities + totalNonCurrentLiabilities;
    
    // --- EQUITY ---
    const cumulativeRevenue = categories.filter(c => c.type === AccountType.Revenue).reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const cumulativeExpenses = categories.filter(c => c.type === AccountType.Expense).reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const netIncomeBeforeTax = cumulativeRevenue - cumulativeExpenses;
    const cumulativeTax = taxConfig.isEnabled && netIncomeBeforeTax > 0 ? netIncomeBeforeTax * (taxConfig.rate / 100) : 0;
    const retainedEarnings = netIncomeBeforeTax - cumulativeTax;

    const equityCategories = categories.filter(c => c.type === AccountType.Equity);
    const totalEquityFromCategories = equityCategories.reduce((sum, cat) => sum + (cumulativeBalances.get(cat.id) || 0), 0);
    const totalEquity = totalEquityFromCategories + retainedEarnings;
    
    const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

    return (
        <table className="w-full">
             <tbody>
                <ReportRow labelKey="reports.assets" value="" isHeader tooltipKey="assets" />
                <ReportRow labelKey="reports.currentAssets" value="" indent={1} isHeader tooltipKey="currentAssets"/>
                {cashAndBankAccounts.map(a => <ReportRow key={a.name} label={a.name} value={a.value} indent={2} tooltipKey={a.tooltipKey} />)}
                {currentAssetsCat.map(cat => <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={2} tooltipKey={cat.name.replace(/\s+/g, '')} />)}
                <ReportRow labelKey="reports.totalCurrentAssets" value={totalCurrentAssets} isTotal tooltipKey="totalCurrentAssets" />

                <tr className="h-4"><td colSpan={2}></td></tr>
                
                <ReportRow labelKey="reports.nonCurrentAssets" value="" indent={1} isHeader tooltipKey="nonCurrentAssets"/>
                {nonCurrentAssetsCat.map(cat => <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={2} tooltipKey={cat.name.replace(/\s+/g, '')} />)}
                <ReportRow labelKey="reports.totalNonCurrentAssets" value={totalNonCurrentAssets} isTotal indent={1} tooltipKey="totalNonCurrentAssets" />
                
                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow labelKey="reports.totalAssets" value={totalAssets} isGrandTotal tooltipKey="totalAssets" />

                <tr className="h-8"><td colSpan={2}></td></tr>

                <ReportRow labelKey="reports.liabilitiesAndEquity" value="" isHeader tooltipKey="liabilitiesAndEquity" />
                <ReportRow labelKey="reports.liabilities" value="" isHeader indent={1} tooltipKey="liabilities"/>
                <ReportRow labelKey="reports.currentLiabilities" value="" indent={2} isHeader tooltipKey="currentLiabilities"/>
                {currentLiabilitiesCat.map(cat => ( <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={3} tooltipKey={cat.name.replace(/\s+/g, '')} /> ))}
                {taxConfig.isEnabled && <ReportRow labelKey="reports.taxesPayable" value={cumulativeTax} indent={3} tooltipKey="taxesPayable" />}
                <ReportRow labelKey="reports.totalCurrentLiabilities" value={totalCurrentLiabilities + cumulativeTax} isTotal tooltipKey="totalCurrentLiabilities" />

                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow labelKey="reports.nonCurrentLiabilities" value="" indent={2} isHeader tooltipKey="nonCurrentLiabilities"/>
                {nonCurrentLiabilitiesCat.map(cat => ( <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={3} tooltipKey={cat.name.replace(/\s+/g, '')} /> ))}
                <ReportRow labelKey="reports.totalNonCurrentLiabilities" value={totalNonCurrentLiabilities} isTotal tooltipKey="totalNonCurrentLiabilities" />

                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow labelKey="reports.totalLiabilities" value={totalLiabilities + cumulativeTax} isGrandTotal tooltipKey="totalLiabilities" />

                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow labelKey="reports.equity" value="" isHeader indent={1} tooltipKey="equity"/>
                {equityCategories.map(cat => ( <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={2} tooltipKey={cat.name.replace(/\s+/g, '')} /> ))}
                <ReportRow labelKey="reports.retainedEarnings" value={retainedEarnings} indent={2} tooltipKey="retainedEarnings" />
                <ReportRow labelKey="reports.totalEquity" value={totalEquity} isTotal tooltipKey="totalEquity" />

                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow labelKey="reports.totalLiabilitiesAndEquity" value={totalLiabilitiesAndEquity + cumulativeTax} isGrandTotal tooltipKey="totalLiabilitiesAndEquity" />
            </tbody>
        </table>
    );
}

export const EquityStatement: React.FC<{
    beforePeriodBalances: Map<string, number>;
    periodBalances: Map<string, number>;
    categories: Category[];
    taxConfig: TaxConfig;
}> = ({ beforePeriodBalances, periodBalances, categories, taxConfig }) => {
    
    const { beginningEquity, investmentThisPeriod, drawingsThisPeriod, netIncomeThisPeriod, endingEquity } = useMemo(() => {
        const equityCategories = categories.filter(c => c.type === AccountType.Equity);
        
        // Calculate beginning retained earnings
        const beginningRevenue = categories.filter(c => c.type === AccountType.Revenue).reduce((sum, cat) => sum + (beforePeriodBalances.get(cat.id) || 0), 0);
        const beginningExpenses = categories.filter(c => c.type === AccountType.Expense).reduce((sum, cat) => sum + (beforePeriodBalances.get(cat.id) || 0), 0);
        const beginningNetIncomeBeforeTax = beginningRevenue - beginningExpenses;
        const beginningTax = taxConfig.isEnabled && beginningNetIncomeBeforeTax > 0 ? beginningNetIncomeBeforeTax * (taxConfig.rate / 100) : 0;
        const beginningRetainedEarnings = beginningNetIncomeBeforeTax - beginningTax;

        const beginningEquityFromCats = equityCategories.reduce((sum, cat) => sum + (beforePeriodBalances.get(cat.id) || 0), 0);
        const beginningEquity = beginningEquityFromCats + beginningRetainedEarnings;

        // Calculate changes this period
        const investmentThisPeriod = equityCategories.reduce((sum, cat) => {
            if (cat.name.toLowerCase().includes('investment')) return sum + (periodBalances.get(cat.id) || 0);
            return sum;
        }, 0);
        const drawingsThisPeriod = equityCategories.reduce((sum, cat) => {
            if (cat.name.toLowerCase().includes('drawing')) return sum + (periodBalances.get(cat.id) || 0);
            return sum;
        }, 0);

        const revenueThisPeriod = categories.filter(c => c.type === AccountType.Revenue).reduce((sum, cat) => sum + (periodBalances.get(cat.id) || 0), 0);
        const expensesThisPeriod = categories.filter(c => c.type === AccountType.Expense).reduce((sum, cat) => sum + (periodBalances.get(cat.id) || 0), 0);
        const netIncomeBeforeTaxThisPeriod = revenueThisPeriod - expensesThisPeriod;
        
        const taxThisPeriod = taxConfig.isEnabled && netIncomeBeforeTaxThisPeriod > 0 ? netIncomeBeforeTaxThisPeriod * (taxConfig.rate / 100) : 0;
        const netIncomeThisPeriod = netIncomeBeforeTaxThisPeriod - taxThisPeriod;

        const endingEquity = beginningEquity + netIncomeThisPeriod + investmentThisPeriod + drawingsThisPeriod; // Drawings are negative

        return { beginningEquity, investmentThisPeriod, drawingsThisPeriod, netIncomeThisPeriod, endingEquity };
    }, [beforePeriodBalances, periodBalances, categories, taxConfig]);

    return (
        <table className="w-full">
            <tbody>
                <ReportRow labelKey="reports.beginningEquity" value={beginningEquity} tooltipKey="beginningEquity" />
                <ReportRow labelKey="reports.netIncomeAfterTax" value={netIncomeThisPeriod} tooltipKey="netIncomeAfterTax" />
                <ReportRow labelKey="reports.ownerInvestment" value={investmentThisPeriod} tooltipKey="ownerInvestment" />
                <ReportRow labelKey="reports.ownerDrawings" value={drawingsThisPeriod} tooltipKey="ownerDrawings" />
                <ReportRow labelKey="reports.endingEquity" value={endingEquity} isGrandTotal isTotal tooltipKey="endingEquity" />
            </tbody>
        </table>
    );
};

export const CashFlowStatement: React.FC<{ 
    periodJournalEntries: JournalEntry[],
    categories: Category[],
    accounts: Account[],
}> = ({ periodJournalEntries, categories, accounts }) => {
    const { cfo, cfi, cff, netCashFlow } = useMemo(() => {
        const categoryMap = new Map<string, Category>(categories.map(c => [c.id, c]));
        const accountIds = new Set(accounts.map(a => a.id));
        
        let cfo = 0, cfi = 0, cff = 0;

        periodJournalEntries.forEach(entry => {
            const cashLeg = entry.legs.find(leg => accountIds.has(leg.categoryId));
            if (!cashLeg) return; 

            const cashAmount = cashLeg.type === 'debit' ? cashLeg.amount : -cashLeg.amount;
            
            const nonCashLeg = entry.legs.find(leg => !accountIds.has(leg.categoryId));
            if (!nonCashLeg) return;

            const category = categoryMap.get(nonCashLeg.categoryId);
            if (!category) return;

            const activity = category.cashFlowActivity || 'operating';

            switch (activity) {
                case 'operating': cfo += cashAmount; break;
                case 'investing': cfi += cashAmount; break;
                case 'financing': cff += cashAmount; break;
                default: break;
            }
        });
        
        const netCashFlow = cfo + cfi + cff;
        return { cfo, cfi, cff, netCashFlow };
    }, [periodJournalEntries, categories, accounts]);
    
     return (
        <table className="w-full">
            <tbody>
                <ReportRow labelKey="reports.cfo" value="" isHeader tooltipKey="cfo" />
                <ReportRow labelKey="reports.totalCfo" value={cfo} isTotal />
                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow labelKey="reports.cfi" value="" isHeader tooltipKey="cfi" />
                <ReportRow labelKey="reports.totalCfi" value={cfi} isTotal />
                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow labelKey="reports.cff" value="" isHeader tooltipKey="cff" />
                <ReportRow labelKey="reports.totalCff" value={cff} isTotal />
                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow labelKey="reports.netCashFlow" value={netCashFlow} isGrandTotal tooltipKey="netCashFlow" />
            </tbody>
        </table>
    );
};

const GeneralLedger: React.FC<{
    journalEntries: JournalEntry[],
    accounts: Account[],
    categories: Category[]
}> = ({ journalEntries, accounts, categories }) => {
    const { t, language } = useLocalization();
    const [selectedAccountId, setSelectedAccountId] = useState<string>('');
    
    const accountOptions: Array<{value: string; label: string; type: string | AccountType}> = useMemo(() => {
        const cashAndBank = accounts.map(a => ({ value: a.id, label: a.name, type: 'Cash/Bank'}));
        const nominal = (categories as Category[]).map(c => ({ value: c.id, label: c.name, type: c.type}));
        return [...cashAndBank, ...nominal].sort((a,b) => a.label.localeCompare(b.label));
    }, [accounts, categories]);

    const { ledgerEntries, beginningBalance, endBalance } = useMemo(() => {
        if (!selectedAccountId) return { ledgerEntries: [], beginningBalance: 0, endBalance: 0 };

        const relevantEntries = journalEntries
            .filter(entry => entry.legs.some(leg => leg.categoryId === selectedAccountId))
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        let runningBalance = 0; 
        
        const ledgerEntries = relevantEntries.map(entry => {
            const leg = entry.legs.find(l => l.categoryId === selectedAccountId)!;
            const change = leg.type === 'debit' ? leg.amount : -leg.amount;
            runningBalance += change;
            return { 
                date: entry.date,
                description: entry.description,
                debit: leg.type === 'debit' ? leg.amount : 0,
                credit: leg.type === 'credit' ? leg.amount : 0,
                balance: runningBalance
            };
        });

        return { ledgerEntries, beginningBalance: 0, endBalance: runningBalance };
    }, [selectedAccountId, journalEntries]);

    return (
        <div className="space-y-4">
            <div>
                <label htmlFor="ledgerAccount" className="text-sm font-medium">{t('reports.ledger.selectAccount')}</label>
                <select 
                    id="ledgerAccount"
                    value={selectedAccountId}
                    onChange={e => setSelectedAccountId(e.target.value)}
                    className="mt-1 block w-full max-w-sm bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3"
                >
                    <option value="">-- {t('reports.ledger.chooseAccount')} --</option>
                    {accountOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label} ({t(`accountType.${opt.type}`)})</option>)}
                </select>
            </div>
            {selectedAccountId && (
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-neutral-200 dark:divide-neutral-700 text-sm">
                        <thead className="bg-neutral-50 dark:bg-neutral-800/50">
                            <tr>
                                <th className="px-4 py-2 text-left font-medium">{t('reports.ledger.date')}</th>
                                <th className="px-4 py-2 text-left font-medium">{t('reports.ledger.description')}</th>
                                <th className="px-4 py-2 text-right font-medium">{t('reports.ledger.debit')}</th>
                                <th className="px-4 py-2 text-right font-medium">{t('reports.ledger.credit')}</th>
                                <th className="px-4 py-2 text-right font-medium">{t('reports.ledger.balance')}</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-neutral-900 divide-y divide-neutral-200 dark:divide-neutral-700">
                            <tr>
                                <td colSpan={4} className="px-4 py-2 font-semibold">{t('reports.ledger.beginningBalance')}</td>
                                <td className="px-4 py-2 text-right font-semibold font-mono">{formatCurrency(beginningBalance, language)}</td>
                            </tr>
                            {ledgerEntries.map((entry, index) => (
                                <tr key={index}>
                                    <td className="px-4 py-2 whitespace-nowrap">{entry.date}</td>
                                    <td className="px-4 py-2">{entry.description}</td>
                                    <td className="px-4 py-2 text-right font-mono">{entry.debit > 0 ? formatCurrency(entry.debit, language) : '-'}</td>
                                    <td className="px-4 py-2 text-right font-mono">{entry.credit > 0 ? formatCurrency(entry.credit, language) : '-'}</td>
                                    <td className="px-4 py-2 text-right font-mono">{formatCurrency(entry.balance, language)}</td>
                                </tr>
                            ))}
                             <tr>
                                <td colSpan={4} className="px-4 py-2 font-semibold border-t-2">{t('reports.ledger.endingBalance')}</td>
                                <td className="px-4 py-2 text-right font-semibold font-mono border-t-2">{formatCurrency(endBalance, language)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};


const NoteModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (content: string) => void;
    noteToEdit: FinancialNote | null;
}> = ({ isOpen, onClose, onSave, noteToEdit }) => {
    const { t } = useLocalization();
    const [content, setContent] = useState('');

    useEffect(() => {
        if (isOpen) {
            setContent(noteToEdit?.content || '');
        }
    }, [isOpen, noteToEdit]);

    const handleSave = () => {
        if (content.trim()) {
            onSave(content.trim());
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-lg">
                <div className="p-6 border-b dark:border-neutral-700">
                    <h3 className="text-xl font-semibold">{noteToEdit ? t('reports.notes.editTitle') : t('reports.notes.addTitle')}</h3>
                </div>
                <div className="p-6">
                    <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        rows={5}
                        className="w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3"
                        placeholder={t('reports.notes.placeholder')}
                    />
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end space-x-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-600">{t('common.cancel')}</button>
                    <button type="button" onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">{t('common.save')}</button>
                </div>
            </div>
        </div>
    );
};

const FinancialNotesSection: React.FC<Pick<ReportsProps, 'financialNotes' | 'onAddNote' | 'onUpdateNote' | 'onRemoveNote'>> = 
({ financialNotes, onAddNote, onUpdateNote, onRemoveNote }) => {
    const { t } = useLocalization();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [noteToEdit, setNoteToEdit] = useState<FinancialNote | null>(null);

    const handleOpenModal = (note: FinancialNote | null = null) => {
        setNoteToEdit(note);
        setIsModalOpen(true);
    };

    const handleSaveNote = (content: string) => {
        if (noteToEdit) {
            onUpdateNote(noteToEdit.id, content);
        } else {
            onAddNote(content);
        }
        setIsModalOpen(false);
        setNoteToEdit(null);
    };
    
    const handleRemoveNote = (id: string) => {
        if (window.confirm(t('reports.notes.confirmDelete'))) {
            onRemoveNote(id);
        }
    };

    return (
        <>
            <NoteModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSaveNote}
                noteToEdit={noteToEdit}
            />
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-semibold text-lg text-neutral-800 dark:text-neutral-100">{t('reports.notes.title')}</h3>
                    <button onClick={() => handleOpenModal()} className="flex items-center px-3 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
                    <PlusCircleIcon className="h-5 w-5 mr-2" />
                    {t('reports.notes.addBtn')}
                </button>
            </div>
            <div className="space-y-3">
                {financialNotes.length > 0 ? (
                    financialNotes.map((note, index) => (
                        <div key={note.id} className="group flex justify-between items-start p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-md">
                            <p className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap"><span className="font-semibold">{index + 1}.</span> {note.content}</p>
                            <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button onClick={() => handleOpenModal(note)} className="p-1 text-neutral-500 hover:text-blue-500 rounded-full"><PencilIcon className="h-4 w-4" /></button>
                                <button onClick={() => handleRemoveNote(note.id)} className="p-1 text-neutral-500 hover:text-red-500 rounded-full"><TrashIcon className="h-4 w-4" /></button>
                            </div>
                        </div>
                    ))
                ) : (
                    <p className="text-sm text-center text-neutral-500 py-4">{t('reports.notes.noNotes')}</p>
                )}
            </div>
        </>
    );
};

// --- MAIN COMPONENT ---

export interface ReportData {
    id: string;
    title: string;
    component: React.ReactNode;
}

interface ReportsProps {
    transactions: Transaction[];
    journalEntries: JournalEntry[];
    categories: Category[];
    accounts: Account[];
    financialNotes: FinancialNote[];
    onAddNote: (content: string) => void;
    onUpdateNote: (id: string, content: string) => void;
    onRemoveNote: (id: string) => void;
    taxConfig: TaxConfig;
    selectedBusiness: Business | null;
    pdfSettings: PdfSettings;
    fixedAssets: FixedAsset[];
    reportsConfig: ReportsConfig;
    onUpdateReportsConfig: (config: ReportsConfig) => void;
}

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

const StatCard: React.FC<{ title: string; value: string; change: number | null; positiveIsGood: boolean; isPercentagePoint?: boolean }> = ({ title, value, change, isPercentagePoint = false, positiveIsGood }) => {
    const { t } = useLocalization();
    const isIncrease = change !== null && change >= 0;
    const isDecrease = change !== null && change < 0;
    let colorClass = 'text-neutral-500 dark:text-neutral-400';
    let icon = null;

    if (change !== null && isFinite(change)) {
        if ((isIncrease && positiveIsGood) || (isDecrease && !positiveIsGood)) {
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
            <p className="text-3xl font-bold text-neutral-800 dark:text-neutral-100 mt-2">{value}</p>
            <div className={`flex items-center text-sm mt-2 ${colorClass}`}>
                {icon}
                {change !== null && isFinite(change) ? (
                    <span className="ml-1 font-semibold">{`${isIncrease ? '+' : ''}${Math.abs(change).toFixed(1)}${isPercentagePoint ? 'pp' : '%'}`}</span>
                ) : (
                    <span className="ml-1 font-semibold">-</span>
                )}
                <span className="ml-2 text-neutral-400 font-normal">{t('reports.kpi.vsPreviousPeriod')}</span>
            </div>
        </div>
    );
};

const CustomizeMetricsModal: React.FC<{
    isOpen: boolean; onClose: () => void; allMetrics: { id: string, name: string }[];
    selectedMetrics: string[]; onSave: (selected: string[]) => void;
}> = ({ isOpen, onClose, allMetrics, selectedMetrics, onSave }) => {
    const { t } = useLocalization();
    const modalRef = useFocusTrap(isOpen);
    const [localSelection, setLocalSelection] = useState(new Set(selectedMetrics));

    const handleToggle = (id: string) => {
        const newSelection = new Set(localSelection);
        if (newSelection.has(id)) {
            newSelection.delete(id);
        } else if (newSelection.size < 4) {
            newSelection.add(id);
        } else {
            alert(t('reports.customize.limit'));
        }
        setLocalSelection(newSelection);
    };
    
    const handleSave = () => { onSave(Array.from(localSelection)); onClose(); };
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-900 rounded-2xl shadow-xl w-full max-w-md">
                <div className="p-6 border-b dark:border-neutral-800"><h3 className="text-xl font-semibold">{t('reports.customize.title')}</h3></div>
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

const Reports: React.FC<ReportsProps> = (props) => {
    const { t, language } = useLocalization();
    const [activeTab, setActiveTab] = useState('incomeStatement');
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isCustomizeModalOpen, setIsCustomizeModalOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const [endDate, setEndDate] = useState<string>(formatDateForInput(new Date()));
    const [startDate, setStartDate] = useState<string>(() => {
        const d = new Date();
        d.setDate(d.getDate() - 29); // Default to last 30 days
        return formatDateForInput(d);
    });
    const [activeDateFilter, setActiveDateFilter] = useState('30d');
    
    const { periodJournalEntries, cumulativeBalances, periodBalances, beforePeriodBalances, fullKpiData, allPossibleMetrics } = useMemo(() => {
        const currentPeriodStartDt = new Date(startDate);
        const currentPeriodEndDt = new Date(endDate);
        const periodLength = Math.round((currentPeriodEndDt.getTime() - currentPeriodStartDt.getTime()) / (1000 * 60 * 60 * 24)) + 1;

        const previousPeriodEndDt = new Date(currentPeriodStartDt);
        previousPeriodEndDt.setUTCDate(previousPeriodEndDt.getUTCDate() - 1);
        const previousPeriodStartDt = new Date(previousPeriodEndDt);
        previousPeriodStartDt.setUTCDate(previousPeriodStartDt.getUTCDate() - (periodLength - 1));

        const period = props.journalEntries.filter(t => t.date >= startDate && t.date <= endDate);
        const cumulative = props.journalEntries.filter(t => t.date <= endDate);
        const before = props.journalEntries.filter(t => t.date < startDate);
        const previousPeriodJournalEntries = props.journalEntries.filter(j => new Date(j.date) >= previousPeriodStartDt && new Date(j.date) <= previousPeriodEndDt);
        
        const allAccountAndCategoryDefs = [...props.categories, ...props.accounts.map(a => ({ id: a.id, name: a.name, type: AccountType.Asset, isContraAsset: false }))];

        const periodBalances = calculateCategoryBalances(period, props.categories, props.accounts);
        const cumulativeBalances = calculateCategoryBalances(cumulative, props.categories, props.accounts);
        const beforePeriodBalances = calculateCategoryBalances(before, props.categories, props.accounts);
        const previousPeriodBalances = calculateCategoryBalances(previousPeriodJournalEntries, props.categories, props.accounts);

        const calculateChange = (current: number, previous: number) => {
            if (previous === 0) return current !== 0 ? Infinity : 0;
            return ((current - previous) / Math.abs(previous)) * 100;
        };
        
        const kpiMap = new Map<string, { name: string; value: number; change: number | null; positiveIsGood: boolean; isPercentagePoint?: boolean }>();

        const allMetrics = [
            { id: 'totalRevenue', name: t('reports.kpi.totalRevenue'), type: AccountType.Revenue },
            { id: 'totalExpenses', name: t('reports.kpi.totalExpenses'), type: AccountType.Expense },
            { id: 'netIncome', name: t('reports.kpi.netIncome'), type: 'summary' },
            { id: 'profitMargin', name: t('reports.kpi.profitMargin'), type: 'summary' },
            ...props.categories.map(c => ({ id: c.id, name: c.name, type: c.type }))
        ];

        allMetrics.forEach(metric => {
            let currentValue = 0, previousValue = 0;
            if (['totalRevenue', 'totalExpenses', 'netIncome', 'profitMargin'].includes(metric.id)) {
                const calculateStats = (balances: Map<string, number>) => {
                    const revenue = props.categories.filter(c => c.type === AccountType.Revenue).reduce((sum, c) => sum + (balances.get(c.id) || 0), 0);
                    const expenses = props.categories.filter(c => c.type === AccountType.Expense).reduce((sum, c) => sum + (balances.get(c.id) || 0), 0);
                    const netIncome = revenue - expenses;
                    const profitMargin = revenue !== 0 ? (netIncome / Math.abs(revenue)) * 100 : 0;
                    return { revenue, expenses, netIncome, profitMargin };
                };
                const currentStats = calculateStats(periodBalances);
                const previousStats = calculateStats(previousPeriodBalances);
                
                if (metric.id === 'totalRevenue') { currentValue = currentStats.revenue; previousValue = previousStats.revenue; }
                if (metric.id === 'totalExpenses') { currentValue = currentStats.expenses; previousValue = previousStats.expenses; }
                if (metric.id === 'netIncome') { currentValue = currentStats.netIncome; previousValue = previousStats.netIncome; }
                if (metric.id === 'profitMargin') { currentValue = currentStats.profitMargin; previousValue = previousStats.profitMargin; }
            } else {
                currentValue = periodBalances.get(metric.id) || 0;
                previousValue = previousPeriodBalances.get(metric.id) || 0;
            }

            kpiMap.set(metric.id, {
                name: metric.name,
                value: currentValue,
                change: metric.id === 'profitMargin' ? currentValue - previousValue : calculateChange(currentValue, previousValue),
                positiveIsGood: metric.type === AccountType.Revenue || metric.id === 'netIncome' || metric.id === 'profitMargin',
                isPercentagePoint: metric.id === 'profitMargin'
            });
        });
        
        return { 
            periodJournalEntries: period, 
            periodBalances,
            cumulativeBalances,
            beforePeriodBalances,
            fullKpiData: kpiMap,
            allPossibleMetrics: allMetrics.filter(m => m.type === AccountType.Revenue || m.type === AccountType.Expense || m.type === 'summary').map(({id, name}) => ({id, name})),
        };
    }, [props.journalEntries, props.categories, props.accounts, startDate, endDate, t]);

    const reportTabs: ReportData[] = useMemo(() => [
        { id: 'incomeStatement', title: t('reports.tab.incomeStatement'), component: <IncomeStatement periodBalances={periodBalances} categories={props.categories} taxConfig={props.taxConfig} /> },
        { id: 'balanceSheet', title: t('reports.tab.balanceSheet'), component: <BalanceSheet cumulativeBalances={cumulativeBalances} categories={props.categories} accounts={props.accounts} taxConfig={props.taxConfig} /> },
        { id: 'equity', title: t('reports.tab.equity'), component: <EquityStatement beforePeriodBalances={beforePeriodBalances} periodBalances={periodBalances} categories={props.categories} taxConfig={props.taxConfig} /> },
        { id: 'cashFlow', title: t('reports.tab.cashFlow'), component: <CashFlowStatement periodJournalEntries={periodJournalEntries} categories={props.categories} accounts={props.accounts} /> },
        { id: 'ledger', title: t('reports.tab.ledger'), component: <GeneralLedger journalEntries={props.journalEntries} accounts={props.accounts} categories={props.categories} />},
        { id: 'notes', title: t('reports.tab.notes'), component: <FinancialNotesSection {...props} /> },
    ], [periodBalances, cumulativeBalances, beforePeriodBalances, periodJournalEntries, props, t]);

    const handleGeneratePdf = async (options: PdfExportOptions) => {
        setIsGeneratingPdf(true);
        try {
            const reportsToRender = reportTabs.filter(r => options.reportsToInclude.includes(r.id));
            await pdfService.generatePdf(
                reportsToRender, 
                options, 
                props.selectedBusiness?.name || 'My Business',
                { start: startDate, end: endDate }
            );
        } catch (error) {
            console.error("Failed to generate PDF:", error);
            alert("Sorry, there was an error generating the PDF.");
        } finally {
            setIsGeneratingPdf(false);
            setIsExportModalOpen(false);
        }
    };

    const activeReport = reportTabs.find(tab => tab.id === activeTab);
    const pdfReportOptions = reportTabs.map(t => ({ id: t.id, title: t.title, component: t.component }));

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
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PdfExportModal 
                isOpen={isExportModalOpen}
                isGenerating={isGeneratingPdf}
                onClose={() => setIsExportModalOpen(false)}
                onGenerate={handleGeneratePdf}
                availableReports={pdfReportOptions}
            />
            <CustomizeMetricsModal
                isOpen={isCustomizeModalOpen}
                onClose={() => setIsCustomizeModalOpen(false)}
                allMetrics={allPossibleMetrics}
                selectedMetrics={props.reportsConfig.keyMetricIds}
                onSave={(ids) => props.onUpdateReportsConfig({ keyMetricIds: ids })}
            />

            <div className="flex flex-wrap justify-between items-center gap-4">
                <h1 className="text-3xl font-bold">{t('reports.title')}</h1>
                <div className="flex items-center gap-2">
                    <DateFilter
                        activeFilter={activeDateFilter}
                        startDate={startDate}
                        endDate={endDate}
                        onFilterChange={({ startDate, endDate, activeFilter }) => { setStartDate(startDate); setEndDate(endDate); setActiveDateFilter(activeFilter); }}
                    />
                    <button onClick={() => setIsExportModalOpen(true)} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700">
                        <ExportIcon className="h-4 w-4 mr-2" />{t('reports.exportPdf')}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                 <div className="md:col-span-2 lg:col-span-4 flex justify-end">
                    <button onClick={() => setIsCustomizeModalOpen(true)} className="flex items-center text-sm font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300">
                        <AdjustmentsHorizontalIcon className="h-4 w-4 mr-1"/> {t('reports.customize.btn')}
                    </button>
                </div>
                {props.reportsConfig.keyMetricIds.map(id => {
                    const metricData = fullKpiData.get(id);
                    if (!metricData) return null;
                    return (
                        <StatCard 
                            key={id}
                            title={metricData.name} 
                            value={metricData.isPercentagePoint ? `${metricData.value.toFixed(1)}%` : formatCurrencyForCard(metricData.value, language)} 
                            change={metricData.change} 
                            positiveIsGood={metricData.positiveIsGood}
                            isPercentagePoint={metricData.isPercentagePoint}
                        />
                    );
                })}
            </div>

            <div className="border-b border-neutral-200 dark:border-neutral-800">
                <nav className="-mb-px flex space-x-6 overflow-x-auto" aria-label="Tabs">
                    {reportTabs.map(tab => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)} 
                        className={`whitespace-nowrap py-3 px-1 border-b-2 text-sm font-medium transition-colors ${activeTab === tab.id ? 'border-primary-500 text-primary-600 dark:text-primary-400' : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 dark:hover:text-neutral-200 dark:hover:border-neutral-700'}`}>
                            {tab.title}
                        </button>
                    ))}
                </nav>
            </div>
            
            <Card contentClassName="!p-0 sm:!p-0">
                {activeReport && (
                    <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {activeTab !== 'notes' && (
                             <div className="px-6 py-4">
                                <h2 className="text-lg font-semibold text-neutral-800 dark:text-neutral-100">{activeReport.title}</h2>
                                <p className="text-sm text-neutral-500">{t('reports.period', startDate, endDate)}</p>
                            </div>
                        )}
                        <div className={activeTab !== 'notes' ? "p-6" : ""}>
                            {activeReport.component}
                        </div>
                    </div>
                )}
            </Card>

        </div>
    );
};

export default Reports;