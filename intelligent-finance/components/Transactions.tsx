import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Transaction, Account, Category, RecurringTransaction, AccountType, TransactionSplit, Business, InventoryItem, ServiceItem } from '../types';
import { Card } from './common/Card';
import { PlusCircleIcon, PencilIcon, TrashIcon, UploadIcon, InformationCircleIcon, ExclamationCircleIcon, CheckCircleIcon, XIcon, SparklesIcon, ChevronDownIcon, ExportIcon, ArrowUturnLeftIcon, ArchiveBoxIcon, PaperClipIcon, CheckBadgeIcon, AdjustmentsHorizontalIcon, DocumentTextIcon, EllipsisVerticalIcon, LockClosedIcon, ArrowUpIcon, ArrowDownIcon } from './common/icons';
import { v4 as uuidv4 } from 'uuid';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { classificationDbService } from '../services/classificationDbService';
import { ConfirmationModal } from './common/ConfirmationModal';
import { Skeleton, SkeletonTable } from './common/Skeleton';

// --- PROPS ---
interface TransactionsProps {
    transactions: Transaction[];
    accounts: Account[];
    categories: Category[];
    recurringTransactions: RecurringTransaction[];
    business: Business | null;
    inventoryItems: InventoryItem[];
    serviceItems: ServiceItem[];
    onAddTransaction: (newTx: Omit<Transaction, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'reconciliationStatus'>) => void;
    onUpdateTransaction: (updatedTx: Transaction) => void;
    onDeleteTransaction: (id: string) => void;
    onRestoreTransaction: (id: string) => void;
    onAddRecurringTransaction: (newRt: Omit<RecurringTransaction, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted'>, endCondition: 'date' | 'occurrences') => void;
    onUpdateRecurringTransaction: (updatedRt: RecurringTransaction, endCondition: 'date' | 'occurrences') => void;
    onDeleteRecurringTransaction: (id: string) => void;
    onUpdateTransactionSeries: (tx: Transaction, updates: Partial<Transaction>, mode: 'single' | 'future' | 'all') => void;
    onDeleteTransactionSeries: (tx: Transaction, mode: 'single' | 'future' | 'all') => void;
    onBulkAddTransactions: (newTxs: Omit<Transaction, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'reconciliationStatus'>[]) => void;
    onBulkAddCategories: (names: string[]) => void;
    onBulkAddFullCategories: (newCats: Omit<Category, 'id'>[]) => void;
    onBulkAddAccounts: (names: string[]) => void;
    onToggleReconciliation: (id: string) => void;
    onAddJournalEntry: (lines: { categoryId: string, description: string, debit: number, credit: number, date: string }[]) => void;
    onBulkUpdateTransactions: (ids: string[], updates: Partial<Omit<Transaction, 'id'>>) => void;
}


const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
};

const formatDateForInput = (date: Date | string | undefined) => {
    if (!date) return new Date().toISOString().split('T')[0];
    if (typeof date === 'string') return date.split('T')[0];
    return date.toISOString().split('T')[0];
};

type ImportStep = 'input' | 'map' | 'review';
type DataType = 'transactions' | 'categories' | 'accounts';
type ProcessedRow = {
    originalRow: string[];
    data: any;
    errors: string[];
    newCategories: string[];
    newAccounts: string[];
};

const EXAMPLE_TRANSACTION_CSV_DATA = `date,description,amount,type,category,account
2024-05-20,Monthly Retainer - Client A,50000000,credit,Retainer Revenue,Bank BCA
2024-05-25,Salaries for May,120000000,debit,Salaries & Wages,Bank BCA
2024-05-28,Google Ads Campaign,15000000,debit,Marketing & Advertising,Bank BCA
2024-06-01,New Project Payment - Client B,75000000,credit,Project Revenue,Bank BCA
`;
const EXAMPLE_CATEGORY_CSV_DATA = `name,type,classification,cashFlowActivity
Consulting Revenue,Revenue,,
Software Development,Revenue,,
Office Rent,Expense,current,operating
New Computer,Asset,non-current,investing`;


