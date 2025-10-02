import React, { useState, useMemo, useEffect } from 'react';
import { Card } from './common/Card';
import { DateFilter } from './common/DateFilter';
import { Transaction, Category, Account, AccountType, FinancialNote, TaxConfig, Business, PdfSettings, FixedAsset, PdfExportOptions, JournalEntry } from '../types';
import { PlusCircleIcon, PencilIcon, TrashIcon, ExportIcon } from './common/icons';
import { PdfExportModal } from './common/PdfExportModal';
import { pdfService } from '../services/pdfService';

// --- UTILITIES ---

const formatCurrency = (value: number) => {
    const absValue = Math.abs(value);
    const formatted = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(absValue);
    // Use parentheses for negative numbers, a common accounting practice
    return value < 0 ? `(${formatted.replace('Rp', '').trim()})` : formatted;
};

// --- CORE ACCOUNTING ENGINE ---

const calculateCategoryBalances = (journalEntries: JournalEntry[], categories: Category[]): Map<string, number> => {
    const balances = new Map<string, number>();
    const categoryMap = new Map(categories.map(c => [c.id, c]));

    for (const entry of journalEntries) {
        if (entry.isReversal) continue; // Skip reversed entries

        // Find the entry it reverses, and skip that too
        const reversedEntry = entry.reversesJournalEntryId ? journalEntries.find(je => je.id === entry.reversesJournalEntryId) : null;
        if (reversedEntry) continue;
        
        for (const leg of entry.legs) {
            const category = categoryMap.get(leg.categoryId);
            if (!category) continue;

            const currentBalance = balances.get(leg.categoryId) || 0;
            let change = 0;

            // In double-entry, the sign is determined by the account type and the leg type (debit/credit)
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

const ReportRow: React.FC<{ label: string; value: number | string; isTotal?: boolean; isHeader?: boolean; isGrandTotal?: boolean; indent?: number; }> = 
({ label, value, isTotal, isHeader, isGrandTotal, indent = 0 }) => {
    const fontWeight = isTotal || isHeader || isGrandTotal ? 'font-semibold' : '';
    const textSize = isGrandTotal ? 'text-base' : isHeader ? 'text-base' : 'text-sm';
    const bgColor = isGrandTotal ? 'bg-primary-50 dark:bg-primary-900/50' : isTotal ? 'bg-neutral-50 dark:bg-neutral-800/50' : '';
    const textColor = isGrandTotal ? 'text-primary-800 dark:text-primary-200' : isHeader ? 'text-neutral-800 dark:text-neutral-200' : '';
    const border = isTotal ? 'border-t border-neutral-300 dark:border-neutral-600' : '';
    
    const displayValue = typeof value === 'number' ? formatCurrency(value) : value;

    return (
        <tr className={`${bgColor}`}>
            <td className={`py-2 ${textSize} ${fontWeight} ${textColor}`} style={{ paddingLeft: `${0.5 + indent * 1.5}rem` }}>{label}</td>
            <td className={`py-2 text-right font-mono ${textSize} ${fontWeight} ${textColor} pr-2 ${border}`}>{displayValue}</td>
        </tr>
    );
};

export const IncomeStatement: React.FC<{ periodBalances: Map<string, number>, categories: Category[], taxConfig: TaxConfig }> = ({ periodBalances, categories, taxConfig }) => {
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
                <ReportRow label="Pendapatan (Revenue)" value="" isHeader />
                {revenueCategories.map(cat => (
                    <ReportRow key={cat.id} label={cat.name} value={periodBalances.get(cat.id) || 0} indent={1} />
                ))}
                <ReportRow label="Total Pendapatan" value={totalRevenue} isTotal />
                
                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow label="Beban (Expenses)" value="" isHeader />
                {expenseCategories.map(cat => (
                     <ReportRow key={cat.id} label={cat.name} value={periodBalances.get(cat.id) || 0} indent={1} />
                ))}
                <ReportRow label="Total Beban" value={totalExpenses} isTotal />

                <tr className="h-4"><td colSpan={2}></td></tr>
                
                <ReportRow label="Laba Sebelum Pajak (Net Income Before Tax)" value={netIncomeBeforeTax} isTotal />

                {taxConfig.isEnabled && (
                    <>
                        <ReportRow label={`${taxConfig.name} (${taxConfig.rate}%)`} value={-taxAmount} />
                        <ReportRow label="Laba Bersih Setelah Pajak (Net Income After Tax)" value={netIncomeAfterTax} isGrandTotal />
                    </>
                )}
                {!taxConfig.isEnabled && <ReportRow label="Laba Bersih (Net Income)" value={netIncomeBeforeTax} isGrandTotal />}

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
    const cashAndBankAccounts = accounts.map(acc => ({ name: acc.name, value: cumulativeBalances.get(acc.id) || 0 }));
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
                <ReportRow label="Aset (Assets)" value="" isHeader />
                <ReportRow label="Aset Lancar (Current Assets)" value="" indent={1} isHeader/>
                {cashAndBankAccounts.map(a => <ReportRow key={a.name} label={a.name} value={a.value} indent={2} />)}
                {currentAssetsCat.map(cat => <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={2} />)}
                <ReportRow label="Total Aset Lancar" value={totalCurrentAssets} isTotal />

                <tr className="h-4"><td colSpan={2}></td></tr>
                
                <ReportRow label="Aset Tidak Lancar (Non-Current Assets)" value="" indent={1} isHeader/>
                {nonCurrentAssetsCat.map(cat => <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={2} />)}
                <ReportRow label="Total Aset Tidak Lancar" value={totalNonCurrentAssets} isTotal indent={1} />
                
                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow label="Total Aset" value={totalAssets} isGrandTotal />

                <tr className="h-8"><td colSpan={2}></td></tr>

                <ReportRow label="Liabilitas dan Ekuitas" value="" isHeader />
                <ReportRow label="Liabilitas (Liabilities)" value="" isHeader indent={1}/>
                <ReportRow label="Liabilitas Jangka Pendek (Current Liabilities)" value="" indent={2} isHeader/>
                {currentLiabilitiesCat.map(cat => (
                    <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={3} />
                ))}
                {taxConfig.isEnabled && <ReportRow label="Utang Pajak (Taxes Payable)" value={cumulativeTax} indent={3} />}
                <ReportRow label="Total Liabilitas Jangka Pendek" value={totalCurrentLiabilities + cumulativeTax} isTotal />

                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow label="Liabilitas Jangka Panjang (Non-Current Liabilities)" value="" indent={2} isHeader/>
                {nonCurrentLiabilitiesCat.map(cat => (
                    <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={3} />
                ))}
                <ReportRow label="Total Liabilitas Jangka Panjang" value={totalNonCurrentLiabilities} isTotal />

                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow label="Total Liabilitas" value={totalLiabilities + cumulativeTax} isGrandTotal />

                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow label="Ekuitas (Equity)" value="" isHeader indent={1}/>
                {equityCategories.map(cat => (
                     <ReportRow key={cat.id} label={cat.name} value={cumulativeBalances.get(cat.id) || 0} indent={2} />
                ))}
                <ReportRow label="Laba Ditahan (Retained Earnings)" value={retainedEarnings} indent={2} />
                <ReportRow label="Total Ekuitas" value={totalEquity} isTotal />

                <tr className="h-4"><td colSpan={2}></td></tr>

                <ReportRow label="Total Liabilitas & Ekuitas" value={totalLiabilitiesAndEquity + cumulativeTax} isGrandTotal />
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
                <ReportRow label="Modal Awal (Beginning Equity)" value={beginningEquity} />
                <ReportRow label="Laba Bersih Setelah Pajak (Net Income After Tax)" value={netIncomeThisPeriod} />
                <ReportRow label="Investasi Pemilik (Owner Investment)" value={investmentThisPeriod} />
                <ReportRow label="Prive (Owner Drawings)" value={drawingsThisPeriod} />
                <ReportRow label="Modal Akhir (Ending Equity)" value={endingEquity} isGrandTotal isTotal />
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
            // Find the cash effect of the transaction
            const cashLeg = entry.legs.find(leg => accountIds.has(leg.categoryId));
            if (!cashLeg) return; // Non-cash transaction

            const cashAmount = cashLeg.type === 'debit' ? cashLeg.amount : -cashLeg.amount;
            
            // Find the corresponding non-cash leg to determine the activity type
            const nonCashLeg = entry.legs.find(leg => !accountIds.has(leg.categoryId));
            if (!nonCashLeg) return; // Should not happen in a 2-leg entry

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
                <ReportRow label="Arus Kas dari Aktivitas Operasi" value="" isHeader />
                <ReportRow label="Total Arus Kas dari Operasi" value={cfo} isTotal />
                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow label="Arus Kas dari Aktivitas Investasi" value="" isHeader />
                <ReportRow label="Total Arus Kas dari Investasi" value={cfi} isTotal />
                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow label="Arus Kas dari Aktivitas Pendanaan" value="" isHeader />
                <ReportRow label="Total Arus Kas dari Pendanaan" value={cff} isTotal />
                <tr className="h-4"><td colSpan={2}></td></tr>
                <ReportRow label="Kenaikan/Penurunan Kas Bersih" value={netCashFlow} isGrandTotal />
            </tbody>
        </table>
    );
};

const GeneralLedger: React.FC<{
    journalEntries: JournalEntry[],
    accounts: Account[],
    categories: Category[]
}> = ({ journalEntries, accounts, categories }) => {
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
                <label htmlFor="ledgerAccount" className="text-sm font-medium">Select Account</label>
                <select 
                    id="ledgerAccount"
                    value={selectedAccountId}
                    onChange={e => setSelectedAccountId(e.target.value)}
                    className="mt-1 block w-full max-w-sm bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3"
                >
                    <option value="">-- Choose an Account --</option>
                    {accountOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label} ({opt.type})</option>)}
                </select>
            </div>
            {selectedAccountId && (
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-neutral-200 dark:divide-neutral-700 text-sm">
                        <thead className="bg-neutral-50 dark:bg-neutral-800/50">
                            <tr>
                                <th className="px-4 py-2 text-left font-medium">Date</th>
                                <th className="px-4 py-2 text-left font-medium">Description</th>
                                <th className="px-4 py-2 text-right font-medium">Debit</th>
                                <th className="px-4 py-2 text-right font-medium">Credit</th>
                                <th className="px-4 py-2 text-right font-medium">Balance</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-neutral-800/50 divide-y divide-neutral-200 dark:divide-neutral-700">
                            <tr>
                                <td colSpan={4} className="px-4 py-2 font-semibold">Beginning Balance</td>
                                <td className="px-4 py-2 text-right font-semibold font-mono">{formatCurrency(beginningBalance)}</td>
                            </tr>
                            {ledgerEntries.map((entry, index) => (
                                <tr key={index}>
                                    <td className="px-4 py-2 whitespace-nowrap">{entry.date}</td>
                                    <td className="px-4 py-2">{entry.description}</td>
                                    <td className="px-4 py-2 text-right font-mono">{entry.debit > 0 ? formatCurrency(entry.debit) : '-'}</td>
                                    <td className="px-4 py-2 text-right font-mono">{entry.credit > 0 ? formatCurrency(entry.credit) : '-'}</td>
                                    <td className="px-4 py-2 text-right font-mono">{formatCurrency(entry.balance)}</td>
                                </tr>
                            ))}
                             <tr>
                                <td colSpan={4} className="px-4 py-2 font-semibold border-t-2">Ending Balance</td>
                                <td className="px-4 py-2 text-right font-semibold font-mono border-t-2">{formatCurrency(endBalance)}</td>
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
                    <h3 className="text-xl font-semibold">{noteToEdit ? 'Edit Note' : 'Add New Note'}</h3>
                </div>
                <div className="p-6">
                    <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        rows={5}
                        className="w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3"
                        placeholder="Enter your financial note here..."
                    />
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end space-x-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-600">Cancel</button>
                    <button type="button" onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">Save Note</button>
                </div>
            </div>
        </div>
    );
};

const FinancialNotesSection: React.FC<Pick<ReportsProps, 'financialNotes' | 'onAddNote' | 'onUpdateNote' | 'onRemoveNote'>> = 
({ financialNotes, onAddNote, onUpdateNote, onRemoveNote }) => {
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
        if (window.confirm('Are you sure you want to delete this note?')) {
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
            <Card>
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-semibold text-lg text-neutral-800 dark:text-neutral-100">Catatan atas Laporan Keuangan (Financial Notes)</h3>
                     <button onClick={() => handleOpenModal()} className="flex items-center px-3 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
                        <PlusCircleIcon className="h-5 w-5 mr-2" />
                        Add Note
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
                        <p className="text-sm text-center text-neutral-500 py-4">No financial notes have been added.</p>
                    )}
                </div>
            </Card>
        </>
    );
};

