import React, { useState, useMemo, useEffect, useRef } from 'react';
import { InventoryItem } from '../types';
import { Card } from './common/Card';
import { PlusCircleIcon, PencilIcon, TrashIcon, XIcon, InformationCircleIcon, WalletIcon, CubeIcon, ExclamationCircleIcon, EllipsisVerticalIcon } from './common/icons';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { v4 as uuidv4 } from 'uuid';
import { ConfirmationModal } from './common/ConfirmationModal';
import { InfoTooltip } from './common/InfoTooltip';

interface InventoryProps {
    inventoryItems: InventoryItem[];
    onAddItem: (newItem: Omit<InventoryItem, 'id'>) => void;
    onUpdateItem: (updatedItem: InventoryItem) => void;
    onRemoveItem: (id: string) => void;
}

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
};

// --- MODAL FOR ADD/EDIT ---
const InventoryItemModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (item: Omit<InventoryItem, 'id'> | InventoryItem) => void;
    itemToEdit: InventoryItem | null;
}> = ({ isOpen, onClose, onSave, itemToEdit }) => {
    const modalRef = useFocusTrap(isOpen);
    const isEditMode = !!itemToEdit;

    const getInitialState = () => {
        if (itemToEdit) return { ...itemToEdit };
        return {
            name: '',
            sku: '',
            quantityOnHand: 0,
            purchasePrice: 0,
            salePrice: 0
        };
    };

    const [formState, setFormState] = useState(getInitialState());

    useEffect(() => {
        if (isOpen) setFormState(getInitialState());
    }, [isOpen, itemToEdit]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        const isNumeric = ['quantityOnHand', 'purchasePrice', 'salePrice'].includes(name);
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
                        <h3 className="text-xl font-semibold">{isEditMode ? 'Edit Inventory Item' : 'Add Inventory Item'}</h3>
                        <button type="button" onClick={onClose} className="text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
                            <XIcon className="h-6 w-6" />
                        </button>
                    </div>
                    <div className="p-6 grid grid-cols-2 gap-x-4 gap-y-6">
                        <div className="col-span-2">
                            <label htmlFor="name" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Item Name</label>
                            <input id="name" type="text" name="name" value={formState.name} onChange={handleChange} className={inputClass} required />
                        </div>
                        <div>
                            <label htmlFor="sku" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">
                                SKU <span className="text-xs font-normal text-neutral-400">(Optional)</span>
                            </label>
                            <input id="sku" type="text" name="sku" value={formState.sku} onChange={handleChange} className={inputClass} />
                        </div>
                         <div>
                            <label htmlFor="quantityOnHand" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Quantity on Hand</label>
                            <input id="quantityOnHand" type="number" name="quantityOnHand" value={formState.quantityOnHand} onChange={handleChange} className={inputClass} />
                        </div>
                        <div>
                            <label htmlFor="purchasePrice" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Purchase Price</label>
                            <input id="purchasePrice" type="number" name="purchasePrice" value={formState.purchasePrice} onChange={handleChange} className={inputClass} />
                        </div>
                        <div>
                            <label htmlFor="salePrice" className="text-sm font-medium text-neutral-700 dark:text-neutral-300 block mb-1">Sale Price</label>
                            <input id="salePrice" type="number" name="salePrice" value={formState.salePrice} onChange={handleChange} className={inputClass} />
                        </div>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 flex justify-end gap-3 rounded-b-2xl">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-600">Cancel</button>
                        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500">Save Item</button>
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

// --- MAIN INVENTORY COMPONENT ---
const Inventory: React.FC<InventoryProps> = ({ inventoryItems, onAddItem, onUpdateItem, onRemoveItem }) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [itemToEdit, setItemToEdit] = useState<InventoryItem | null>(null);
    const [itemToRemove, setItemToRemove] = useState<InventoryItem | null>(null);

    const handleOpenModal = (item: InventoryItem | null = null) => {
        setItemToEdit(item);
        setIsModalOpen(true);
    };

    const handleSaveItem = (itemData: Omit<InventoryItem, 'id'> | InventoryItem) => {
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

    const { totalInventoryValue, totalItems, lowStockCount } = useMemo(() => {
        const totalValue = inventoryItems.reduce((sum, item) => sum + (item.quantityOnHand * item.purchasePrice), 0);
        const lowStock = inventoryItems.filter(item => item.quantityOnHand > 0 && item.quantityOnHand <= 10).length;
        return {
            totalInventoryValue: totalValue,
            totalItems: inventoryItems.length,
            lowStockCount: lowStock,
        };
    }, [inventoryItems]);
    
    const getStatus = (qty: number) => {
        if (qty <= 0) return <span className="px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200">Out of Stock</span>;
        if (qty <= 10) return <span className="px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-200">Low Stock</span>;
        return <span className="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200">In Stock</span>;
    };

    return (
        <>
            <InventoryItemModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSaveItem}
                itemToEdit={itemToEdit}
            />
            <ConfirmationModal
                isOpen={!!itemToRemove}
                onClose={() => setItemToRemove(null)}
                onConfirm={handleConfirmRemove}
                title={`Delete Item: ${itemToRemove?.name}`}
                message="Are you sure you want to delete this inventory item? This action cannot be undone."
                confirmText="Yes, Delete"
                confirmButtonClass="bg-red-600"
            />
            <div className="space-y-6">
                <div className="flex flex-wrap justify-between items-center gap-4">
                    <div className="flex items-center gap-2">
                        <h1 className="text-3xl font-bold">Inventory</h1>
                        <InfoTooltip text={
                            <div className="text-left space-y-2">
                                <p className="font-bold">How to manage your inventory:</p>
                                <p>
                                    <strong className="text-green-400">To ADD Stock (Purchase):</strong>
                                    <br />
                                    Create a <span className="font-semibold">Debit (Expense)</span> transaction, select the <span className="font-semibold">"Inventory"</span> category, then choose the item and quantity purchased.
                                </p>
                                <p>
                                    <strong className="text-red-400">To REDUCE Stock (Sale):</strong>
                                    <br />
                                    Create a <span className="font-semibold">Credit (Income)</span> transaction, then choose the item and quantity sold. The system will automatically record the <span className="font-semibold">Cost of Goods Sold (COGS)</span>.
                                </p>
                            </div>
                        } />
                    </div>
                    <button onClick={() => handleOpenModal()} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700">
                        <PlusCircleIcon className="h-5 w-5 mr-2" />
                        Add Inventory Item
                    </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <StatCard icon={<WalletIcon className="h-6 w-6 text-primary-500" />} title="Total Inventory Value" value={formatCurrency(totalInventoryValue)} />
                    <StatCard icon={<CubeIcon className="h-6 w-6 text-primary-500" />} title="Total Items" value={totalItems} />
                    <StatCard icon={<ExclamationCircleIcon className="h-6 w-6 text-yellow-500" />} title="Low Stock Items" value={lowStockCount} />
                </div>

                <Card>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr className="border-b dark:border-neutral-800">
                                    <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">SKU</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Name</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium uppercase text-neutral-500">Status</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Qty on Hand</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Purchase Price</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Sale Price</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500">Total Value</th>
                                    <th className="px-4 py-2 text-right text-xs font-medium uppercase text-neutral-500 w-16">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {inventoryItems.map(item => (
                                    <tr key={item.id} className="border-b dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50">
                                        <td className="px-4 py-3 text-sm font-mono text-neutral-500">{item.sku}</td>
                                        <td className="px-4 py-3 text-sm font-semibold">{item.name}</td>
                                        <td className="px-4 py-3 text-sm">{getStatus(item.quantityOnHand)}</td>
                                        <td className="px-4 py-3 text-sm text-right font-mono">{item.quantityOnHand}</td>
                                        <td className="px-4 py-3 text-sm text-right font-mono">{formatCurrency(item.purchasePrice)}</td>
                                        <td className="px-4 py-3 text-sm text-right font-mono">{formatCurrency(item.salePrice)}</td>
                                        <td className="px-4 py-3 text-sm text-right font-mono">{formatCurrency(item.quantityOnHand * item.purchasePrice)}</td>
                                        <td className="px-4 py-3 text-right">
                                            <ActionsMenu onEdit={() => handleOpenModal(item)} onRemove={() => setItemToRemove(item)} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {inventoryItems.length === 0 && (
                             <div className="text-center py-12">
                                <CubeIcon className="mx-auto h-12 w-12 text-neutral-400" />
                                <h3 className="mt-2 text-lg font-medium text-neutral-900 dark:text-neutral-100">No Inventory Items</h3>
                                <p className="mt-1 text-sm text-neutral-500">Get started by adding your first product or material.</p>
                                <div className="mt-6">
                                    <button onClick={() => handleOpenModal()} className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700">
                                        <PlusCircleIcon className="-ml-1 mr-2 h-5 w-5" />
                                        Add First Item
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

export default Inventory;