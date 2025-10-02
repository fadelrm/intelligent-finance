import React from 'react';
import { ShieldExclamationIcon } from './common/icons';
import { useLocalization } from '../App';

interface BackupReminderModalProps {
    isOpen: boolean;
    onClose: () => void;
    onGoToSettings: () => void;
}

export const BackupReminderModal: React.FC<BackupReminderModalProps> = ({ isOpen, onClose, onGoToSettings }) => {
    const { t } = useLocalization();
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-900 rounded-2xl shadow-xl w-full max-w-md">
                <div className="p-8 text-center">
                    <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-primary-100 dark:bg-primary-900/50 sm:mx-0 sm:h-10 sm:w-10">
                        <ShieldExclamationIcon className="h-6 w-6 text-primary-600 dark:text-primary-400" aria-hidden="true" />
                    </div>
                    <h3 className="text-xl font-semibold mt-4">{t('backup.title')}</h3>
                    <p className="text-neutral-600 dark:text-neutral-400 mt-2 text-sm">
                        {t('backup.message')}
                    </p>
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex flex-col sm:flex-row-reverse gap-2">
                    <button
                        type="button"
                        onClick={onGoToSettings}
                        className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700"
                    >
                        {t('backup.backupNow')}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-600"
                    >
                        {t('backup.remindLater')}
                    </button>
                </div>
            </div>
        </div>
    );
};