// --- MAIN COMPONENT ---

export interface ReportData {
    // FIX: Added 'id' property to match the type expected by PdfExportModal and pdfService.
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
}

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

const Reports: React.FC<ReportsProps> = (props) => {
    const reportTypes = [
        'Laporan Laba Rugi (Income Statement)', 
        'Laporan Posisi Keuangan (Balance Sheet)', 
        'Laporan Perubahan Ekuitas (Changes in Equity)',
        'Laporan Arus Kas (Cash Flow)'
    ];
    const [selectedReport, setSelectedReport] = useState(reportTypes[0]);
    const [viewMode, setViewMode] = useState<'idle' | 'single' | 'ledger' | 'consolidated'>('idle');
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

    const [endDate, setEndDate] = useState<string>(formatDateForInput(new Date()));
    const [startDate, setStartDate] = useState<string>(() => {
        const d = new Date();
        d.setDate(d.getDate() - 29); // Default to last 30 days
        return formatDateForInput(d);
    });
    const [activeDateFilter, setActiveDateFilter] = useState('30d');
    
    // Derived state for calculations using JournalEntries as the source of truth
    const { periodJournalEntries, cumulativeJournalEntries, periodBalances, cumulativeBalances, beforePeriodBalances } = useMemo(() => {
        const period = props.journalEntries.filter(t => t.date >= startDate && t.date <= endDate);
        const cumulative = props.journalEntries.filter(t => t.date <= endDate);
        const before = props.journalEntries.filter(t => t.date < startDate);
        
        return { 
            periodJournalEntries: period, 
            cumulativeJournalEntries: cumulative, 
            periodBalances: calculateCategoryBalances(period, props.categories),
            cumulativeBalances: calculateCategoryBalances(cumulative, [...props.categories, ...props.accounts.map(a => ({ id: a.id, name: a.name, type: AccountType.Asset, classification: 'current' as const, cashFlowActivity: 'operating' as const}))]),
            beforePeriodBalances: calculateCategoryBalances(before, props.categories),
        };
    }, [props.journalEntries, props.categories, props.accounts, startDate, endDate]);

    const allReportData: ReportData[] = useMemo(() => [
        // FIX: Added 'id' property to each report object.
        { id: 'incomeStatement', title: reportTypes[0], component: <IncomeStatement periodBalances={periodBalances} categories={props.categories} taxConfig={props.taxConfig} /> },
        { id: 'equity', title: reportTypes[2], component: <EquityStatement beforePeriodBalances={beforePeriodBalances} periodBalances={periodBalances} categories={props.categories} taxConfig={props.taxConfig} /> },
        { id: 'balanceSheet', title: reportTypes[1], component: <BalanceSheet cumulativeBalances={cumulativeBalances} categories={props.categories} accounts={props.accounts} taxConfig={props.taxConfig} /> },
        { id: 'cashFlow', title: reportTypes[3], component: <CashFlowStatement periodJournalEntries={periodJournalEntries} categories={props.categories} accounts={props.accounts} /> },
        ...(props.financialNotes.length > 0 ? [{ id: 'notes', title: 'Catatan atas Laporan Keuangan', component: <div className="space-y-3">{props.financialNotes.map((note, index) => (<p key={note.id} className="text-sm"><span className="font-semibold">{index + 1}.</span> {note.content}</p>))}</div> }] : [])
    ], [periodBalances, cumulativeBalances, beforePeriodBalances, periodJournalEntries, props]);

    const handleGeneratePdf = async (options: PdfExportOptions) => {
        setIsGeneratingPdf(true);
        try {
            // FIX: Filter reports by 'id' instead of 'title' to match the data from the export modal.
            const reportsToRender = allReportData.filter(r => options.reportsToInclude.includes(r.id));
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

    const renderSingleReport = () => {
        const report = allReportData.find(r => r.title === selectedReport);
        return report ? report.component : <p>Report not available.</p>;
    };

    const renderConsolidatedView = () => (
        <div className="space-y-6">
             <h2 className="text-2xl font-bold text-neutral-800 dark:text-neutral-200">Complete Financial Report</h2>
             <p className="text-neutral-500 -mt-4">Showing data from {startDate} to {endDate}</p>
            {allReportData
                .filter(r => r.title !== 'Catatan atas Laporan Keuangan')
                .map(report => (
                    <Card key={report.title} title={report.title}>
                        {report.component}
                    </Card>
                ))
            }
        </div>
    );

    const renderSelectionScreen = () => (
            <Card>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="reportType" className="text-sm font-medium">Report Type</label>
                        <select
                          id="reportType"
                          value={selectedReport}
                          onChange={(e) => setSelectedReport(e.target.value)}
                          className="mt-1 block w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3"
                        >
                            {reportTypes.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                    </div>
                     <div className="flex flex-col justify-end">
                        <label className="text-sm font-medium">Date Range</label>
                        <DateFilter
                            activeFilter={activeDateFilter}
                            startDate={startDate}
                            endDate={endDate}
                            onFilterChange={({ startDate, endDate, activeFilter }) => { setStartDate(startDate); setEndDate(endDate); setActiveDateFilter(activeFilter); }}
                        />
                    </div>
                </div>
                 <div className="mt-6 pt-4 border-t dark:border-neutral-700/50 flex flex-col sm:flex-row sm:justify-between gap-2">
                      <button onClick={() => setViewMode('ledger')} className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-primary-700 bg-primary-100 rounded-md">View General Ledger</button>
                    <div className="flex flex-col sm:flex-row gap-2">
                       <button onClick={() => setViewMode('single')} className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">Generate Single Report</button>
                       <button onClick={() => setViewMode('consolidated')} className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">Generate Complete Report</button>
                    </div>
                </div>
            </Card>
    );

    return (
        <div className="space-y-6">
            <PdfExportModal 
                isOpen={isExportModalOpen}
                isGenerating={isGeneratingPdf}
                onClose={() => setIsExportModalOpen(false)}
                onGenerate={handleGeneratePdf}
                availableReports={allReportData}
            />

            <div className="flex flex-wrap justify-between items-center gap-4">
                <h1 className="text-3xl font-bold">Reports</h1>
                 <div className="flex items-center gap-2">
                    {viewMode !== 'idle' && ( <button onClick={() => setViewMode('idle')} className="px-4 py-2 text-sm font-medium bg-white dark:bg-neutral-700 border rounded-lg">Back to Selection</button> )}
                    <button onClick={() => setIsExportModalOpen(true)} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg"><ExportIcon className="h-4 w-4 mr-2" />Export to PDF</button>
                </div>
            </div>
            {viewMode === 'idle' && renderSelectionScreen()}
            {viewMode === 'single' && (<Card title={`${selectedReport} (${startDate} to ${endDate})`}>{renderSingleReport()}</Card>)}
            {viewMode === 'consolidated' && renderConsolidatedView()}
            {viewMode === 'ledger' && (<Card title="General Ledger"><GeneralLedger journalEntries={props.journalEntries} accounts={props.accounts} categories={props.categories} /></Card>)}
            
            {(viewMode === 'consolidated' || viewMode === 'idle') && <div className="mt-8"><FinancialNotesSection {...props} /></div>}
        </div>
    );
};

export default Reports;