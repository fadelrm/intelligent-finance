import React from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { ExclamationCircleIcon } from './icons';

interface ConfirmationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    confirmButtonClass?: string;
    icon?: React.ReactNode;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    confirmButtonClass = 'bg-primary-600 hover:bg-primary-700',
    icon = <ExclamationCircleIcon className="h-6 w-6 text-red-600" aria-hidden="true" />,
}) => {
    const modalRef = useFocusTrap(isOpen);

    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        if (isOpen) {
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);


    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div ref={modalRef} className="bg-white dark:bg-neutral-900 rounded-2xl shadow-xl w-full max-w-md">
                <div className="p-6">
                    <div className="sm:flex sm:items-start">
                        <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-red-100 dark:bg-red-900/50 sm:mx-0 sm:h-10 sm:w-10">
                            {icon}
                        </div>
                        <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left">
                            <h3 className="text-lg leading-6 font-semibold text-neutral-900 dark:text-neutral-100" id="modal-title">
                                {title}
                            </h3>
                            <div className="mt-2">
                                <div className="text-sm text-neutral-600 dark:text-neutral-400">
                                    {message}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex flex-col sm:flex-row-reverse gap-2">
                    <button
                        type="button"
                        onClick={onConfirm}
                        className={`w-full sm:w-auto px-4 py-2 text-sm font-medium text-white rounded-lg ${confirmButtonClass}`}
                    >
                        {confirmText}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-600"
                    >
                        {cancelText}
                    </button>
                </div>
            </div>
        </div>
    );
};