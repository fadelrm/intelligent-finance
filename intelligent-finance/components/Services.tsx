import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ServiceItem } from '../types';
import { Card } from './common/Card';
import { PlusCircleIcon, PencilIcon, TrashIcon, InformationCircleIcon, ClipboardDocumentListIcon, EllipsisVerticalIcon, ScaleIcon, XIcon } from './common/icons';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { ConfirmationModal } from './common/ConfirmationModal';
import { InfoTooltip } from './common/InfoTooltip';

interface ServicesProps {
    serviceItems: ServiceItem[];
    onAddItem: (newItem: Omit<ServiceItem, 'id'>) => void;
    onUpdateItem: (updatedItem: ServiceItem) => void;
    onRemoveItem: (id: string) => void;
}

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
};

const ServiceItemModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (item: Omit<ServiceItem, 'id'> | ServiceItem) => void;
    itemToEdit: ServiceItem | null;
}> = ({ isOpen, onClose, onSave, itemToEdit }) => {
    const modalRef = useFocusTrap(isOpen);
    const isEditMode = !!itemToEdit;

    const getInitialState = () => {
        if (itemToEdit) return { ...itemToEdit };
        return {
            name: '',
            sku: '',
            defaultPrice: 0,
            description: ''
        };
    };

    const [formState, setFormState] = useState(getInitialState());

    useEffect(() => {
        if (isOpen) setFormState(getInitialState());
    }, [isOpen, itemToEdit]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        const isNumeric = ['defaultPrice'].includes(name);
        setFormState(p => ({ ...p, [name]: isNumeric ? parseFloat(value) || 0 : value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(formState);
    };

    if (!isOpen) return null;
    const inputClass = "w-full bg-neutral-50 dark:bg-neutral-700/50 border border-neutral-300 dark:border-neutral-600 rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500";
    
    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-2xl shadow-xl w-full max-w-lg">
                <form onSubmit={handleSubmit}>
                     <div className="p-6 flex justify-between items-center border-b border-neutral-200 dark:border-neutral-700">
                        <h3 className="text-xl font-semibold">{isEditMode ? 'Edit Service Item' : 'Add Service Item'}</h3>
                        <button type="button" onClick={onClose} className="text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
                            <XIcon className="h-6 w-6" />
                        </button>
                    </div>
                    <div className="p-6 grid grid-cols-2 gap-x-4 gap-y-6">
                         <div className="col-span-2">
                            <label htmlFor="name" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Service Name</label>
                            <input id="name" type="text" name="name" value={formState.name} onChange={handleChange} className={inputClass} required />
                        </div>
                        <div>
                            <label htmlFor="sku" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">
                                SKU / Code <span className="text-xs font-normal text-neutral-400">(Optional)</span>
                            </label>
                            <input id="sku" type="text" name="sku" value={formState.sku} onChange={handleChange} className={inputClass} />
                        </div>
                        <div>
                            <label htmlFor="defaultPrice" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Default Price</label>
                            <input id="defaultPrice" type="number" name="defaultPrice" value={formState.defaultPrice} onChange={handleChange} className={inputClass} />
                        </div>
                        <div className="col-span-2">
                            <label htmlFor="description" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">
                                Description <span className="text-xs font-normal text-neutral-400">(Optional)</span>
                            </label>
                            <textarea id="description" name="description" value={formState.description || ''} onChange={handleChange} rows={3} className={inputClass} />
                        </div>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex justify-end gap-3 rounded-b-2xl">
                         <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-600">Cancel</button>
                        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500">Save Service</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const StatCard: React.FC<{ icon: React.ReactNode; title: string; value: string | number; }> = ({ icon, title, value }) => (
    <div className="bg-white dark:bg-neutral-900 p-4 rounded-xl shadow-sm border border-neutral-200 dark:border-neutral-800 flex items-center">
        <div className="p-3 bg-neutral-100 dark:bg-neutral-800 rounded-lg mr-4">
            {icon}
        </div>
        <div>
            <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">{title}</p>
            <p className="text-xl font-bold text-neutral-800 dark:text-neutral-100">{value}</p>
        </div>
    </div>
);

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

const Services: React.FC<ServicesProps> = ({ serviceItems, onAddItem, onUpdateItem, onRemoveItem }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [itemToEdit, setItemToEdit] = useState<ServiceItem | null>(null);
    const [itemToRemove, setItemToRemove] = useState<ServiceItem | null>(null);

    const handleOpenModal = (item: ServiceItem | null = null) => {
        setItemToEdit(item);
        setIsModalOpen(true);
    };

    const handleSaveItem = (itemData: Omit<ServiceItem, 'id'> | ServiceItem) => {
        if ('id' in itemData) {
            onUpdateItem(itemData);
        } else {
            onAddItem(itemData);
        }
        setIsModalOpen(false);
    };

    const handleConfirmRemove = () => {
        if (itemToRemove) {
            onRemoveItem(itemToRemove.id);
            setItemToRemove(null);
        }
    };
    
    const { totalServices, averagePrice } = useMemo(() => {
        const total = serviceItems.length;
        const avg = total > 0 ? serviceItems.reduce((sum, item) => sum + item.defaultPrice, 0) / total : 0;
        return {
            totalServices: total,
            averagePrice: avg,
        };
    }, [serviceItems]);


    return (
        <>
            <ServiceItemModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSaveItem}
                itemToEdit={itemToEdit}
            />
            <ConfirmationModal
                isOpen={!!itemToRemove}
                onClose={() => setItemToRemove(null)}
                onConfirm={handleConfirmRemove}
                title={`Delete Service: ${itemToRemove?.name}`}
                message="Are you sure you want to delete this service? This may affect past transactions."
                confirmText="Yes, Delete"
                confirmButtonClass="bg-red-600"
            />
            <div className="space-y-6">
                <div className="flex flex-wrap justify-between items-center gap-4">
                     <div className="flex items-center gap-2">
                        <h1 className="text-3xl font-bold">Services</h1>
                        <InfoTooltip text={
                            <div className="text-left space-y-2">
                                <p className="font-bold">How to use your Service Catalog:</p>
                                <p>
                                    When creating a <strong className="text-green-400">Credit (Income)</strong> transaction, select from the "Service Item" dropdown.
                                </p>
                                <p>
                                    The transaction description and price will be auto-filled to speed up entry and keep data consistent.
                                </p>
                            </div>
                        } />
                    </div>
                    <button onClick={() => handleOpenModal()} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700">
                        <PlusCircleIcon className="h-5 w-5 mr-2" />
                        Add Service Item
                    </button>
                </div>
                
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <StatCard icon={<ClipboardDocumentListIcon className="h-6 w-6 text-primary-500" />} title="Total Services Offered" value={totalServices} />
                    <StatCard icon={<ScaleIcon className="h-6 w-6 text-primary-500" />} title="Average Service Price" value={formatCurrency(averagePrice)} />
                </div>

                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr className="border-b dark:border-neutral-800">
                                    <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">SKU</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Name</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Default Price</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Description</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500 w-16">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {serviceItems.map(item => (
                                    <tr key={item.id} className="border-b dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                                        <td className="px-4 py-3 text-sm font-mono text-neutral-500">{item.sku}</td>
                                        <td className="px-4 py-3 text-sm font-semibold">{item.name}</td>
                                        <td className="px-4 py-3 text-sm text-right font-mono">{formatCurrency(item.defaultPrice)}</td>
                                        <td className="px-4 py-3 text-sm text-neutral-600 truncate max-w-xs">{item.description}</td>
                                        <td className="px-4 py-3 text-right">
                                            <ActionsMenu onEdit={() => handleOpenModal(item)} onRemove={() => setItemToRemove(item)} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {serviceItems.length === 0 && (
                            <div className="text-center py-12">
                                <ClipboardDocumentListIcon className="mx-auto h-12 w-12 text-neutral-400" />
                                <h3 className="mt-2 text-lg font-medium text-neutral-900 dark:text-neutral-100">No Services Defined</h3>
                                <p className="mt-1 text-sm text-neutral-500">Create service items to quickly add them to transactions.</p>
                                <div className="mt-6">
                                    <button onClick={() => handleOpenModal()} className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700">
                                        <PlusCircleIcon className="-ml-1 mr-2 h-5 w-5" />
                                        Add First Service
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </Card>
            </div>
        </>
    );
};

export default Services;