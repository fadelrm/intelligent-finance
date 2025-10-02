import React, { useState, useMemo } from 'react';
import { User, UserData, Business, BackupPrefs } from '../types';
import { Card } from './common/Card';
import { authService } from '../services/authService';
import { encrypt, decrypt } from '../services/cryptoService';
import { ConfirmationModal } from './common/ConfirmationModal';
import { useLocalization } from '../App';

interface DataManagementProps {
    user: User;
    userData: UserData;
    setUserData: (data: UserData | ((d: UserData) => UserData)) => void;
}

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

export const DataManagement: React.FC<DataManagementProps> = ({ user, userData, setUserData }) => {
    const { t } = useLocalization();
    const [pruneDate, setPruneDate] = useState('');
    const [exportPassword, setExportPassword] = useState('');
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importPassword, setImportPassword] = useState('');
    const [backupPrefs, setBackupPrefs] = useState<BackupPrefs>(() => authService.getBackupPrefs(user.id) || { frequency: 'monthly', lastBackup: null });
    const [actionToConfirm, setActionToConfirm] = useState<{ type: 'prune' | 'import' } | null>(null);

    const handleConfirmAction = () => {
        if (!actionToConfirm) return;
        
        if (actionToConfirm.type === 'prune') {
            setUserData((prevData: UserData) => {
                const newData = JSON.parse(JSON.stringify(prevData));
                Object.keys(newData.transactions).forEach(businessId => {
                    newData.transactions[businessId] = newData.transactions[businessId].filter(
                        (t: any) => new Date(t.date) >= new Date(pruneDate)
                    );
                });
                return newData;
            });
            alert(t('data.pruneSuccess'));
        } else if (actionToConfirm.type === 'import') {
            if (!importFile) return;
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    let fileContent = event.target?.result as string;
                    if (importFile.name.endsWith('.infin')) {
                        if (!importPassword) {
                            alert(t('data.importPasswordRequired'));
                            return;
                        }
                        fileContent = await decrypt(fileContent, importPassword);
                    }
                    const importedData = JSON.parse(fileContent);
                    if (importedData.businesses && importedData.transactions) {
                        setUserData(importedData);
                        alert(t('data.importSuccess'));
                    } else {
                        throw new Error(t('data.importInvalidFormat'));
                    }
                } catch (error: any) {
                    console.error("Import failed:", error);
                    alert(`${t('data.importFailed')}: ${error.message}`);
                }
            };
            reader.readAsText(importFile);
        }
        setActionToConfirm(null);
    };

    const handlePruneClick = () => {
        if (!pruneDate) { alert(t('data.pruneSelectDate')); return; }
        setActionToConfirm({ type: 'prune' });
    };

    const handleImportClick = () => {
        if (!importFile) { alert(t('data.importSelectFile')); return; }
        setActionToConfirm({ type: 'import' });
    };
    
    const handleExportData = async () => {
        try {
            let dataToExport = JSON.stringify(userData, null, 2);
            let fileExtension = 'json';

            if (exportPassword) {
                dataToExport = await encrypt(dataToExport, exportPassword);
                fileExtension = 'infin';
            }

            const blob = new Blob([dataToExport], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `infin_backup_${user.id}_${new Date().toISOString().split('T')[0]}.${fileExtension}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            const newPrefs = { ...backupPrefs, lastBackup: new Date().toISOString() };
            setBackupPrefs(newPrefs);
            authService.saveBackupPrefs(user.id, newPrefs);

        } catch (error) {
            console.error("Export failed:", error);
            alert(t('data.exportFailed'));
        }
    };

    const handleBackupPrefsChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newFrequency = e.target.value as BackupPrefs['frequency'];
        const newPrefs = { ...backupPrefs, frequency: newFrequency };
        setBackupPrefs(newPrefs);
        authService.saveBackupPrefs(user.id, newPrefs);
        alert(t('data.backupPrefsSaved'));
    };

    const inputClass = "mt-1 block w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm";
    
    return (
        <div className="space-y-6">
            <ConfirmationModal
                isOpen={!!actionToConfirm}
                onClose={() => setActionToConfirm(null)}
                onConfirm={handleConfirmAction}
                title={actionToConfirm?.type === 'prune' ? t('data.pruneConfirmTitle') : t('data.importConfirmTitle')}
                message={
                    actionToConfirm?.type === 'prune' 
                    ? t('data.pruneConfirmMessage', pruneDate)
                    : t('data.importConfirmMessage')
                }
                confirmText={actionToConfirm?.type === 'prune' ? t('data.pruneConfirmBtn') : t('data.importConfirmBtn')}
                confirmButtonClass="bg-red-600 hover:bg-red-700"
            />
            <Card>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="export-password" className="text-sm font-medium">{t('data.exportPasswordLabel')}</label>
                        <input id="export-password" type="password" value={exportPassword} onChange={e => setExportPassword(e.target.value)} className={inputClass} placeholder={t('data.exportPasswordPlaceholder')} />
                    </div>
                </div>
                 <div className="bg-neutral-50 dark:bg-neutral-800/50 px-6 py-3 flex justify-end">
                    <button onClick={handleExportData} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700">
                        {t('data.exportBtn')}
                    </button>
                </div>
            </Card>
            <Card>
                 <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="import-file" className="text-sm font-medium">{t('data.importFileLabel')}</label>
                        <input id="import-file" type="file" onChange={e => setImportFile(e.target.files ? e.target.files[0] : null)} className={`${inputClass} p-1.5`} accept=".json,.infin" />
                    </div>
                     <div>
                        <label htmlFor="import-password" className="text-sm font-medium">{t('data.importPasswordLabel')}</label>
                        <input id="import-password" type="password" value={importPassword} onChange={e => setImportPassword(e.target.value)} className={inputClass} placeholder={t('data.importPasswordPlaceholder')} />
                    </div>
                </div>
                 <div className="bg-neutral-50 dark:bg-neutral-800/50 px-6 py-3 flex justify-end">
                    <button onClick={handleImportClick} disabled={!importFile} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">
                        {t('data.importBtn')}
                    </button>
                </div>
            </Card>
            <Card>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="prune-date" className="text-sm font-medium">{t('data.pruneLabel')}</label>
                        <input id="prune-date" type="date" value={pruneDate} onChange={e => setPruneDate(e.target.value)} className={inputClass} />
                         <p className="text-xs text-neutral-500 mt-1">{t('data.pruneDescription')}</p>
                    </div>
                </div>
                <div className="bg-neutral-50 dark:bg-neutral-800/50 px-6 py-3 flex justify-end">
                    <button onClick={handlePruneClick} disabled={!pruneDate} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">
                        {t('data.pruneBtn')}
                    </button>
                </div>
            </Card>
            <Card>
                 <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="backup-frequency" className="text-sm font-medium">{t('data.backupLabel')}</label>
                        <select id="backup-frequency" value={backupPrefs.frequency} onChange={handleBackupPrefsChange} className={inputClass}>
                            <option value="daily">{t('data.daily')}</option>
                            <option value="weekly">{t('data.weekly')}</option>
                            <option value="monthly">{t('data.monthly')}</option>
                            <option value="never">{t('data.never')}</option>
                        </select>
                    </div>
                    <p className="text-xs text-neutral-500">{t('data.lastBackup')}: {backupPrefs.lastBackup ? new Date(backupPrefs.lastBackup).toLocaleString() : t('data.never')}</p>
                </div>
            </Card>
        </div>
    );
};