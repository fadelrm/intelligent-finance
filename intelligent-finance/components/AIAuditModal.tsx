import React, { useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { AuditFinding, Transaction, Category } from '../types';
import { XIcon, SparklesIcon, ArrowRightIcon } from './common/icons';
import { useLocalization } from '../App';

interface AIAuditModalProps {
    isOpen: boolean;
    onClose: () => void;
    findings: AuditFinding[];
    transactions: Transaction[];
    categories: Category[];
    onApplyFixes: (fixes: { transactionId: string, newCategoryId: string }[]) => void;
}

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
};

export const AIAuditModal: React.FC<AIAuditModalProps> = ({ isOpen, onClose, findings, transactions, categories, onApplyFixes }) => {
    const { t } = useLocalization();
    const modalRef = useFocusTrap(isOpen);
    const [itemsToFix, setItemsToFix] = useState<Set<string>>(new Set(findings.map(f => f.transactionId)));

    const transactionMap = new Map(transactions.map(t => [t.id, t]));
    const categoryMap = new Map(categories.map(c => [c.id, c.name]));

    const handleToggleFix = (transactionId: string) => {
        const newSet = new Set(itemsToFix);
        if (newSet.has(transactionId)) {
            newSet.delete(transactionId);
        } else {
            newSet.add(transactionId);
        }
        setItemsToFix(newSet);
    };
    
    const handleApplySelected = () => {
        const fixes = findings
            .filter(f => itemsToFix.has(f.transactionId))
            .map(f => ({ transactionId: f.transactionId, newCategoryId: f.recommendedCategoryId }));
        if (fixes.length > 0) {
            onApplyFixes(fixes);
        }
    };
    
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-3xl flex flex-col max-h-[90vh]">
                <div className="p-6 flex justify-between items-center border-b dark:border-neutral-700">
                    <div className="flex items-center gap-2">
                        <SparklesIcon className="h-6 w-6 text-primary-500" />
                        <h3 className="text-xl font-semibold">{t('audit.title')}</h3>
                    </div>
                    <button onClick={onClose}><XIcon className="h-5 w-5"/></button>
                </div>

                <div className="flex-1 p-6 space-y-4 overflow-y-auto">
                    {findings.length === 0 ? (
                        <div className="text-center py-12">
                            <h4 className="font-semibold text-lg">{t('audit.noIssuesTitle')}</h4>
                            <p className="text-neutral-500 mt-2">{t('audit.noIssuesMessage')}</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <p className="text-sm text-neutral-600 dark:text-neutral-300">{t('audit.description', findings.length)}</p>
                            {findings.map(finding => {
                                const tx = transactionMap.get(finding.transactionId);
                                if (!tx) return null;
                                const isSelected = itemsToFix.has(finding.transactionId);
                                return (
                                    <div key={finding.transactionId} className={`p-4 border rounded-lg ${isSelected ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800' : 'bg-neutral-50 dark:bg-neutral-800/50 dark:border-neutral-700'}`}>
                                        <div className="flex items-start gap-4">
                                            <input type="checkbox" checked={isSelected} onChange={() => handleToggleFix(finding.transactionId)} className="mt-1 h-4 w-4 rounded" />
                                            <div className="flex-1">
                                                <p className="font-semibold text-sm">{finding.issue}</p>
                                                <p className="text-xs text-neutral-500 mt-1">{finding.reasoning}</p>

                                                <div className="mt-3 p-2 border-l-2 dark:border-neutral-600 text-xs space-y-1">
                                                    <p><strong>{t('audit.transaction')}:</strong> {tx.date} - {tx.description} ({formatCurrency(tx.amount)})</p>
                                                    <div className="flex items-center gap-2">
                                                        <p><strong>{t('audit.current')}:</strong> <span className="px-1.5 py-0.5 bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 rounded-full">{categoryMap.get(tx.categoryId) || 'N/A'}</span></p>
                                                        <ArrowRightIcon className="h-3 w-3 text-neutral-400"/>
                                                        <p><strong>{t('audit.suggested')}:</strong> <span className="px-1.5 py-0.5 bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 rounded-full">{categoryMap.get(finding.recommendedCategoryId) || 'N/A'}</span></p>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-between items-center">
                     <p className="text-sm text-neutral-500">{t('audit.selected', itemsToFix.size, findings.length)}</p>
                    <div className="flex gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">{t('common.cancel')}</button>
                        <button type="button" onClick={handleApplySelected} disabled={itemsToFix.size === 0} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md disabled:opacity-50">
                            {t('audit.applyBtn', itemsToFix.size)}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};