// --- IMPORT MODAL ---
const ImportDataModal: React.FC<Pick<TransactionsProps, 'onBulkAddTransactions' | 'onBulkAddCategories' | 'onBulkAddFullCategories' | 'onBulkAddAccounts' | 'categories' | 'accounts'> & { isOpen: boolean, onClose: () => void }> = ({ isOpen, onClose, onBulkAddTransactions, onBulkAddCategories, onBulkAddFullCategories, onBulkAddAccounts, categories, accounts }) => {
    const [step, setStep] = useState<ImportStep>('input');
    const [dataType, setDataType] = useState<DataType>('transactions');
    const [rawData, setRawData] = useState('');
    const [parsedData, setParsedData] = useState<string[][]>([]);
    const [headerRow, setHeaderRow] = useState<string[]>([]);
    const [columnMap, setColumnMap] = useState<{ [key: string]: string }>({});
    const [processedRows, setProcessedRows] = useState<ProcessedRow[]>([]);
    const [isAwaitingProps, setIsAwaitingProps] = useState(false);
    
    const modalRef = useFocusTrap(isOpen);

    const resetState = useCallback(() => {
        setStep('input');
        setDataType('transactions');
        setRawData('');
        setParsedData([]);
        setHeaderRow([]);
        setColumnMap({});
        setProcessedRows([]);
        setIsAwaitingProps(false);
    }, []);

    useEffect(() => {
        if (isOpen) {
            resetState();
        }
    }, [isOpen, resetState]);
    
    useEffect(() => {
        if (isAwaitingProps) {
            const validRows = processedRows.filter(row => row.errors.length === 0);
            const categoryMap = new Map(categories.map(c => [c.name.toLowerCase(), c.id]));
            const accountMap = new Map(accounts.map(a => [a.name.toLowerCase(), a.id]));

            const transactionsToImport = validRows.map(row => {
                const categoryId = categoryMap.get(row.data.category?.toLowerCase());
                const accountId = accountMap.get(row.data.account?.toLowerCase());
                return { ...row.data, categoryId, accountId };
            });
            
            onBulkAddTransactions(transactionsToImport);
            alert(`Successfully imported ${transactionsToImport.length} transactions.`);
            onClose();
        }
    }, [isAwaitingProps, categories, accounts, onBulkAddTransactions, onClose, processedRows]);


    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setRawData(event.target?.result as string);
            };
            reader.readAsText(file);
        }
    };

    const handleNextToMap = () => {
        if (!rawData.trim()) { alert("Please paste or upload data."); return; }
        
        const rows = rawData.trim().split('\n').map(row => row.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map(field => field.trim().replace(/^"|"$/g, '')));
        if (rows.length === 0) { alert("No data found."); return; }
        
        const headers = rows[0];
        const data = rows.slice(1);
        setParsedData(data);
        setHeaderRow(headers);
        
        const newColumnMap: { [key: string]: string } = {};
        const transactionFields = ['date', 'description', 'amount', 'type', 'category', 'account'];
        const categoryFields = ['name', 'type', 'classification', 'cashFlowActivity'];
        const fields = dataType === 'transactions' ? transactionFields : categoryFields;

        headers.forEach((header, index) => {
            const lowerHeader = header.toLowerCase().replace(/\s+/g, '');
            const foundField = fields.find(field => lowerHeader.includes(field.toLowerCase()));
            if (foundField) newColumnMap[String(index)] = foundField;
            else newColumnMap[String(index)] = 'ignore';
        });
        setColumnMap(newColumnMap);
        setStep('map');
    };
    
    const handleNextToReview = () => {
        if (dataType === 'transactions') {
            const categoryMap = new Map(categories.map(c => [c.name.toLowerCase(), c]));
            const accountMap = new Map(accounts.map(a => [a.name.toLowerCase(), a]));

            const newProcessedRows = parsedData.map(row => {
                const rowObject: { [key: string]: any } = {};
                const errors: string[] = [];
                const newCategories: string[] = [];
                const newAccounts: string[] = [];

                Object.entries(columnMap).forEach(([index, field]) => {
                    if (field !== 'ignore') rowObject[field] = row[parseInt(index)];
                });

                if (!rowObject.date || isNaN(new Date(rowObject.date).getTime())) errors.push("Invalid date format.");
                if (isNaN(parseFloat(rowObject.amount))) errors.push("Amount must be a number.");
                const type = rowObject.type?.toLowerCase();
                if (type !== 'credit' && type !== 'debit') errors.push("Type must be 'credit' or 'debit'.");

                if (rowObject.category && !categoryMap.has(rowObject.category.toLowerCase())) newCategories.push(rowObject.category);
                if (rowObject.account && !accountMap.has(rowObject.account.toLowerCase())) newAccounts.push(rowObject.account);
                
                return { originalRow: row, data: { ...rowObject, amount: parseFloat(rowObject.amount), type }, errors, newCategories, newAccounts };
            });

            setProcessedRows(newProcessedRows);
            setStep('review');
        } else if (dataType === 'categories') {
            const validTypes = Object.values(AccountType);
            const validClassifications = ['current', 'non-current', ''];
            const validActivities = ['operating', 'investing', 'financing', ''];
            
            const newProcessedRows = parsedData.map(row => {
                const rowObject: { [key: string]: any } = {};
                const errors: string[] = [];
                
                Object.entries(columnMap).forEach(([index, field]) => {
                    if (field !== 'ignore') rowObject[field] = row[parseInt(index)];
                });

                if (!rowObject.name) {
                    errors.push("Category name is required.");
                }
                if (!rowObject.type || !validTypes.includes(rowObject.type as AccountType)) {
                    errors.push(`Invalid type. Must be one of: ${validTypes.join(', ')}.`);
                }
                if (rowObject.classification && !validClassifications.includes(rowObject.classification.toLowerCase())) {
                    errors.push("Invalid classification. Must be 'current' or 'non-current'.");
                }
                 if (rowObject.cashFlowActivity && !validActivities.includes(rowObject.cashFlowActivity.toLowerCase())) {
                    errors.push("Invalid cash flow activity. Must be 'operating', 'investing', or 'financing'.");
                }
                
                return { originalRow: row, data: rowObject, errors, newCategories: [], newAccounts: [] };
            });
            
            setProcessedRows(newProcessedRows);
            setStep('review');
        }
    };
    
    const handleConfirmImport = () => {
        if (dataType === 'transactions') {
            const newCategoryNames = [...new Set(processedRows.flatMap(r => r.newCategories))];
            const newAccountNames = [...new Set(processedRows.flatMap(r => r.newAccounts))];

            if (newCategoryNames.length > 0) onBulkAddCategories(newCategoryNames);
            if (newAccountNames.length > 0) onBulkAddAccounts(newAccountNames);

            if (newCategoryNames.length > 0 || newAccountNames.length > 0) {
                setIsAwaitingProps(true);
            } else {
                const validRows = processedRows.filter(row => row.errors.length === 0);
                const categoryMap = new Map(categories.map(c => [c.name.toLowerCase(), c.id]));
                const accountMap = new Map(accounts.map(a => [a.name.toLowerCase(), a.id]));

                const transactionsToImport = validRows.map(row => {
                    const categoryId = categoryMap.get(row.data.category?.toLowerCase());
                    const accountId = accountMap.get(row.data.account?.toLowerCase());
                    return { ...row.data, categoryId, accountId };
                });
                
                onBulkAddTransactions(transactionsToImport);
                alert(`Successfully imported ${transactionsToImport.length} transactions.`);
                onClose();
            }
        } else if (dataType === 'categories') {
            const validRows = processedRows.filter(row => row.errors.length === 0);
            const categoriesToImport: Omit<Category, 'id'>[] = validRows.map(row => {
                const { name, type, classification, cashFlowActivity } = row.data;
                return {
                    name,
                    type: type as AccountType,
                    classification: (classification || undefined) as 'current' | 'non-current' | undefined,
                    cashFlowActivity: (cashFlowActivity || undefined) as 'operating' | 'investing' | 'financing' | undefined,
                };
            });
            
            onBulkAddFullCategories(categoriesToImport);
            alert(`Successfully imported ${categoriesToImport.length} categories.`);
            onClose();
        }
    };


    if (!isOpen) return null;
    
    const renderInputStep = () => (
        <>
            <div className="p-6 space-y-6">
                <div>
                    <label className="text-sm font-medium mb-2 block">Data Type</label>
                    <div className="relative">
                        <select value={dataType} onChange={e => setDataType(e.target.value as DataType)} 
                            className="w-full appearance-none bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500">
                            <option value="transactions">Transactions</option>
                            <option value="categories">Categories</option>
                            <option value="accounts" disabled>Accounts (coming soon)</option>
                        </select>
                        <ChevronDownIcon className="h-5 w-5 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"/>
                    </div>
                </div>
                <div className="relative border-2 border-dashed border-neutral-300 dark:border-neutral-600 rounded-lg p-6 text-center cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-700/50">
                    <UploadIcon className="h-8 w-8 mx-auto text-neutral-400 mb-2"/>
                    <p className="text-sm font-semibold">Upload CSV File</p>
                    <p className="text-xs text-neutral-500">Drag & drop or click to select</p>
                    <input type="file" onChange={handleFileChange} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" accept=".csv, .txt"/>
                </div>
                <div className="flex items-center text-xs text-neutral-500"><hr className="flex-grow"/><span className="px-2">or paste data</span><hr className="flex-grow"/></div>
                <div className="relative">
                    <textarea 
                        rows={5} 
                        value={rawData} 
                        onChange={e => setRawData(e.target.value)} 
                        className="w-full bg-white dark:bg-neutral-700 border rounded-md p-2 text-sm" 
                        placeholder={dataType === 'transactions' ? "Paste CSV data here...\nFormat: date,description,amount,type,category,account" : "Paste CSV data here...\nFormat: name,type,classification,cashFlowActivity"}
                    />
                     <div className="absolute top-2 right-2 flex gap-1">
                        <button onClick={() => setRawData(dataType === 'transactions' ? EXAMPLE_TRANSACTION_CSV_DATA : EXAMPLE_CATEGORY_CSV_DATA)} className="text-xs bg-neutral-200 dark:bg-neutral-600 px-2 py-1 rounded">Show Example</button>
                        <button onClick={() => setRawData('')} className="text-xs bg-neutral-200 dark:bg-neutral-600 px-2 py-1 rounded">Clear</button>
                    </div>
                </div>

            </div>
            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                <button onClick={onClose}>Cancel</button>
                <button onClick={handleNextToMap} className="px-4 py-2 text-white bg-primary-600 rounded-md">Next: Map Columns</button>
            </div>
        </>
    );

    const renderMapStep = () => (
        <>
            <div className="p-6">
                <p className="text-sm mb-4">Match the columns from your file to the required fields.</p>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead>
                            <tr className="border-b">
                                {headerRow.map((header, index) => (
                                    <th key={index} className="p-2 text-left font-semibold">
                                        <p className="truncate">{header}</p>
                                        <select value={columnMap[index]} onChange={e => setColumnMap(p => ({ ...p, [index]: e.target.value }))} className="mt-1 w-full border rounded-md p-1 text-xs">
                                            <option value="ignore">Ignore</option>
                                            {dataType === 'transactions' ? (
                                                <>
                                                    <option value="date">Date</option>
                                                    <option value="description">Description</option>
                                                    <option value="amount">Amount</option>
                                                    <option value="type">Type (credit/debit)</option>
                                                    <option value="category">Category</option>
                                                    <option value="account">Account</option>
                                                </>
                                            ) : (
                                                <>
                                                    <option value="name">Name</option>
                                                    <option value="type">Type</option>
                                                    <option value="classification">Classification</option>
                                                    <option value="cashFlowActivity">Cash Flow Activity</option>
                                                </>
                                            )}
                                        </select>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {parsedData.slice(0, 3).map((row, rowIndex) => (
                                <tr key={rowIndex} className="border-b bg-neutral-50 dark:bg-neutral-700/50">
                                    {row.map((cell, cellIndex) => <td key={cellIndex} className="p-2 truncate">{cell}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                <button onClick={() => setStep('input')}>Back</button>
                <button onClick={handleNextToReview} className="px-4 py-2 text-white bg-primary-600 rounded-md">Next: Review Data</button>
            </div>
        </>
    );

    const renderReviewStep = () => {
        const validCount = processedRows.filter(r => r.errors.length === 0).length;
        const errorCount = processedRows.length - validCount;
        const newCategories = new Set(processedRows.flatMap(r => r.newCategories));
        const newAccounts = new Set(processedRows.flatMap(r => r.newAccounts));

        return (
             <>
                <div className="p-6 space-y-4">
                    <div className="p-4 bg-blue-50 dark:bg-blue-900/50 rounded-lg text-sm space-y-1">
                        <p><strong>{validCount}</strong> rows will be imported.</p>
                        {errorCount > 0 && <p className="text-red-600"><strong>{errorCount}</strong> rows have errors and will be skipped.</p>}
                        {dataType === 'transactions' && newCategories.size > 0 && <p className="text-green-600"><strong>{newCategories.size}</strong> new categories will be created: {Array.from(newCategories).join(', ')}</p>}
                        {dataType === 'transactions' && newAccounts.size > 0 && <p className="text-green-600"><strong>{newAccounts.size}</strong> new accounts will be created: {Array.from(newAccounts).join(', ')}</p>}
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                        <table className="min-w-full text-xs">
                             <thead className="sticky top-0 bg-white dark:bg-neutral-800"><tr><th className="p-1 text-left">Data</th><th className="p-1 text-left">Status</th></tr></thead>
                             <tbody>
                                {processedRows.map((row, index) => (
                                    <tr key={index} className="border-t">
                                        <td className="p-1 align-top font-mono">{row.originalRow.join(', ')}</td>
                                        <td className="p-1 align-top">
                                            {row.errors.length > 0 
                                             ? <span className="text-red-500 font-semibold">{row.errors.join(', ')}</span> 
                                             : <span className="text-green-500">Ready</span>}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                 <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                    <button onClick={() => setStep('map')}>Back</button>
                    <button onClick={handleConfirmImport} disabled={validCount === 0} className="px-4 py-2 text-white bg-primary-600 rounded-md disabled:opacity-50">Confirm Import</button>
                </div>
            </>
        );
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-2xl">
                <div className="p-6 flex justify-between items-center border-b dark:border-neutral-700">
                    <h3 className="text-xl font-semibold">Import Data ({step})</h3>
                    <button onClick={onClose}><XIcon className="h-5 w-5"/></button>
                </div>
                {step === 'input' && renderInputStep()}
                {step === 'map' && renderMapStep()}
                {step === 'review' && renderReviewStep()}
            </div>
        </div>
    );
};

// --- UNIFIED TRANSACTION MODAL ---
type TransactionFormData = Partial<Transaction> & Partial<RecurringTransaction>;

const TransactionModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: { type: 'single' | 'recurring', payload: any, endCondition?: 'date' | 'occurrences' }) => void;
    itemToEdit: Transaction | RecurringTransaction | null;
    accounts: Account[];
    categories: Category[];
    business: Business | null;
    inventoryItems: InventoryItem[];
    serviceItems: ServiceItem[];
}> = ({ isOpen, onClose, onSave, itemToEdit, accounts, categories, business, inventoryItems, serviceItems }) => {
    const modalRef = useFocusTrap(isOpen);
    const isEditMode = !!itemToEdit;

    const getInitialState = useCallback((): TransactionFormData => {
        if (itemToEdit) {
            if ('frequency' in itemToEdit) { // It's a RecurringTransaction
                return { ...itemToEdit };
            }
            // It's a Transaction
            return {
                ...itemToEdit,
                frequency: 'monthly', 
                startDate: itemToEdit.date,
            };
        }
        // New transaction defaults
        return {
            date: formatDateForInput(new Date()),
            description: '',
            amount: 0,
            type: 'debit' as 'debit' | 'credit',
            accountId: accounts[0]?.id || '',
            categoryId: '',
            splits: [],
            frequency: 'daily',
            startDate: formatDateForInput(new Date()),
            attachment: undefined,
            quantity: 1,
        };
    }, [itemToEdit, categories, accounts]);
    
    const [formState, setFormState] = useState<TransactionFormData>(getInitialState());
    const [isSplit, setIsSplit] = useState(false);
    const [isRecurring, setIsRecurring] = useState(false);
    const [endCondition, setEndCondition] = useState<'date' | 'occurrences'>('date');

    useEffect(() => {
        if (isOpen) {
            const initialState = getInitialState();
            setFormState(initialState);
            setIsSplit(!!initialState.splits && initialState.splits.length > 0);
            setIsRecurring(!!itemToEdit && 'frequency' in itemToEdit);
            setEndCondition(initialState.totalOccurrences ? 'occurrences' : 'date');
        }
    }, [isOpen, itemToEdit, getInitialState]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        
        setFormState(prev => {
            let finalValue: any = value;
            const isNumeric = ['amount', 'totalOccurrences', 'quantity', 'purchasePrice', 'salePrice'].includes(name);
            if (isNumeric) {
                finalValue = parseFloat(value) || 0;
            }
            
            const newState = { ...prev, [name]: finalValue };

            // If quantity is changed for a selected inventory item during a sale, recalculate amount
            if (name === 'quantity' && newState.inventoryItemId && newState.type === 'credit') {
                const item = inventoryItems.find(i => i.id === newState.inventoryItemId);
                if (item) {
                    newState.amount = item.salePrice * finalValue;
                }
            }
            
            return newState;
        });
    };
    
    const handleServiceItemSelect = (serviceId: string) => {
        const service = serviceItems.find(s => s.id === serviceId);
        if (service) {
            setFormState(p => ({
                ...p,
                serviceItemId: service.id,
                description: p.description || service.name,
                amount: p.amount || service.defaultPrice
            }));
        }
    };
    
    const handleInventoryItemSelect = (itemId: string) => {
        const item = inventoryItems.find(i => i.id === itemId);
        if (item) {
            setFormState(p => {
                const newState = { ...p, inventoryItemId: itemId };
                // Only auto-populate for sales
                if (p.type === 'credit') {
                    newState.description = p.description || item.name;
                    newState.amount = item.salePrice * (p.quantity || 1);
                }
                return newState;
            });
        } else {
            // Clear if no item is selected
            setFormState(p => ({...p, inventoryItemId: ''}));
        }
    };


    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onloadend = () => {
            setFormState(p => ({
                ...p,
                attachment: {
                    name: file.name,
                    type: file.type,
                    data: reader.result as string,
                }
            }));
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (isRecurring) {
            const { date, splits, status, createdAt, updatedAt, isDeleted, originalDate, reconciliationStatus, attachment, ...recurringData } = formState;
            onSave({ type: 'recurring', payload: recurringData, endCondition });
        } else {
            const { frequency, startDate, endDate, lastGeneratedDate, totalOccurrences, occurrencesGenerated, ...singleData } = formState;
            
            if (isSplit) {
                const totalSplitAmount = (singleData.splits || []).reduce((sum: number, s: TransactionSplit) => sum + s.amount, 0);
                if (Math.abs(totalSplitAmount - (singleData.amount || 0)) > 0.01) {
                    alert("The sum of the splits must equal the total amount.");
                    return;
                }
                singleData.categoryId = ''; // Clear main category when splitting
            } else {
                singleData.splits = []; // Clear splits if not in split mode
            }
            onSave({ type: 'single', payload: singleData });
        }
    };

    if (!isOpen) return null;

    const inputClass = "w-full bg-neutral-50 dark:bg-neutral-700/50 border border-neutral-300 dark:border-neutral-600 rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500";
    
    const title = isEditMode 
        ? `Edit ${isRecurring ? 'Recurring' : ''} Transaction`
        : `Add ${isRecurring ? 'Recurring' : ''} Transaction`;

    const inventoryCategoryId = categories.find(c => c.name === "Inventory")?.id;
    const showInventoryFields = business?.businessType === 'retail' && 
                                (formState.type === 'credit' || (formState.type === 'debit' && formState.categoryId === inventoryCategoryId));
    const showServiceFields = business?.businessType === 'service' && formState.type === 'credit';


    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
                <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
                    <div className="p-6 flex justify-between items-center border-b dark:border-neutral-700">
                        <h3 className="text-xl font-semibold">{title}</h3>
                         <button type="button" onClick={onClose} className="text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
                            <XIcon className="h-6 w-6" />
                        </button>
                    </div>
                    <div className="p-6 space-y-6 overflow-y-auto">
                        <div className="flex items-center">
                            <input id="is-recurring-toggle" type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500" />
                            <label htmlFor="is-recurring-toggle" className="ml-3 text-sm font-medium text-neutral-700 dark:text-neutral-200">Make this a recurring transaction?</label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">{isRecurring ? 'Start Date' : 'Date'}</label>
                                <input type="date" name={isRecurring ? 'startDate' : 'date'} value={formatDateForInput(isRecurring ? formState.startDate : formState.date)} onChange={handleChange} className={inputClass} required />
                            </div>
                             <div>
                                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Account</label>
                                <select name="accountId" value={formState.accountId} onChange={handleChange} className={inputClass} required>
                                    <option value="">Select Account</option>
                                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                </select>
                            </div>
                        </div>
                        
                        <div>
                            <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Description</label>
                            <input type="text" name="description" value={formState.description} onChange={handleChange} className={inputClass} placeholder="e.g., Office lunch meeting" required />
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Amount</label>
                                <input type="number" step="any" name="amount" value={formState.amount || ''} onChange={handleChange} className={inputClass} required />
                            </div>
                            <div>
                                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Type</label>
                                <select name="type" value={formState.type} onChange={handleChange} className={inputClass} required>
                                    <option value="debit">Expense (Debit)</option>
                                    <option value="credit">Income (Credit)</option>
                                </select>
                            </div>
                        </div>

                        {isRecurring && (
                             <div className="p-4 bg-neutral-50 dark:bg-neutral-700/50 rounded-lg space-y-4">
                                <h4 className="font-semibold text-sm text-neutral-800 dark:text-neutral-100">Recurring Details</h4>
                                <div>
                                    <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Frequency</label>
                                    <select name="frequency" value={formState.frequency} onChange={handleChange} className={inputClass} required>
                                        {['daily', 'weekly', 'monthly', 'quarterly', 'yearly'].map(f => <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
                                    </select>
                                </div>
                                
                                {endCondition === 'date' ? (
                                    <div>
                                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">End Date (Optional)</label>
                                        <input type="date" name="endDate" value={formState.endDate ? formatDateForInput(formState.endDate) : ''} onChange={handleChange} className={inputClass} />
                                    </div>
                                ) : (
                                     <div>
                                        <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Total Occurrences</label>
                                        <input type="number" name="totalOccurrences" value={formState.totalOccurrences || ''} onChange={handleChange} className={inputClass} placeholder="e.g., 12 for a year of monthly payments" />
                                     </div>
                                )}
                             </div>
                        )}
                        
                        <div className="pt-2">
                           <div>
                                <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Category</label>
                                <select name="categoryId" value={formState.categoryId} onChange={handleChange} className={inputClass} required>
                                    <option value="">Select Category</option>
                                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                            </div>
                        </div>

                        {showInventoryFields && (
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/50 rounded-lg space-y-3">
                                <h4 className="font-medium text-sm">Inventory Details</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs">Inventory Item</label>
                                        <select name="inventoryItemId" value={formState.inventoryItemId} onChange={(e) => handleInventoryItemSelect(e.target.value)} className={`mt-1 ${inputClass}`}>
                                            <option value="">Select item...</option>
                                            {inventoryItems.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                                        </select>
                                    </div>
                                     <div>
                                        <label className="text-xs">Quantity</label>
                                        <input type="number" name="quantity" value={formState.quantity} onChange={handleChange} className={`mt-1 ${inputClass}`} />
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        {showServiceFields && (
                            <div className="p-3 bg-blue-50 dark:bg-blue-900/50 rounded-lg space-y-3">
                                <h4 className="font-medium text-sm">Service Details</h4>
                                <div>
                                    <label className="text-xs">Service Item</label>
                                    <select name="serviceItemId" value={formState.serviceItemId} onChange={(e) => handleServiceItemSelect(e.target.value)} className={`mt-1 ${inputClass}`}>
                                        <option value="">Select service...</option>
                                        {serviceItems.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                                    </select>
                                </div>
                            </div>
                        )}


                         <div>
                            <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Attachment (Optional)</label>
                            <div className="mt-1 flex items-center gap-2">
                                <input type="file" id="file-upload" onChange={handleFileSelect} className="hidden" />
                                <label htmlFor="file-upload" className="cursor-pointer text-sm bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3">
                                    Choose File
                                </label>
                                <span className="text-sm text-neutral-500">{formState.attachment?.name || "No file chosen"}</span>
                                {formState.attachment && <button type="button" onClick={() => setFormState(p => ({...p, attachment: undefined}))}><XIcon className="h-4 w-4"/></button>}
                            </div>
                        </div>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex justify-end items-center rounded-b-2xl">
                        <div className="space-x-3">
                            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-600">Cancel</button>
                            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700">Save Transaction</button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

const RecurringActionModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (mode: 'single' | 'future' | 'all') => void;
    actionType: 'edit' | 'delete';
}> = ({ isOpen, onClose, onConfirm, actionType }) => {
    const modalRef = useFocusTrap(isOpen);
    if(!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
             <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-sm">
                 <div className="p-6">
                    <h3 className="text-lg font-semibold">Recurring Transaction</h3>
                    <p className="text-sm text-neutral-600 mt-2">This is part of a recurring series. How would you like to {actionType}?</p>
                </div>
                 <div className="p-4 space-y-2">
                    <button onClick={() => onConfirm('single')} className="w-full text-left p-3 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700">
                        <p className="font-semibold">Just this one</p>
                        <p className="text-sm text-neutral-500">Only this specific transaction will be affected.</p>
                    </button>
                    <button onClick={() => onConfirm('future')} className="w-full text-left p-3 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700">
                        <p className="font-semibold">This and future transactions</p>
                        <p className="text-sm text-neutral-500">A new recurring series will be created from this point forward.</p>
                    </button>
                     <button onClick={() => onConfirm('all')} className="w-full text-left p-3 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-700">
                        <p className="font-semibold">All transactions in the series</p>
                        <p className="text-sm text-neutral-500">The original recurring template and all its transactions will be changed.</p>
                    </button>
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end">
                    <button onClick={onClose}>Cancel</button>
                </div>
            </div>
        </div>
    );
}

const AttachmentViewerModal: React.FC<{
    attachment: Transaction['attachment'];
    onClose: () => void;
}> = ({ attachment, onClose }) => {
    if (!attachment) return null;
    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl max-w-3xl max-h-[80vh]">
                <img src={attachment.data} alt={attachment.name} className="max-w-full max-h-full object-contain" />
            </div>
        </div>
    );
};

const Tooltip: React.FC<{ content: React.ReactNode, children: React.ReactNode }> = ({ content, children }) => (
    <div className="relative group inline-block">
        {children}
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-max max-w-xs p-3 bg-neutral-800 text-white text-xs rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30" role="tooltip">
            {content}
        </div>
    </div>
);


const TransactionRow: React.FC<{
    tx: Transaction & { runningBalance?: number },
    categoryMap: Map<string, Category>,
    accountMap: Map<string, string>,
    onEdit: (tx: Transaction) => void,
    onDelete: (id: string) => void,
    onRestore: (id: string) => void,
    onToggleReconciliation: (id: string) => void;
    onViewAttachment: (attachment: Transaction['attachment']) => void;
    isSelected: boolean,
    onSelect: (id: string) => void,
    showRunningBalance: boolean;
}> = ({ tx, categoryMap, accountMap, onEdit, onDelete, onRestore, onToggleReconciliation, onViewAttachment, isSelected, onSelect, showRunningBalance }) => {
    
    const StatusBadge: React.FC<{status: Transaction['status'], confidence?: number}> = ({status, confidence}) => {
        const baseClass = "px-2 py-0.5 text-xs font-medium rounded-full inline-flex items-center gap-1";
        
        let confidenceColor = 'bg-green-500';
        if(confidence !== undefined) {
             if (confidence < 0.8) confidenceColor = 'bg-yellow-500';
             if (confidence < 0.6) confidenceColor = 'bg-red-500';
        }

        switch(status) {
            case 'classified': return (
                <span className={`${baseClass} bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200`}>
                    <CheckCircleIcon className="h-3 w-3"/>Classified
                    {confidence !== undefined && <span title={`Confidence: ${Math.round(confidence*100)}%`} className={`h-2 w-2 rounded-full ${confidenceColor}`}></span>}
                </span>
            );
            case 'unclassified': return <span className={`${baseClass} bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-200`}><ExclamationCircleIcon className="h-3 w-3"/>Unclassified</span>
            case 'classifying': return <span className={`${baseClass} bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200`}><SparklesIcon className="h-3 w-3 animate-pulse"/>Classifying</span>
            default: return null;
        }
    }
    
    const displayAmount = tx.splits && tx.splits.length > 0
        ? tx.splits.reduce((sum, s) => sum + s.amount, 0)
        : tx.amount;

    return (
         <tr className={`group border-b border-neutral-100 dark:border-neutral-800 ${isSelected ? 'bg-primary-50 dark:bg-primary-900/20' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'} ${tx.isDeleted ? 'opacity-50 italic' : ''}`}>
             <td className="px-2 py-3 text-center">
                {!tx.isDeleted && <input type="checkbox" checked={isSelected} onChange={() => onSelect(tx.id)} className="rounded text-primary-600 focus:ring-primary-500"/>}
            </td>
             <td className="px-2 py-3 text-center">
                <button onClick={() => onToggleReconciliation(tx.id)} title={tx.reconciliationStatus === 'cleared' ? 'Mark as Uncleared' : 'Mark as Cleared'}>
                   <CheckBadgeIcon className={`h-5 w-5 ${tx.reconciliationStatus === 'cleared' ? 'text-green-500' : 'text-neutral-300 dark:text-neutral-600'}`} />
                </button>
            </td>
            <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-500 dark:text-neutral-400">{tx.date}</td>
            <td className="px-4 py-3 text-sm font-medium text-neutral-800 dark:text-neutral-200">
                <div className="flex items-center gap-2">
                    {tx.attachment && <button onClick={() => onViewAttachment(tx.attachment)}><PaperClipIcon className="h-4 w-4 text-neutral-400 hover:text-primary-500"/></button>}
                    <span>{tx.description}</span>
                    {tx.splits && tx.splits.length > 0 && <span className="ml-2 text-xs bg-neutral-200 dark:bg-neutral-700 px-1.5 py-0.5 rounded-full">Split</span>}
                </div>
            </td>
            <td className={`px-4 py-3 whitespace-nowrap text-sm text-right font-mono ${tx.type === 'credit' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {tx.type === 'credit' ? '' : '- '}{formatCurrency(displayAmount)}
            </td>
            {showRunningBalance && <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-mono text-neutral-500 dark:text-neutral-400">{tx.runningBalance !== undefined ? formatCurrency(tx.runningBalance) : ''}</td>}
            <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-600 dark:text-neutral-300">
                {tx.splits && tx.splits.length > 0 ? (
                    <ul className="text-xs space-y-1">
                        {tx.splits.map(s => {
                            const category = categoryMap.get(s.categoryId);
                            if (!category) return <li key={s.id}>N/A: {formatCurrency(s.amount)}</li>;
                            
                            const tooltipContent = (
                                <div className="text-left space-y-1">
                                    <p><strong>Type:</strong> {category.type}</p>
                                    {category.classification && <p><strong>Classification:</strong> {category.classification}</p>}
                                    {category.cashFlowActivity && <p><strong>Cash Flow:</strong> {category.cashFlowActivity}</p>}
                                </div>
                            );
                            
                            return (
                                <li key={s.id}>
                                    <Tooltip content={tooltipContent}>
                                        <span className="cursor-help border-b border-dashed border-neutral-400">{category.name}</span>
                                    </Tooltip>
                                    : {formatCurrency(s.amount)}
                                </li>
                            );
                        })}
                    </ul>
                ) : (() => {
                    const category = categoryMap.get(tx.categoryId);
                    if (!category) return 'N/A';

                    const tooltipContent = (
                        <div className="text-left space-y-1">
                            <p><strong>Type:</strong> {category.type}</p>
                            {category.classification && <p><strong>Classification:</strong> {category.classification}</p>}
                            {category.cashFlowActivity && <p><strong>Cash Flow:</strong> {category.cashFlowActivity}</p>}
                        </div>
                    );

                    return (
                        <Tooltip content={tooltipContent}>
                            <span className="cursor-help border-b border-dashed border-neutral-400">{category.name}</span>
                        </Tooltip>
                    );
                })()}
            </td>
            <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-500 dark:text-neutral-400">{accountMap.get(tx.accountId) || 'N/A'}</td>
            <td className="px-4 py-3 text-center"><StatusBadge status={tx.status} confidence={tx.aiConfidence} /></td>
            <td className="px-4 py-3 whitespace-nowrap text-sm text-right">
                {tx.isDeleted ? (
                    <button onClick={() => onRestore(tx.id)} className="p-1 text-sm text-green-600 hover:text-green-700 font-medium">
                        <ArrowUturnLeftIcon className="h-4 w-4 inline mr-1" />Restore
                    </button>
                ) : (
                   <ActionsMenu onEdit={() => onEdit(tx)} onRemove={() => onDelete(tx.id)} />
                )}
            </td>
        </tr>
    )
}

const JournalEntryModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (lines: { categoryId: string, description: string, debit: number, credit: number, date: string }[]) => void;
    categories: Category[];
}> = ({ isOpen, onClose, onSave, categories }) => {
    const modalRef = useFocusTrap(isOpen);
    const [date, setDate] = useState(formatDateForInput(new Date()));
    const [description, setDescription] = useState('');
    const [lines, setLines] = useState<{ id: string, categoryId: string, debit: number, credit: number }[]>([
        { id: uuidv4(), categoryId: '', debit: 0, credit: 0 },
        { id: uuidv4(), categoryId: '', debit: 0, credit: 0 },
    ]);

    const handleLineChange = (id: string, field: 'categoryId' | 'debit' | 'credit', value: string) => {
        setLines(prevLines => prevLines.map(line => {
            if (line.id === id) {
                if (field === 'debit') return { ...line, debit: Number(value), credit: 0 };
                if (field === 'credit') return { ...line, credit: Number(value), debit: 0 };
                return { ...line, [field]: value };
            }
            return line;
        }));
    };

    const addLine = () => setLines(p => [...p, { id: uuidv4(), categoryId: '', debit: 0, credit: 0 }]);
    const removeLine = (id: string) => setLines(p => p.filter(l => l.id !== id));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const totalDebits = lines.reduce((sum, l) => sum + l.debit, 0);
        const totalCredits = lines.reduce((sum, l) => sum + l.credit, 0);

        if (Math.abs(totalDebits - totalCredits) > 0.01) {
            alert('Total debits must equal total credits.');
            return;
        }
        if (totalDebits === 0) {
            alert('Journal entry cannot be zero.');
            return;
        }

        const finalLines = lines
            .filter(l => l.categoryId && (l.debit > 0 || l.credit > 0))
            .map(l => ({ ...l, date, description }));
        
        onSave(finalLines);
        onClose();
    };

    useEffect(() => {
        if (isOpen) {
            setDate(formatDateForInput(new Date()));
            setDescription('');
            setLines([
                { id: uuidv4(), categoryId: '', debit: 0, credit: 0 },
                { id: uuidv4(), categoryId: '', debit: 0, credit: 0 },
            ]);
        }
    }, [isOpen]);

    if (!isOpen) return null;
    const inputClass = "w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-1 px-2 text-sm";
    const totalDebits = lines.reduce((sum, l) => sum + l.debit, 0);
    const totalCredits = lines.reduce((sum, l) => sum + l.credit, 0);
    const isBalanced = Math.abs(totalDebits - totalCredits) < 0.01;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-2xl">
                <form onSubmit={handleSubmit}>
                    <div className="p-6 flex justify-between items-center border-b dark:border-neutral-700">
                        <h3 className="text-xl font-semibold">New Journal Entry</h3>
                        <button type="button" onClick={onClose} className="text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
                            <XIcon className="h-6 w-6" />
                        </button>
                    </div>
                    <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
                         <div className="grid grid-cols-2 gap-4">
                            <div><label>Date</label><input type="date" value={date} onChange={e => setDate(e.target.value)} className={`mt-1 ${inputClass}`} /></div>
                            <div><label>Description</label><input type="text" value={description} onChange={e => setDescription(e.target.value)} className={`mt-1 ${inputClass}`} placeholder="e.g., Monthly depreciation" /></div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead><tr>
                                    <th className="text-left py-1">Account</th>
                                    <th className="text-right py-1">Debit</th>
                                    <th className="text-right py-1">Credit</th>
                                    <th className="w-8 py-1"></th>
                                </tr></thead>
                                <tbody>
                                    {lines.map(line => (
                                        <tr key={line.id}>
                                            <td><select value={line.categoryId} onChange={e => handleLineChange(line.id, 'categoryId', e.target.value)} className={inputClass}><option value="">Select Account...</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
                                            <td><input type="number" value={line.debit || ''} onChange={e => handleLineChange(line.id, 'debit', e.target.value)} className={`${inputClass} text-right`} /></td>
                                            <td><input type="number" value={line.credit || ''} onChange={e => handleLineChange(line.id, 'credit', e.target.value)} className={`${inputClass} text-right`} /></td>
                                            <td><button type="button" onClick={() => removeLine(line.id)} disabled={lines.length <= 2}><TrashIcon className="h-4 w-4 text-neutral-400"/></button></td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t font-semibold">
                                        <td className="py-2">Totals</td>
                                        <td className="py-2 text-right font-mono">{formatCurrency(totalDebits)}</td>
                                        <td className="py-2 text-right font-mono">{formatCurrency(totalCredits)}</td>
                                        <td></td>
                                    </tr>
                                    {!isBalanced && (
                                        <tr><td colSpan={4} className="text-center text-red-500 text-xs py-1">Debits and credits are not balanced!</td></tr>
                                    )}
                                </tfoot>
                            </table>
                        </div>
                        <button type="button" onClick={addLine} className="text-sm text-primary-600">+ Add Line</button>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                        <button type="button" onClick={onClose}>Cancel</button>
                        <button type="submit" className="px-4 py-2 text-white bg-primary-600 rounded-md">Save Entry</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const ActionsMenu: React.FC<{ onEdit: () => void; onRemove: () => void; }> = ({ onEdit, onRemove }) => {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="relative" ref={menuRef}>
            <button onClick={() => setIsOpen(!isOpen)} className="p-1.5 rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-700">
                <EllipsisVerticalIcon className="h-5 w-5 text-neutral-500"/>
            </button>
            {isOpen && (
                <div className="absolute right-0 top-full mt-1 w-32 bg-white dark:bg-neutral-800 rounded-lg shadow-lg border dark:border-neutral-700 z-10 py-1">
                    <button onClick={() => { onEdit(); setIsOpen(false); }} className="w-full text-left flex items-center px-3 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-700">
                        <PencilIcon className="h-4 w-4 mr-2"/> Edit
                    </button>
                    <button onClick={() => { onRemove(); setIsOpen(false); }} className="w-full text-left flex items-center px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/50">
                        <TrashIcon className="h-4 w-4 mr-2"/> Delete
                    </button>
                </div>
            )}
        </div>
    );
};

const RecurringTransactions: React.FC<TransactionsProps & { onOpenModal: (rt: RecurringTransaction) => void }> = ({
    recurringTransactions,
    onDeleteRecurringTransaction,
    onOpenModal,
    categories,
    accounts
}) => {
    const categoryMap = useMemo(() => new Map(categories.map(c => [c.id, c.name])), [categories]);
    const accountMap = useMemo(() => new Map(accounts.map(a => [a.id, a.name])), [accounts]);
    const [rtToRemove, setRtToRemove] = useState<RecurringTransaction | null>(null);

    const handleConfirmRemove = () => {
        if (rtToRemove) {
            onDeleteRecurringTransaction(rtToRemove.id);
            setRtToRemove(null);
        }
    };

    const activeRecurringTxs = recurringTransactions.filter(rt => !rt.isDeleted);

    return (
        <>
            <ConfirmationModal
                isOpen={!!rtToRemove}
                onClose={() => setRtToRemove(null)}
                onConfirm={handleConfirmRemove}
                title={`Delete Recurring Transaction: ${rtToRemove?.description}`}
                message="Are you sure you want to delete this recurring transaction template? This will stop future transactions from being generated but will not affect existing ones."
                confirmText="Yes, Delete"
                confirmButtonClass="bg-red-600"
            />
            <Card>
                <div className="overflow-x-auto">
                    <table className="min-w-full">
                        <thead className="bg-neutral-50 dark:bg-neutral-800/50">
                            <tr className="border-b border-neutral-100 dark:border-neutral-800">
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Description</th>
                                <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Amount</th>
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Frequency</th>
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Next Due</th>
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Category</th>
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Account</th>
                                <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {activeRecurringTxs.map(rt => {
                                const nextDueDate = new Date(rt.lastGeneratedDate || rt.startDate);
                                if(rt.lastGeneratedDate) {
                                     switch (rt.frequency) {
                                        case 'daily': nextDueDate.setDate(nextDueDate.getDate() + 1); break;
                                        case 'weekly': nextDueDate.setDate(nextDueDate.getDate() + 7); break;
                                        case 'monthly': nextDueDate.setMonth(nextDueDate.getMonth() + 1); break;
                                        case 'quarterly': nextDueDate.setMonth(nextDueDate.getMonth() + 3); break;
                                        case 'yearly': nextDueDate.setFullYear(nextDueDate.getFullYear() + 1); break;
                                    }
                                }

                                return (
                                    <tr key={rt.id} className="group border-b border-neutral-100 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                                        <td className="px-4 py-3 text-sm font-medium">{rt.description}</td>
                                        <td className={`px-4 py-3 text-sm text-right font-mono ${rt.type === 'credit' ? 'text-green-600' : 'text-red-600'}`}>{rt.type === 'debit' && '- '}{formatCurrency(rt.amount)}</td>
                                        <td className="px-4 py-3 text-sm capitalize">{rt.frequency}</td>
                                        <td className="px-4 py-3 text-sm text-neutral-500">{nextDueDate.toISOString().split('T')[0]}</td>
                                        <td className="px-4 py-3 text-sm text-neutral-500">{categoryMap.get(rt.categoryId) || 'N/A'}</td>
                                        <td className="px-4 py-3 text-sm text-neutral-500">{accountMap.get(rt.accountId) || 'N/A'}</td>
                                        <td className="px-4 py-3 text-right">
                                            <ActionsMenu onEdit={() => onOpenModal(rt)} onRemove={() => setRtToRemove(rt)} />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                     {activeRecurringTxs.length === 0 && (
                        <p className="text-center text-sm text-neutral-500 py-8">No recurring transactions have been set up.</p>
                    )}
                </div>
            </Card>
        </>
    );
};

const GeneralJournalView: React.FC<TransactionsProps> = ({ transactions, categories }) => {
    const categoryMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);

    const journalEntries: Transaction[][] = useMemo(() => {
        const groupedByJournal = transactions
            .filter(tx => tx.journalId)
            .reduce((acc, tx) => {
                if (!acc[tx.journalId!]) acc[tx.journalId!] = [];
                acc[tx.journalId!].push(tx);
                return acc;
            }, {} as Record<string, Transaction[]>);

        return Object.values(groupedByJournal).sort((a, b) => new Date(b[0].date).getTime() - new Date(a[0].date).getTime());
    }, [transactions]);
    
    const isAutomatedEntry = (tx: Transaction) => {
        const desc = tx.description.toLowerCase();
        return desc.includes('cogs for sale') || desc.includes('depreciation for') || desc.includes('inventory reduction');
    };

    return (
        <div className="space-y-4">
            {journalEntries.length === 0 ? (
                <Card>
                    <p className="text-center text-sm text-neutral-500 py-8">
                        No journal entries found. Journal entries are created automatically for depreciation and inventory sales, or can be added manually.
                    </p>
                </Card>
            ) : (
                journalEntries.map((entryGroup) => {
                    const mainEntry = entryGroup[0];
                    const isAutomated = isAutomatedEntry(mainEntry);
                    return (
                        <div key={mainEntry.journalId} className={`bg-white dark:bg-neutral-900 rounded-lg border dark:border-neutral-800`}>
                            <div className="flex justify-between items-center p-3 border-b dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 rounded-t-lg">
                                <div className="flex items-center gap-4">
                                    <span className="font-semibold text-sm">{mainEntry.date}</span>
                                    <div className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
                                        {isAutomated && (
                                            <Tooltip content={
                                                <div className="text-left w-64">
                                                    This is an automated entry. To correct it, please edit the source transaction (e.g., the sale) or the source data (e.g., the inventory item's purchase price).
                                                </div>
                                            }>
                                                <LockClosedIcon className="h-4 w-4 text-neutral-400" />
                                            </Tooltip>
                                        )}
                                        <span>{mainEntry.description}</span>
                                    </div>
                                </div>
                            </div>
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b dark:border-neutral-800">
                                        <th className="px-4 py-2 text-left font-medium text-xs uppercase text-neutral-500 w-3/5">Account</th>
                                        <th className="px-4 py-2 text-right font-medium text-xs uppercase text-neutral-500">Debit</th>
                                        <th className="px-4 py-2 text-right font-medium text-xs uppercase text-neutral-500">Credit</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {entryGroup.map(tx => (
                                        <tr key={tx.id}>
                                            <td className={`px-4 py-2 ${tx.type === 'credit' ? 'pl-8' : 'pl-4'}`}>{categoryMap.get(tx.categoryId)?.name || 'N/A'}</td>
                                            <td className="px-4 py-2 text-right font-mono">{tx.type === 'debit' ? formatCurrency(tx.amount) : ''}</td>
                                            <td className="px-4 py-2 text-right font-mono">{tx.type === 'credit' ? formatCurrency(tx.amount) : ''}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                })
            )}
        </div>
    );
};

const Transactions: React.FC<TransactionsProps> = (props) => {
    const { 
        onAddTransaction, onUpdateTransaction, 
        onAddRecurringTransaction, onUpdateRecurringTransaction, 
        accounts, categories 
    } = props;
    const [activeTab, setActiveTab] = useState('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);
    const [itemToEdit, setItemToEdit] = useState<Transaction | RecurringTransaction | null>(null);
    const [seriesEditContext, setSeriesEditContext] = useState<{ mode: 'single' | 'future' | 'all'; originalTx: Transaction; } | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleOpenModal = (item: Transaction | RecurringTransaction | null = null) => {
        setItemToEdit(item);
        setIsModalOpen(true);
    };
    
    const handleCloseModal = () => {
        setIsModalOpen(false);
        setItemToEdit(null);
        setSeriesEditContext(null);
    }

    const handleSave = (data: { type: 'single' | 'recurring', payload: any, endCondition?: 'date' | 'occurrences' }) => {
        if (seriesEditContext) {
            const { originalTx, mode } = seriesEditContext;
            const newTxData = data.payload;
            const updates: Partial<Transaction> = {};

            if (originalTx.description !== newTxData.description) updates.description = newTxData.description;
            if (originalTx.amount !== newTxData.amount) updates.amount = newTxData.amount;
            if (originalTx.type !== newTxData.type) updates.type = newTxData.type;
            if (originalTx.categoryId !== newTxData.categoryId) updates.categoryId = newTxData.categoryId;
            if (originalTx.accountId !== newTxData.accountId) updates.accountId = newTxData.accountId;
            if (originalTx.date !== newTxData.date && mode === 'single') updates.date = newTxData.date;

            props.onUpdateTransactionSeries(originalTx, updates, mode);

        } else { // Standard create or update logic
            if (data.type === 'single') {
                if (data.payload.id) {
                    props.onUpdateTransaction(data.payload);
                } else {
                    onAddTransaction(data.payload);
                }
            } else if (data.type === 'recurring') {
                 if (data.payload.id) {
                    onUpdateRecurringTransaction(data.payload, data.endCondition!);
                } else {
                    onAddRecurringTransaction(data.payload, data.endCondition!);
                }
            }
        }
        handleCloseModal();
    };
    
    const renderContent = () => {
        switch (activeTab) {
            case 'all': return <AllTransactions {...props} onOpenModal={handleOpenModal} setSeriesEditContext={setSeriesEditContext} />;
            case 'recurring': return <RecurringTransactions {...props} onOpenModal={handleOpenModal} />;
            case 'journal': return <GeneralJournalView {...props} />;
            default: return null;
        }
    };
    
    return (
        <div className="space-y-6">
            <TransactionModal 
                isOpen={isModalOpen}
                onClose={handleCloseModal}
                onSave={handleSave}
                itemToEdit={itemToEdit}
                accounts={accounts}
                categories={categories}
                business={props.business}
                inventoryItems={props.inventoryItems}
                serviceItems={props.serviceItems}
            />
            <ImportDataModal isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} {...props} />
            <JournalEntryModal isOpen={isJournalModalOpen} onClose={() => setIsJournalModalOpen(false)} onSave={props.onAddJournalEntry} categories={props.categories} />

            <div className="flex flex-wrap justify-between items-center gap-4">
                <h1 className="text-3xl font-bold text-neutral-900 dark:text-neutral-50">Transactions</h1>
                 <div className="flex items-center gap-2">
                    <button onClick={() => setIsImportModalOpen(true)} className="flex items-center px-3 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-800 border dark:border-neutral-700 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700">
                        <UploadIcon className="h-5 w-5 mr-2" />
                        Import
                    </button>
                    <button onClick={() => setIsJournalModalOpen(true)} className="flex items-center px-3 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-800 border dark:border-neutral-700 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-700">
                        <DocumentTextIcon className="h-5 w-5 mr-2"/>
                        Add Journal
                    </button>
                    <button id="add-transaction-button" onClick={() => handleOpenModal()} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 shadow-sm">
                        <PlusCircleIcon className="h-5 w-5 mr-2" />
                        Add Transaction
                    </button>
                </div>
            </div>
             <div className="border-b border-neutral-200 dark:border-neutral-800">
                <nav className="-mb-px flex space-x-6" aria-label="Tabs">
                    <button onClick={() => setActiveTab('all')} className={`py-3 px-1 border-b-2 text-sm font-medium transition-colors ${activeTab === 'all' ? 'border-primary-500 text-primary-600 dark:text-primary-400' : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 dark:hover:text-neutral-200 dark:hover:border-neutral-700'}`}>All Transactions</button>
                    <button onClick={() => setActiveTab('recurring')} className={`py-3 px-1 border-b-2 text-sm font-medium transition-colors ${activeTab === 'recurring' ? 'border-primary-500 text-primary-600 dark:text-primary-400' : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 dark:hover:text-neutral-200 dark:hover:border-neutral-700'}`}>Recurring</button>
                    <button onClick={() => setActiveTab('journal')} className={`py-3 px-1 border-b-2 text-sm font-medium transition-colors ${activeTab === 'journal' ? 'border-primary-500 text-primary-600 dark:text-primary-400' : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 dark:hover:text-neutral-200 dark:hover:border-neutral-700'}`}>General Journal</button>
                </nav>
            </div>
            {renderContent()}
        </div>
    )
}

const formatDateGroup = (dateStr: string): string => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const txDate = new Date(dateStr + 'T00:00:00'); 
    
    if (txDate.getTime() === today.getTime()) {
        return 'Today';
    }
    if (txDate.getTime() === yesterday.getTime()) {
        return 'Yesterday';
    }
    return new Intl.DateTimeFormat('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(txDate);
};

const AllTransactions: React.FC<TransactionsProps & { onOpenModal: (tx?: Transaction) => void; setSeriesEditContext: (context: { mode: 'single' | 'future' | 'all'; originalTx: Transaction; } | null) => void; }> = (props) => {
    const { transactions, accounts, categories, onOpenModal, onDeleteTransaction, onRestoreTransaction, onUpdateTransactionSeries, onDeleteTransactionSeries, setSeriesEditContext, onToggleReconciliation, onBulkUpdateTransactions } = props;
    const [searchTerm, setSearchTerm] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [transactionsPerPage, setTransactionsPerPage] = useState(20);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [bulkMoveCategoryId, setBulkMoveCategoryId] = useState('');
    const [showArchived, setShowArchived] = useState(false);
    const [recurringAction, setRecurringAction] = useState<{type: 'edit' | 'delete', transaction: Transaction} | null>(null);
    const [actionToConfirm, setActionToConfirm] = useState<{ type: 'delete' | 'bulk-delete' | 'bulk-move', data?: any } | null>(null);
    const [viewingAttachment, setViewingAttachment] = useState<Transaction['attachment']>(null);
    
    const [selectedAccountId, setSelectedAccountId] = useState('');
    const [isFilterPanelOpen, setFilterPanelOpen] = useState(false);
    const [advancedFilters, setAdvancedFilters] = useState({ minAmount: '', maxAmount: '', type: '', categoryId: '', reconciliationStatus: '' });

    const fullCategoryMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
    const accountMap = useMemo(() => new Map(accounts.map(a => [a.id, a.name])), [accounts]);

    const { paginatedTransactions, totalCount, bankBalance, appBalance } = useMemo(() => {
        const filtered = transactions
            .filter(tx => showArchived ? tx.isDeleted : !tx.isDeleted)
            .filter(tx => selectedAccountId ? tx.accountId === selectedAccountId : true)
            .filter(tx => tx.description.toLowerCase().includes(searchTerm.toLowerCase()))
            .filter(tx => !advancedFilters.type || tx.type === advancedFilters.type)
            .filter(tx => !advancedFilters.categoryId || tx.categoryId === advancedFilters.categoryId || (tx.splits && tx.splits.some(s => s.categoryId === advancedFilters.categoryId)))
            .filter(tx => !advancedFilters.reconciliationStatus || tx.reconciliationStatus === advancedFilters.reconciliationStatus)
            .filter(tx => !advancedFilters.minAmount || tx.amount >= parseFloat(advancedFilters.minAmount))
            .filter(tx => !advancedFilters.maxAmount || tx.amount <= parseFloat(advancedFilters.maxAmount));
        
        const sorted = filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        let bankBalance = 0, appBalance = 0, txsWithBalance: (Transaction & { runningBalance?: number })[] = [];

        if (selectedAccountId) {
            const allAccountTxs = transactions
                .filter(t => t.accountId === selectedAccountId && !t.isDeleted)
                .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
            
            let currentBalance = 0;
            const finalBalanceMap = new Map<string, number>();

            allAccountTxs.forEach(tx => {
                const amount = (tx.type === 'credit' ? tx.amount : -tx.amount);
                currentBalance += amount;
                if(tx.reconciliationStatus === 'cleared') {
                    bankBalance += amount;
                }
            });
            appBalance = currentBalance;
            
            sorted.forEach(tx => {
                if(tx.accountId === selectedAccountId) {
                    finalBalanceMap.set(tx.id, currentBalance);
                    currentBalance -= (tx.type === 'credit' ? tx.amount : -tx.amount);
                }
            });

            txsWithBalance = sorted.map(tx => ({ ...tx, runningBalance: finalBalanceMap.get(tx.id) }));
        } else {
            txsWithBalance = sorted;
        }

        const startIndex = (currentPage - 1) * transactionsPerPage;
        return { 
            paginatedTransactions: txsWithBalance.slice(startIndex, startIndex + transactionsPerPage),
            totalCount: sorted.length,
            bankBalance,
            appBalance,
        };
    }, [transactions, searchTerm, showArchived, selectedAccountId, advancedFilters, currentPage, transactionsPerPage]);
    
    const groupedTransactions = useMemo(() => {
        return paginatedTransactions.reduce((acc, tx) => {
            const date = tx.date;
            if (!acc[date]) {
                acc[date] = [];
            }
            acc[date].push(tx);
            return acc;
        }, {} as Record<string, (Transaction & { runningBalance?: number })[]>);
    }, [paginatedTransactions]);


    const handleEdit = (tx: Transaction) => {
        if (tx.recurringTransactionId) {
            setRecurringAction({ type: 'edit', transaction: tx });
        } else {
            onOpenModal(tx);
        }
    };
    
    const handleDelete = (tx: Transaction) => {
        if (tx.recurringTransactionId) {
            setRecurringAction({ type: 'delete', transaction: tx });
        } else {
            setActionToConfirm({ type: 'delete', data: tx.id });
        }
    };

    const handleRecurringActionConfirm = (mode: 'single' | 'future' | 'all') => {
        if (!recurringAction) return;
        if (recurringAction.type === 'edit') {
            setSeriesEditContext({ mode, originalTx: recurringAction.transaction });
            onOpenModal(recurringAction.transaction);
        } else if (recurringAction.type === 'delete') {
            onDeleteTransactionSeries(recurringAction.transaction, mode);
        }
        setRecurringAction(null);
    };
    
    const executeConfirmedAction = () => {
        if (!actionToConfirm) return;
        
        switch (actionToConfirm.type) {
            case 'delete':
                 if (actionToConfirm.data) onDeleteTransaction(actionToConfirm.data);
                break;
            case 'bulk-delete':
                 onBulkUpdateTransactions(Array.from(selectedIds), { isDeleted: true });
                 setSelectedIds(new Set());
                break;
            case 'bulk-move':
                if (bulkMoveCategoryId) {
                    onBulkUpdateTransactions(Array.from(selectedIds), { categoryId: bulkMoveCategoryId });
                }
                setSelectedIds(new Set());
                setBulkMoveCategoryId('');
                break;
        }
        setActionToConfirm(null);
    };
    
    const handleSelect = (id: string) => {
        const newSelection = new Set(selectedIds);
        if (newSelection.has(id)) newSelection.delete(id);
        else newSelection.add(id);
        setSelectedIds(newSelection);
    };

    const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.checked) setSelectedIds(new Set(paginatedTransactions.map(t => t.id)));
        else setSelectedIds(new Set());
    };

    const handleTransactionsPerPageChange = (value: number) => {
        setTransactionsPerPage(value);
        setCurrentPage(1);
    };
    
    const showRunningBalance = !!selectedAccountId;
    const colSpan = showRunningBalance ? 11 : 10;

    if (isLoading) {
        return (
            <div className="space-y-6">
                <Card>
                    <div className="p-6">
                        <div className="flex justify-between items-center mb-4">
                            <Skeleton height="2rem" width="12rem" />
                            <div className="flex gap-2">
                                <Skeleton height="2.5rem" width="8rem" />
                                <Skeleton height="2.5rem" width="2.5rem" />
                            </div>
                        </div>
                        <SkeletonTable rows={5} columns={6} />
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <>
            <ConfirmationModal 
                isOpen={!!actionToConfirm} 
                onClose={() => setActionToConfirm(null)} 
                onConfirm={executeConfirmedAction} 
                title={ actionToConfirm?.type === 'bulk-move' ? "Confirm Bulk Move" : "Confirm Archive" } 
                message={ 
                    actionToConfirm?.type === 'delete' ? "Are you sure you want to archive this transaction?" : 
                    actionToConfirm?.type === 'bulk-delete' ? `Are you sure you want to archive ${selectedIds.size} selected transactions?` : 
                    actionToConfirm?.type === 'bulk-move' ? `Are you sure you want to move ${selectedIds.size} transactions to the category "${fullCategoryMap.get(bulkMoveCategoryId)?.name}"?` : "" 
                } 
                confirmText={actionToConfirm?.type === 'bulk-move' ? 'Yes, Move' : 'Yes, Archive'} 
                confirmButtonClass={actionToConfirm?.type === 'bulk-move' ? 'bg-primary-600' : 'bg-red-600'} 
            />
            <RecurringActionModal isOpen={!!recurringAction} onClose={() => setRecurringAction(null)} onConfirm={handleRecurringActionConfirm} actionType={recurringAction?.type || 'edit'} />
            {viewingAttachment && <AttachmentViewerModal attachment={viewingAttachment} onClose={() => setViewingAttachment(null)} />}

            <Card>
                <div className="flex flex-wrap justify-between items-center mb-4 gap-4">
                    <div className="flex items-center gap-2">
                        <input type="text" placeholder="Search descriptions..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full sm:w-48 border-gray-300 rounded-lg text-sm"/>
                        <select value={selectedAccountId} onChange={e => setSelectedAccountId(e.target.value)} className="w-full sm:w-48 border-gray-300 rounded-lg text-sm">
                            <option value="">All Accounts</option>
                            {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                        </select>
                        <button onClick={() => setFilterPanelOpen(!isFilterPanelOpen)} className="p-2 text-neutral-500 hover:text-primary-600 dark:hover:text-primary-400 rounded-md bg-neutral-100 dark:bg-neutral-800/50"><AdjustmentsHorizontalIcon className="h-5 w-5"/></button>
                    </div>
                     <div className="flex items-center gap-2">
                        <ArchiveBoxIcon className="h-5 w-5 text-neutral-500" />
                        <label htmlFor="show-archived" className="text-sm">Show Archived</label>
                        <input id="show-archived" type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} className="rounded text-primary-600 focus:ring-primary-500" />
                     </div>
                </div>

                {isFilterPanelOpen && (
                    <div className="p-4 mb-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                        <div><label>Min Amount</label><input type="number" name="minAmount" value={advancedFilters.minAmount} onChange={e => setAdvancedFilters(p => ({...p, minAmount: e.target.value}))} className="mt-1 w-full border-gray-300 rounded-md text-sm p-1.5"/></div>
                        <div><label>Max Amount</label><input type="number" name="maxAmount" value={advancedFilters.maxAmount} onChange={e => setAdvancedFilters(p => ({...p, maxAmount: e.target.value}))} className="mt-1 w-full border-gray-300 rounded-md text-sm p-1.5"/></div>
                        <div><label>Type</label><select name="type" value={advancedFilters.type} onChange={e => setAdvancedFilters(p => ({...p, type: e.target.value}))} className="mt-1 w-full border-gray-300 rounded-md text-sm p-1.5"><option value="">All</option><option value="debit">Debit</option><option value="credit">Credit</option></select></div>
                        <div><label>Category</label><select name="categoryId" value={advancedFilters.categoryId} onChange={e => setAdvancedFilters(p => ({...p, categoryId: e.target.value}))} className="mt-1 w-full border-gray-300 rounded-md text-sm p-1.5"><option value="">All</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                        <div><label>Status</label><select name="reconciliationStatus" value={advancedFilters.reconciliationStatus} onChange={e => setAdvancedFilters(p => ({...p, reconciliationStatus: e.target.value}))} className="mt-1 w-full border-gray-300 rounded-md text-sm p-1.5"><option value="">All</option><option value="cleared">Cleared</option><option value="uncleared">Uncleared</option></select></div>
                    </div>
                )}
                
                {selectedAccountId && (
                    <div className="p-4 mb-4 bg-blue-50 dark:bg-blue-900/50 rounded-lg flex flex-wrap justify-around text-center">
                        <div><p className="text-sm text-blue-800 dark:text-blue-200">Bank Balance (Cleared)</p><p className="font-bold text-lg text-blue-900 dark:text-blue-100">{formatCurrency(bankBalance)}</p></div>
                        <div><p className="text-sm text-blue-800 dark:text-blue-200">App Balance</p><p className="font-bold text-lg text-blue-900 dark:text-blue-100">{formatCurrency(appBalance)}</p></div>
                        <div><p className="text-sm text-red-800 dark:text-red-200">Difference</p><p className="font-bold text-lg text-red-900 dark:text-red-100">{formatCurrency(appBalance - bankBalance)}</p></div>
                    </div>
                )}


                <div className="overflow-x-auto">
                    <table className="min-w-full">
                        <thead className="bg-neutral-50 dark:bg-neutral-800/50">
                            <tr className="border-b border-neutral-100 dark:border-neutral-800">
                                <th className="px-2 py-2 w-12 text-center"><input type="checkbox" onChange={handleSelectAll} checked={paginatedTransactions.length > 0 && selectedIds.size === paginatedTransactions.length} className="rounded text-primary-600 focus:ring-primary-500"/></th>
                                <th className="px-2 py-2 text-center text-xs font-medium uppercase text-neutral-500">✓</th>
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Date</th><th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Description</th>
                                <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Amount</th>
                                {showRunningBalance && <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Balance</th>}
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Category</th>
                                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Account</th><th className="px-4 py-2 text-center text-xs font-medium uppercase text-neutral-500">Status</th>
                                <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Actions</th>
                        </tr></thead>
                        <tbody>
                           {Object.entries(groupedTransactions).map(([date, txsOnDate]) => (
                                <React.Fragment key={date}>
                                    <tr className="bg-neutral-50 dark:bg-neutral-800/50">
                                        <td colSpan={colSpan} className="px-4 py-2 font-semibold text-sm text-neutral-800 dark:text-neutral-200">
                                            {formatDateGroup(date)}
                                        </td>
                                    </tr>
                                    {txsOnDate.map(tx => <TransactionRow key={tx.id} tx={tx} categoryMap={fullCategoryMap} accountMap={accountMap} onEdit={handleEdit} onDelete={() => handleDelete(tx)} onRestore={onRestoreTransaction} onToggleReconciliation={onToggleReconciliation} onViewAttachment={setViewingAttachment} isSelected={selectedIds.has(tx.id)} onSelect={handleSelect} showRunningBalance={showRunningBalance} />)}
                                </React.Fragment>
                           ))}
                        </tbody>
                    </table>
                </div>
                 <div className="flex justify-between items-center mt-4 text-sm">
                    <div className="flex items-center gap-2">
                        <span>Showing {paginatedTransactions.length} of {totalCount}</span>
                        <select value={transactionsPerPage} onChange={e => handleTransactionsPerPageChange(Number(e.target.value))} className="border-gray-300 rounded-lg text-sm p-1">
                            <option value={10}>10</option>
                            <option value={20}>20</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                        </select>
                        <span>per page</span>
                    </div>
                    <div className="flex gap-1">
                        <button onClick={() => setCurrentPage(p => Math.max(1, p-1))} disabled={currentPage === 1} className="px-3 py-1 border rounded disabled:opacity-50">Prev</button>
                        <button onClick={() => setCurrentPage(p => p + 1)} disabled={currentPage * transactionsPerPage >= totalCount} className="px-3 py-1 border rounded disabled:opacity-50">Next</button>
                    </div>
                </div>
            </Card>

            {selectedIds.size > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-auto animate-fade-in z-20">
                    <div className="flex items-center gap-4 bg-white dark:bg-neutral-800 shadow-2xl rounded-lg p-3 border border-neutral-200 dark:border-neutral-700">
                        <span className="text-sm font-medium px-2">{selectedIds.size} selected</span>
                        <div className="flex items-center gap-2 border-l pl-4">
                             <select value={bulkMoveCategoryId} onChange={e => setBulkMoveCategoryId(e.target.value)} className="w-40 border-gray-300 rounded-lg text-sm p-1.5">
                                 <option value="">Move to...</option>
                                 {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                             </select>
                             <button onClick={() => setActionToConfirm({ type: 'bulk-move' })} disabled={!bulkMoveCategoryId} className="px-3 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-md disabled:opacity-50">Move</button>
                        </div>
                        <div className="flex items-center gap-2 border-l pl-4">
                            <button onClick={() => setActionToConfirm({ type: 'bulk-delete' })} className="px-3 py-1.5 text-sm font-medium text-red-600 rounded-md">Archive</button>
                        </div>
                        <button onClick={() => setSelectedIds(new Set())} className="p-1.5"><XIcon className="h-4 w-4"/></button>
                    </div>
                </div>
            )}
        </>
    );
};

export default Transactions;