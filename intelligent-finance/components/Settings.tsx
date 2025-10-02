import React, { useState, useEffect, useMemo } from 'react';
import { User, Business, Category, Account, TaxConfig, AccountType, PdfSettings, UserData, AccessibilitySettings, ClassificationRule, FixedAsset, AIProvider, AIModel } from '../types';
import { Card } from './common/Card';
import { PencilIcon, TrashIcon, PlusCircleIcon, CheckCircleIcon, XIcon, UserCircleIcon, KeyIcon, BuildingStorefrontIcon, WalletIcon, DocumentTextIcon, ShieldExclamationIcon, AdjustmentsHorizontalIcon, InformationCircleIcon } from './common/icons';
import { DataManagement } from './DataManagement';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { ConfirmationModal } from './common/ConfirmationModal';
import { v4 as uuidv4 } from 'uuid';
import { InfoTooltip } from './common/InfoTooltip';
import { useLocalization } from '../App';
import { getAvailableModels } from '../services/aiService';
import { useToast } from './common/Toast';


// --- PROPS INTERFACE ---
interface SettingsProps {
    user: User;
    userData: UserData;
    setUserData: (data: UserData | ((d: UserData) => UserData)) => void;
    businesses: Business[];
    onAddBusiness: (name: string, businessType: 'service' | 'retail') => void;
    onUpdateBusiness: (id: string, updates: Partial<Business>) => void;
    onRemoveBusiness: (id: string) => void;
    categories: Category[];
    onAddCategory: (data: Omit<Category, 'id'>) => void;
    onUpdateCategory: (id: string, data: Partial<Omit<Category, 'id'>>) => void;
    onRemoveCategory: (id: string) => void;
    accounts: Account[];
    onAddAccount: (name: string) => void;
    onUpdateAccount: (id: string, name: string) => void;
    onRemoveAccount: (id: string) => void;
    taxConfig: TaxConfig;
    onUpdateTaxConfig: (config: TaxConfig) => void;
    onUpdateUser: (updateData: Partial<User> & { currentPassword?: string; newPassword?: string }) => Promise<void>;
    accessibilitySettings: AccessibilitySettings;
    onUpdateAccessibilitySettings: (settings: AccessibilitySettings) => void;
    classificationRules: ClassificationRule[];
    onAddRule: (newRuleData: Omit<ClassificationRule, 'id'>) => void;
    onUpdateRule: (updatedRule: ClassificationRule) => void;
    onRemoveRule: (id: string) => void;
    fixedAssets: FixedAsset[];
    onAddFixedAsset: (newAssetData: Omit<FixedAsset, 'id'>) => void;
    onUpdateFixedAsset: (updatedAsset: FixedAsset) => void;
    onRemoveFixedAsset: (id: string) => void;
}

// Reusable Editable List Item
const EditableListItem: React.FC<{
    item: { id: string, name: string };
    onSave: (id: string, name: string) => void;
    onRemove: (id: string) => void;
}> = ({ item, onSave, onRemove }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [name, setName] = useState(item.name);
    const { t } = useLocalization();

    const handleSave = () => { if (name.trim()) { onSave(item.id, name.trim()); setIsEditing(false); } };
    const handleCancel = () => { setName(item.name); setIsEditing(false); };

    return (
        <li className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg">
            {isEditing ? ( <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="flex-grow bg-white dark:bg-neutral-700 border rounded-md py-1 px-2 text-sm" autoFocus /> ) : ( <span className="text-sm">{item.name}</span> )}
            <div className="flex items-center space-x-2 ml-4">
                {isEditing ? (
                    <>
                        <button onClick={handleSave} aria-label={t('settings.aria.saveChanges', item.name)} className="p-1 text-green-500"><CheckCircleIcon className="h-5 w-5" /></button>
                        <button onClick={handleCancel} aria-label={t('settings.aria.cancelEditing')} className="p-1 text-red-500"><XIcon className="h-5 w-5" /></button>
                    </>
                ) : (
                    <>
                        <button onClick={() => setIsEditing(true)} aria-label={t('settings.aria.edit', item.name)} className="p-1 text-neutral-500"><PencilIcon className="h-4 w-4" /></button>
                        <button onClick={() => onRemove(item.id)} aria-label={t('settings.aria.remove', item.name)} className="p-1 text-neutral-500"><TrashIcon className="h-4 w-4" /></button>
                    </>
                )}
            </div>
        </li>
    );
};




// Main Settings Component
const Settings: React.FC<SettingsProps> = (props) => {
    const [activeTab, setActiveTab] = useState('profile');
    const { t } = useLocalization();
    const { addToast } = useToast();

    const groupedTabs = useMemo(() => [
        { type: 'header' as const, label: t('settings.nav.general') },
        { type: 'tab' as const, id: 'profile', label: t('settings.nav.profile'), icon: UserCircleIcon, description: t('settings.nav.profile_desc') },
        { type: 'tab' as const, id: 'apiKeys', label: t('settings.nav.apiKeys'), icon: KeyIcon, description: t('settings.nav.apiKeys_desc') },
        { type: 'tab' as const, id: 'accessibility', label: t('settings.nav.accessibility'), icon: AdjustmentsHorizontalIcon, description: t('settings.nav.accessibility_desc') },
        
        { type: 'header' as const, label: t('settings.nav.business') },
        { type: 'tab' as const, id: 'businesses', label: t('settings.nav.businesses'), icon: BuildingStorefrontIcon, description: t('settings.nav.businesses_desc') },
        { type: 'tab' as const, id: 'accounts', label: t('settings.nav.accounts'), icon: WalletIcon, description: t('settings.nav.accounts_desc') },
        { type: 'tab' as const, id: 'categories', label: t('settings.nav.categories'), icon: PencilIcon, description: t('settings.nav.categories_desc') },
        { type: 'tab' as const, id: 'fixedAssets', label: t('settings.nav.fixedAssets'), icon: BuildingStorefrontIcon, description: t('settings.nav.fixedAssets_desc') },
        { type: 'tab' as const, id: 'rules', label: t('settings.nav.rules'), icon: KeyIcon, description: t('settings.nav.rules_desc') },
        { type: 'tab' as const, id: 'tax', label: t('settings.nav.tax'), icon: KeyIcon, description: t('settings.nav.tax_desc') },
    
        { type: 'header' as const, label: t('settings.nav.application') },
        { type: 'tab' as const, id: 'data', label: t('settings.nav.data'), icon: ShieldExclamationIcon, description: t('settings.nav.data_desc') },
    ], [t]);


    const handleUpdateAISettings = (keys: { geminiApiKey: string; openrouterApiKey: string; aiProvider: AIProvider; aiModel: string }) => {
        props.setUserData(d => ({
            ...d, 
            geminiApiKey: keys.geminiApiKey,
            openrouterApiKey: keys.openrouterApiKey,
            aiProvider: keys.aiProvider,
            aiModel: keys.aiModel
        }));
        addToast({
            type: 'success',
            title: 'AI settings saved successfully!',
        });
    };

    const renderContent = () => {
        switch (activeTab) {
            case 'profile': return <ProfileSettings user={props.user} onUpdateUser={props.onUpdateUser} />;
            case 'businesses': return <BusinessSettings businesses={props.businesses} onAddBusiness={props.onAddBusiness} onUpdateBusiness={props.onUpdateBusiness} onRemoveBusiness={props.onRemoveBusiness} />;
            case 'categories': return <CategorySettings categories={props.categories} onAddCategory={props.onAddCategory} onUpdateCategory={props.onUpdateCategory} onRemoveCategory={props.onRemoveCategory} />;
            case 'accounts': return <AccountSettings accounts={props.accounts} onAddAccount={props.onAddAccount} onUpdateAccount={props.onUpdateAccount} onRemoveAccount={props.onRemoveAccount} />;
            case 'fixedAssets': return <FixedAssetSettings fixedAssets={props.fixedAssets} categories={props.categories} onAddFixedAsset={props.onAddFixedAsset} onUpdateFixedAsset={props.onUpdateFixedAsset} onRemoveFixedAsset={props.onRemoveFixedAsset} />;
            case 'rules': return <TransactionRulesSettings classificationRules={props.classificationRules} categories={props.categories} onAddRule={props.onAddRule} onUpdateRule={props.onUpdateRule} onRemoveRule={props.onRemoveRule} />;
            case 'tax': return <TaxSettings taxConfig={props.taxConfig} onUpdateTaxConfig={props.onUpdateTaxConfig} />;
            case 'apiKeys': return <ApiKeysSettings 
                geminiApiKey={props.userData.geminiApiKey || ''} 
                openrouterApiKey={props.userData.openrouterApiKey || ''}
                aiProvider={props.userData.aiProvider || 'gemini'}
                aiModel={props.userData.aiModel || 'gemini-2.5-flash'}
                onSave={handleUpdateAISettings} 
            />;
            case 'data': return <DataManagement user={props.user} userData={props.userData} setUserData={props.setUserData} />;
            case 'accessibility': return <AccessibilitySettings settings={props.accessibilitySettings} onSave={props.onUpdateAccessibilitySettings} />;
            default: return null;
        }
    };
    
    const activeTabInfo = groupedTabs.find(t => t.type === 'tab' && t.id === activeTab);

    return (
        <div className="lg:grid lg:grid-cols-12 lg:gap-8">
            <aside className="lg:col-span-3">
                <nav className="space-y-1" aria-label="Settings Navigation">
                    {groupedTabs.map((item, index) => {
                        if (item.type === 'header') {
                            return <h3 key={index} className={`px-4 pt-6 pb-2 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 ${index > 0 ? 'mt-4' : ''}`}>{item.label}</h3>
                        }
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                             <button key={item.id} onClick={() => setActiveTab(item.id)} role="tab" aria-selected={isActive}
                                className={`flex items-center w-full px-4 py-2.5 text-sm font-medium rounded-lg text-left transition-colors ${isActive ? 'bg-primary-600 text-white shadow-md' : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}>
                                <Icon className="h-5 w-5 mr-3" aria-hidden="true"/>{item.label}
                            </button>
                        )
                    })}
                </nav>
            </aside>
            <div className="lg:col-span-9 mt-6 lg:mt-0" role="tabpanel">
                {activeTabInfo && (
                    <div className="mb-6">
                        <h1 className="text-3xl font-bold text-neutral-900 dark:text-neutral-50">{activeTabInfo.label}</h1>
                        <p className="mt-1 text-neutral-500 dark:text-neutral-400">{activeTabInfo.description}</p>
                    </div>
                )}
                <div className="space-y-6">
                     {renderContent()}
                </div>
            </div>
        </div>
    );
};

// --- Sub-components for each settings section ---
const ProfileSettings: React.FC<Pick<SettingsProps, 'user' | 'onUpdateUser'>> = ({ user, onUpdateUser }) => {
    const { t } = useLocalization();
    const [name, setName] = useState(user.name || '');
    const [email, setEmail] = useState(user.email);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');

    const handleProfileUpdate = async () => {
        await onUpdateUser({ name, email });
    };

    const handlePasswordChange = async () => {
        if (!currentPassword || !newPassword) {
            alert(t('settings.profile.passwordValidation'));
            return;
        }
        await onUpdateUser({ currentPassword, newPassword });
        setCurrentPassword('');
        setNewPassword('');
    };
    
    const inputClass = "w-full bg-neutral-50 dark:bg-neutral-700/50 border border-neutral-300 dark:border-neutral-600 rounded-lg py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500";

    return (
        <div className="space-y-6">
            <Card>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="text-sm font-medium">{t('settings.profile.fullName')}</label>
                        <input type="text" value={name} onChange={e => setName(e.target.value)} className={`mt-1 ${inputClass}`} />
                    </div>
                    <div>
                        <label className="text-sm font-medium">{t('settings.profile.email')}</label>
                        <input type="email" value={email} onChange={e => setEmail(e.target.value)} className={`mt-1 ${inputClass}`} />
                    </div>
                </div>
                <div className="bg-neutral-50 dark:bg-neutral-800/50 px-6 py-3 flex justify-end">
                    <button onClick={handleProfileUpdate} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg">{t('settings.profile.saveProfile')}</button>
                </div>
            </Card>
            <Card>
                 <div className="p-6 space-y-4">
                    <div>
                        <label className="text-sm font-medium">{t('settings.profile.currentPassword')}</label>
                        <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className={`mt-1 ${inputClass}`} />
                    </div>
                    <div>
                        <label className="text-sm font-medium">{t('settings.profile.newPassword')}</label>
                        <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={`mt-1 ${inputClass}`} />
                    </div>
                </div>
                 <div className="bg-neutral-50 dark:bg-neutral-800/50 px-6 py-3 flex justify-end">
                    <button onClick={handlePasswordChange} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg">{t('settings.profile.changePassword')}</button>
                </div>
            </Card>
        </div>
    );
};

const BusinessModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (id: string, updates: Partial<Business>) => void;
    businessToEdit: Business | null;
}> = ({ isOpen, onClose, onSave, businessToEdit }) => {
    const { t } = useLocalization();
    const modalRef = useFocusTrap(isOpen);
    const [name, setName] = useState('');

    useEffect(() => {
        if (isOpen && businessToEdit) {
            setName(businessToEdit.name);
        }
    }, [isOpen, businessToEdit]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (businessToEdit && name.trim()) {
            onSave(businessToEdit.id, { name: name.trim() });
        }
    };

    if (!isOpen || !businessToEdit) return null;
    const inputClass = "w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm";

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-md">
                <form onSubmit={handleSubmit}>
                    <div className="p-6 border-b dark:border-neutral-700">
                        <h3 className="text-xl font-semibold">{t('settings.businesses.editTitle')}</h3>
                    </div>
                    <div className="p-6 space-y-4">
                        <div>
                            <label className="text-sm font-medium">{t('settings.businesses.nameLabel')}</label>
                            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={`mt-1 ${inputClass}`} required autoFocus />
                        </div>
                        <div>
                            <label className="text-sm font-medium flex items-center gap-1">
                                {t('settings.businesses.typeLabel')}
                                <InfoTooltip text={t('settings.businesses.typeTooltip')} />
                            </label>
                            <p className={`mt-1 ${inputClass} capitalize bg-neutral-100 dark:bg-neutral-700/50 cursor-not-allowed`}>{businessToEdit.businessType}</p>
                        </div>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">{t('common.cancel')}</button>
                        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">{t('common.saveChanges')}</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const BusinessSettings: React.FC<Pick<SettingsProps, 'businesses' | 'onAddBusiness' | 'onUpdateBusiness' | 'onRemoveBusiness'>> = ({ businesses, onAddBusiness, onUpdateBusiness, onRemoveBusiness }) => {
    const { t } = useLocalization();
    const [newBusinessName, setNewBusinessName] = useState('');
    const [businessType, setBusinessType] = useState<'service' | 'retail'>('service');
    const [businessToRemove, setBusinessToRemove] = useState<Business | null>(null);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [businessToEdit, setBusinessToEdit] = useState<Business | null>(null);

    const handleAdd = () => { if (newBusinessName.trim()) { onAddBusiness(newBusinessName.trim(), businessType); setNewBusinessName(''); } };
    
    const handleConfirmRemove = () => {
        if (businessToRemove) {
            onRemoveBusiness(businessToRemove.id);
            setBusinessToRemove(null);
        }
    };
    
    const handleOpenEditModal = (business: Business) => {
        setBusinessToEdit(business);
        setIsEditModalOpen(true);
    };

    const handleSaveChanges = (id: string, updates: Partial<Business>) => {
        onUpdateBusiness(id, updates);
        setIsEditModalOpen(false);
    };

    return (
        <>
            <ConfirmationModal
                isOpen={!!businessToRemove}
                onClose={() => setBusinessToRemove(null)}
                onConfirm={handleConfirmRemove}
                title={t('settings.businesses.deleteTitle', businessToRemove?.name || '')}
                message={t('settings.businesses.deleteMessage')}
                confirmText={t('settings.businesses.deleteConfirm')}
                confirmButtonClass="bg-red-600 hover:bg-red-700"
            />
             <BusinessModal 
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                onSave={handleSaveChanges}
                businessToEdit={businessToEdit}
            />
            <Card>
                <div className="p-6">
                    <ul className="space-y-2 mb-4">
                        {businesses.map(b => (
                            <li key={b.id} className="p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg flex items-center justify-between">
                                <div>
                                    <span className="text-sm font-medium">{b.name}</span>
                                    <span className="ml-2 text-xs capitalize bg-neutral-200 dark:bg-neutral-700 px-2 py-0.5 rounded-full">{b.businessType}</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <button onClick={() => handleOpenEditModal(b)} aria-label={t('settings.aria.edit', b.name)} className="p-1 text-neutral-500"><PencilIcon className="h-4 w-4" /></button>
                                    <button onClick={() => setBusinessToRemove(b)} aria-label={t('settings.aria.remove', b.name)} className="p-1 text-neutral-500"><TrashIcon className="h-4 w-4" /></button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            </Card>
            <Card>
                <div className="p-6 space-y-4">
                    <h4 className="font-semibold text-md">{t('settings.businesses.addNewTitle')}</h4>
                    <div>
                        <label className="text-sm font-medium">{t('settings.businesses.nameLabel')}</label>
                        <input type="text" value={newBusinessName} onChange={e => setNewBusinessName(e.target.value)} placeholder={t('settings.businesses.namePlaceholder')} className="mt-1 w-full border-gray-300 rounded-md" />
                    </div>
                    <div>
                        <label className="text-sm font-medium">{t('settings.businesses.typeLabel')}</label>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <button onClick={() => setBusinessType('service')} className={`p-4 border rounded-lg text-left ${businessType === 'service' ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/50' : 'dark:border-neutral-700'}`}>
                                <p className="font-semibold">{t('settings.businesses.serviceType')}</p>
                                <p className="text-xs text-neutral-500">{t('settings.businesses.serviceTypeDesc')}</p>
                            </button>
                            <button onClick={() => setBusinessType('retail')} className={`p-4 border rounded-lg text-left ${businessType === 'retail' ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/50' : 'dark:border-neutral-700'}`}>
                                <p className="font-semibold">{t('settings.businesses.retailType')}</p>
                                <p className="text-xs text-neutral-500">{t('settings.businesses.retailTypeDesc')}</p>
                            </button>
                        </div>
                    </div>
                    <div className="flex justify-end">
                        <button onClick={handleAdd} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700">
                            <PlusCircleIcon className="h-5 w-5 mr-2"/>
                            {t('settings.businesses.addBtn')}
                        </button>
                    </div>
                </div>
            </Card>
        </>
    );
};

const CategoryModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: Omit<Category, 'id'> | Category) => void;
    categoryToEdit: Omit<Category, 'id'> | Category | null;
}> = ({ isOpen, onClose, onSave, categoryToEdit }) => {
    const { t } = useLocalization();
    const modalRef = useFocusTrap(isOpen);
    const isEditMode = categoryToEdit && 'id' in categoryToEdit;
    
    const getInitialState = () => {
        if (categoryToEdit) return { ...categoryToEdit };
        return {
            name: '',
            type: AccountType.Expense,
            classification: 'current',
            cashFlowActivity: 'operating'
        };
    };

    const [formState, setFormState] = useState(getInitialState());

    useEffect(() => {
        if(isOpen) setFormState(getInitialState());
    }, [isOpen, categoryToEdit]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormState(p => ({ ...p, [name]: value }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const categoryData = {
            ...formState,
            type: formState.type as AccountType,
            classification: formState.classification as 'current' | 'non-current' | undefined,
            cashFlowActivity: formState.cashFlowActivity as 'operating' | 'investing' | 'financing' | undefined,
        };
        onSave(categoryData);
    };

    if (!isOpen) return null;
    const inputClass = "w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm";
    const showClassification = formState.type === AccountType.Asset || formState.type === AccountType.Liability;
    const showCashFlow = formState.type === AccountType.Asset || formState.type === AccountType.Liability || formState.type === AccountType.Equity;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-md">
                <form onSubmit={handleSubmit}>
                    <div className="p-6 border-b dark:border-neutral-700">
                        <h3 className="text-xl font-semibold">{isEditMode ? t('settings.categories.editTitle') : t('settings.categories.addTitle')}</h3>
                    </div>
                    <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                        <div>
                            <label className="text-sm font-medium">{t('settings.categories.nameLabel')}</label>
                            <input type="text" name="name" value={formState.name} onChange={handleChange} className={`mt-1 ${inputClass}`} required />
                        </div>
                        <div>
                            <label className="text-sm font-medium flex items-center gap-1">
                                {t('settings.categories.typeLabel')}
                                <InfoTooltip text={t('settings.categories.typeTooltip')} />
                            </label>
                            <select name="type" value={formState.type} onChange={handleChange} className={`mt-1 ${inputClass}`}>
                                {(Object.values(AccountType) as string[]).map((type) => <option key={type} value={type}>{t(`accountType.${type}`)}</option>)}
                            </select>
                        </div>
                        {showClassification && (
                             <div>
                                <label className="text-sm font-medium flex items-center gap-1">
                                    {t('settings.categories.classificationLabel')}
                                    <InfoTooltip text={t('settings.categories.classificationTooltip')} />
                                </label>
                                <select name="classification" value={formState.classification || 'current'} onChange={handleChange} className={`mt-1 ${inputClass}`}>
                                    <option value="current">{t('settings.categories.current')}</option>
                                    <option value="non-current">{t('settings.categories.nonCurrent')}</option>
                                </select>
                            </div>
                        )}
                        {showCashFlow && (
                             <div>
                                <label className="text-sm font-medium flex items-center gap-1">
                                    {t('settings.categories.cashFlowLabel')}
                                    <InfoTooltip text={t('settings.categories.cashFlowTooltip')}/>
                                </label>
                                <select name="cashFlowActivity" value={formState.cashFlowActivity || 'operating'} onChange={handleChange} className={`mt-1 ${inputClass}`}>
                                    <option value="operating">{t('settings.categories.operating')}</option>
                                    <option value="investing">{t('settings.categories.investing')}</option>
                                    <option value="financing">{t('settings.categories.financing')}</option>
                                </select>
                            </div>
                        )}
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">{t('common.cancel')}</button>
                        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">{t('common.save')}</button>
                    </div>
                </form>
            </div>
        </div>
    );
};


const CategorySettings: React.FC<Pick<SettingsProps, 'categories' | 'onAddCategory' | 'onUpdateCategory' | 'onRemoveCategory'>> = ({ categories, onAddCategory, onUpdateCategory, onRemoveCategory }) => {
    const { t } = useLocalization();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [categoryToEdit, setCategoryToEdit] = useState<Category | null>(null);
    const [categoryToRemove, setCategoryToRemove] = useState<Category | null>(null);
    
    const handleOpenModal = (category: Category | null) => {
        setCategoryToEdit(category);
        setIsModalOpen(true);
    };

    const handleSaveCategory = (data: Omit<Category, 'id'> | Category) => {
        if ('id' in data && data.id) {
            const { id, ...updateData } = data;
            onUpdateCategory(id, updateData);
        } else {
            onAddCategory(data as Omit<Category, 'id'>);
        }
        setIsModalOpen(false);
    };
    
    const handleConfirmRemove = () => {
        if (categoryToRemove) {
            onRemoveCategory(categoryToRemove.id);
            setCategoryToRemove(null);
        }
    };

    return (
        <>
            <CategoryModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSaveCategory}
                categoryToEdit={categoryToEdit}
            />
            <ConfirmationModal
                isOpen={!!categoryToRemove}
                onClose={() => setCategoryToRemove(null)}
                onConfirm={handleConfirmRemove}
                title={t('settings.categories.deleteTitle', categoryToRemove?.name || '')}
                message={t('settings.categories.deleteMessage')}
                confirmText={t('common.delete')}
                confirmButtonClass="bg-red-600 hover:bg-red-700"
            />
            <Card>
                <div className="flex justify-between items-center mb-4 p-6">
                    <button onClick={() => handleOpenModal(null)} className="flex items-center px-3 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
                        <PlusCircleIcon className="h-5 w-5 mr-2" />
                        {t('settings.categories.addBtn')}
                    </button>
                </div>
                 <ul className="space-y-2 px-6 pb-6">
                    {categories.filter(c => c.id !== 'uncategorized').map(c => (
                        <li key={c.id} className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg">
                            <div>
                                <span className="text-sm font-medium">{c.name}</span>
                                <div className="text-xs text-neutral-500 space-x-2">
                                    <span>{t('settings.categories.typeLabel')}: {t(`accountType.${c.type}`)}</span>
                                    {c.classification && <span>{t('settings.categories.classificationLabel')}: {c.classification}</span>}
                                    {c.cashFlowActivity && <span>{t('settings.categories.cashFlowShort')}: {c.cashFlowActivity}</span>}
                                </div>
                            </div>
                            <div className="flex items-center space-x-2 ml-4">
                                <button onClick={() => handleOpenModal(c)} aria-label={t('settings.aria.edit', c.name)} className="p-1 text-neutral-500"><PencilIcon className="h-4 w-4" /></button>
                                <button onClick={() => setCategoryToRemove(c)} aria-label={t('settings.aria.remove', c.name)} className="p-1 text-neutral-500"><TrashIcon className="h-4 w-4" /></button>
                            </div>
                        </li>
                    ))}
                </ul>
            </Card>
        </>
    );
};
const AccountSettings: React.FC<Pick<SettingsProps, 'accounts' | 'onAddAccount' | 'onUpdateAccount' | 'onRemoveAccount'>> = ({ accounts, onAddAccount, onUpdateAccount, onRemoveAccount }) => {
    const { t } = useLocalization();
    const [newAccountName, setNewAccountName] = useState('');
    const [accountToRemove, setAccountToRemove] = useState<Account | null>(null);
    
    const handleAdd = () => { if (newAccountName.trim()) { onAddAccount(newAccountName.trim()); setNewAccountName(''); } };
    
    const handleConfirmRemove = () => {
        if (accountToRemove) {
            onRemoveAccount(accountToRemove.id);
            setAccountToRemove(null);
        }
    };

    return (
        <>
            <ConfirmationModal
                isOpen={!!accountToRemove}
                onClose={() => setAccountToRemove(null)}
                onConfirm={handleConfirmRemove}
                title={t('settings.accounts.deleteTitle', accountToRemove?.name || '')}
                message={t('settings.accounts.deleteMessage')}
                confirmText={t('common.delete')}
                confirmButtonClass="bg-red-600 hover:bg-red-700"
            />
            <Card>
                <div className="p-6">
                    <ul className="space-y-2 mb-4">
                        {accounts.map(a => <EditableListItem key={a.id} item={a} onSave={onUpdateAccount} onRemove={() => setAccountToRemove(a)} />)}
                    </ul>
                </div>
                 <div className="p-4 border-t bg-neutral-50 dark:bg-neutral-800/50 flex gap-2">
                    <input type="text" value={newAccountName} onChange={e => setNewAccountName(e.target.value)} placeholder={t('settings.accounts.newPlaceholder')} className="flex-grow border-gray-300 rounded-md" />
                    <button onClick={handleAdd} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg"><PlusCircleIcon className="h-5 w-5"/></button>
                </div>
            </Card>
        </>
    );
};

const TransactionRulesSettings: React.FC<Pick<SettingsProps, 'classificationRules' | 'categories' | 'onAddRule' | 'onUpdateRule' | 'onRemoveRule'>> = ({ classificationRules, categories, onAddRule, onUpdateRule, onRemoveRule }) => {
    const { t } = useLocalization();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [ruleToEdit, setRuleToEdit] = useState<ClassificationRule | null>(null);

    const handleSave = (rule: Omit<ClassificationRule, 'id'> | ClassificationRule) => {
        if ('id' in rule) {
            onUpdateRule(rule);
        } else {
            onAddRule(rule);
        }
        setIsModalOpen(false);
    };
    
    const categoryMap = new Map(categories.map(c => [c.id, c.name]));

    return (
        <>
            {isModalOpen && <RuleModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSave={handleSave} ruleToEdit={ruleToEdit} categories={categories} />}
            <Card>
                 <div className="flex justify-end items-center mb-4 p-6">
                    <button onClick={() => { setRuleToEdit(null); setIsModalOpen(true); }} className="flex items-center px-3 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
                        <PlusCircleIcon className="h-5 w-5 mr-2" /> {t('settings.rules.addBtn')}
                    </button>
                </div>
                <div className="space-y-2 px-6 pb-6">
                    {classificationRules.length > 0 ? classificationRules.map(rule => (
                        <div key={rule.id} className="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-lg text-sm">
                           <div>
                                {t('settings.rules.if')} <span className="font-semibold">{t(`settings.rules.${rule.condition}`)}</span> "{rule.keyword}" &rarr; {t('settings.rules.then')} <span className="font-semibold">{categoryMap.get(rule.categoryId) || 'N/A'}</span>
                           </div>
                           <div className="flex items-center space-x-2">
                               <button onClick={() => { setRuleToEdit(rule); setIsModalOpen(true); }} className="p-1"><PencilIcon className="h-4 w-4"/></button>
                               <button onClick={() => onRemoveRule(rule.id)} className="p-1"><TrashIcon className="h-4 w-4"/></button>
                           </div>
                        </div>
                    )) : <p className="text-sm text-center text-neutral-500 py-4">{t('settings.rules.noRules')}</p>}
                </div>
            </Card>
        </>
    );
};

const RuleModal: React.FC<{ isOpen: boolean, onClose: () => void, onSave: (data: Omit<ClassificationRule, 'id'> | ClassificationRule) => void, ruleToEdit: ClassificationRule | null, categories: Category[] }> = ({ isOpen, onClose, onSave, ruleToEdit, categories }) => {
    const { t } = useLocalization();
    const [formState, setFormState] = useState<Omit<ClassificationRule, 'id'>>({ condition: 'contains', keyword: '', categoryId: '' });
    
    useEffect(() => {
        if (ruleToEdit) setFormState(ruleToEdit);
        else setFormState({ condition: 'contains', keyword: '', categoryId: '' });
    }, [ruleToEdit, isOpen]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFormState(p => ({...p, [e.target.name]: e.target.value }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(ruleToEdit ? { ...formState, id: ruleToEdit.id } : formState);
    };
    
    const inputClass = "w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm";
    
    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-md">
                 <form onSubmit={handleSubmit}>
                    <div className="p-6 border-b dark:border-neutral-700"><h3 className="text-xl font-semibold">{ruleToEdit ? t('settings.rules.editTitle') : t('settings.rules.addTitle')}</h3></div>
                    <div className="p-6 space-y-4">
                         <p className="text-sm">{t('settings.rules.if')}...</p>
                         <div className="flex items-center gap-2">
                             <select name="condition" value={formState.condition} onChange={handleChange} className={inputClass}>
                                <option value="contains">{t('settings.rules.contains')}</option>
                                <option value="equals">{t('settings.rules.equals')}</option>
                                <option value="startsWith">{t('settings.rules.startsWith')}</option>
                            </select>
                            <input type="text" name="keyword" value={formState.keyword} onChange={handleChange} placeholder={t('settings.rules.keywordPlaceholder')} className={inputClass} required />
                         </div>
                         <p className="text-sm">...{t('settings.rules.then')}:</p>
                         <select name="categoryId" value={formState.categoryId} onChange={handleChange} className={inputClass} required>
                             <option value="">-- {t('settings.rules.selectCategory')} --</option>
                             {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                         </select>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">{t('common.cancel')}</button>
                        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">{t('common.save')}</button>
                    </div>
                 </form>
            </div>
        </div>
    );
};


const TaxSettings: React.FC<Pick<SettingsProps, 'taxConfig' | 'onUpdateTaxConfig'>> = ({ taxConfig, onUpdateTaxConfig }) => {
    const { t } = useLocalization();
    const [localConfig, setLocalConfig] = useState(taxConfig);
    useEffect(() => { setLocalConfig(taxConfig) }, [taxConfig]);
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type, checked } = e.target;
        setLocalConfig(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : (name === 'rate' ? parseFloat(value) : value) }));
    };
    return (
        <Card>
            <div className="p-6 space-y-4">
                <div className="flex items-center"><input id="isEnabled" type="checkbox" name="isEnabled" checked={localConfig.isEnabled} onChange={handleChange} className="h-4 w-4 rounded"/><label htmlFor="isEnabled" className="ml-2 text-sm font-medium">{t('settings.tax.enable')}</label></div>
                {localConfig.isEnabled && (
                    <>
                        <div><label className="text-sm font-medium">{t('settings.tax.nameLabel')}</label><input type="text" name="name" value={localConfig.name} onChange={handleChange} className="mt-1 w-full border-gray-300 rounded-md" /></div>
                        <div><label className="text-sm font-medium">{t('settings.tax.rateLabel')}</label><input type="number" name="rate" value={localConfig.rate} onChange={handleChange} className="mt-1 w-full border-gray-300 rounded-md" /></div>
                    </>
                )}
            </div>
             <div className="bg-neutral-50 dark:bg-neutral-800/50 px-6 py-3 flex justify-end">
                <button onClick={() => onUpdateTaxConfig(localConfig)} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg">{t('common.save')}</button>
            </div>
        </Card>
    );
};

const ApiKeysSettings: React.FC<{ 
    geminiApiKey: string; 
    openrouterApiKey: string;
    aiProvider: AIProvider;
    aiModel: string;
    onSave: (keys: { geminiApiKey: string; openrouterApiKey: string; aiProvider: AIProvider; aiModel: string }) => void; 
}> = ({ geminiApiKey, openrouterApiKey, aiProvider, aiModel, onSave }) => {
    const { t } = useLocalization();
    const [localGeminiKey, setLocalGeminiKey] = useState(geminiApiKey);
    const [localOpenRouterKey, setLocalOpenRouterKey] = useState(openrouterApiKey);
    const [localProvider, setLocalProvider] = useState<AIProvider>(aiProvider);
    const [localModel, setLocalModel] = useState(aiModel);
    
    const availableModels = getAvailableModels();
    const filteredModels = availableModels.filter(m => m.provider === localProvider);

    useEffect(() => { 
        setLocalGeminiKey(geminiApiKey); 
        setLocalOpenRouterKey(openrouterApiKey);
        setLocalProvider(aiProvider);
        setLocalModel(aiModel);
    }, [geminiApiKey, openrouterApiKey, aiProvider, aiModel]);

    const handleSave = () => {
        onSave({
            geminiApiKey: localGeminiKey,
            openrouterApiKey: localOpenRouterKey,
            aiProvider: localProvider,
            aiModel: localModel
        });
    };

    return (
        <div className="space-y-6">
            <Card>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="text-sm font-medium">AI Provider</label>
                        <select 
                            value={localProvider} 
                            onChange={e => {
                                setLocalProvider(e.target.value as AIProvider);
                                // Reset model when provider changes
                                const newModels = availableModels.filter(m => m.provider === e.target.value);
                                if (newModels.length > 0) {
                                    setLocalModel(newModels[0].id);
                                }
                            }}
                            className="mt-1 w-full border-gray-300 rounded-md"
                        >
                            <option value="gemini">Google Gemini</option>
                            <option value="openrouter">OpenRouter</option>
                        </select>
                        <p className="text-xs text-neutral-500 mt-1">
                            {localProvider === 'gemini' 
                                ? 'Direct integration with Google Gemini API'
                                : 'Access to multiple AI models via OpenRouter'
                            }
                        </p>
                    </div>
                    
                    <div>
                        <label className="text-sm font-medium">AI Model</label>
                        <select 
                            value={localModel} 
                            onChange={e => setLocalModel(e.target.value)}
                            className="mt-1 w-full border-gray-300 rounded-md"
                        >
                            {filteredModels.map(model => (
                                <option key={model.id} value={model.id}>
                                    {model.name}
                                </option>
                            ))}
                        </select>
                        <p className="text-xs text-neutral-500 mt-1">
                            {filteredModels.find(m => m.id === localModel)?.description}
                        </p>
                    </div>
                </div>
            </Card>

            <Card>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="gemini-key-input" className="text-sm font-medium">Gemini API Key</label>
                        <input
                            id="gemini-key-input"
                            type="password"
                            value={localGeminiKey}
                            onChange={e => setLocalGeminiKey(e.target.value)}
                            className="mt-1 w-full border-gray-300 rounded-md"
                            placeholder="Enter your Gemini API key"
                        />
                        <p className="text-xs text-neutral-500 mt-1">
                            Get your API key from <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">Google AI Studio</a>.
                        </p>
                    </div>
                </div>
            </Card>

            <Card>
                <div className="p-6 space-y-4">
                    <div>
                        <label htmlFor="openrouter-key-input" className="text-sm font-medium">OpenRouter API Key</label>
                        <input
                            id="openrouter-key-input"
                            type="password"
                            value={localOpenRouterKey}
                            onChange={e => setLocalOpenRouterKey(e.target.value)}
                            className="mt-1 w-full border-gray-300 rounded-md"
                            placeholder="Enter your OpenRouter API key"
                        />
                        <p className="text-xs text-neutral-500 mt-1">
                            Get your API key from <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline">OpenRouter</a>.
                        </p>
                    </div>
                </div>
            </Card>

            <div className="flex justify-end">
                <button onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg">
                    Save AI Settings
                </button>
            </div>
        </div>
    );
};

const AccessibilitySettings: React.FC<{ settings: AccessibilitySettings, onSave: (settings: AccessibilitySettings) => void }> = ({ settings, onSave }) => {
    const { t, language } = useLocalization();
    const [localSettings, setLocalSettings] = useState(settings);

    useEffect(() => { setLocalSettings(settings); }, [settings]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const newSettings = { ...localSettings, [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value };
        setLocalSettings(newSettings);
        onSave(newSettings); // Save immediately on change for instant feedback
    };

    return (
        <Card>
            <div className="p-6 space-y-6">
                 <div>
                    <label htmlFor="language" className="text-sm font-medium">{t('settings.accessibility.language')}</label>
                    <select id="language" name="language" value={language} onChange={handleChange} className="mt-1 block w-full max-w-xs border-gray-300 rounded-md">
                        <option value="id">Bahasa Indonesia</option>
                        <option value="en">English</option>
                    </select>
                </div>
                <div>
                    <label htmlFor="fontSize" className="text-sm font-medium">{t('settings.accessibility.fontSize')}</label>
                    <select id="fontSize" name="fontSize" value={localSettings.fontSize} onChange={handleChange} className="mt-1 block w-full max-w-xs border-gray-300 rounded-md">
                        <option value="small">{t('settings.accessibility.small')}</option>
                        <option value="medium">{t('settings.accessibility.medium')}</option>
                        <option value="large">{t('settings.accessibility.large')}</option>
                    </select>
                </div>
                <div className="flex items-center"><input id="highContrast" type="checkbox" name="highContrast" checked={localSettings.highContrast} onChange={handleChange} className="h-4 w-4 rounded"/><label htmlFor="highContrast" className="ml-2 text-sm font-medium">{t('settings.accessibility.highContrast')}</label></div>
                <div className="flex items-center"><input id="reduceMotion" type="checkbox" name="reduceMotion" checked={localSettings.reduceMotion} onChange={handleChange} className="h-4 w-4 rounded"/><label htmlFor="reduceMotion" className="ml-2 text-sm font-medium">{t('settings.accessibility.reduceMotion')}</label></div>
            </div>
        </Card>
    );
};

const FixedAssetSettings: React.FC<Pick<SettingsProps, 'fixedAssets' | 'categories' | 'onAddFixedAsset' | 'onUpdateFixedAsset' | 'onRemoveFixedAsset'>> = ({ fixedAssets, categories, onAddFixedAsset, onUpdateFixedAsset, onRemoveFixedAsset }) => {
    const { t } = useLocalization();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [assetToEdit, setAssetToEdit] = useState<FixedAsset | null>(null);
    const assetCategories = useMemo(() => categories.filter(c => c.type === AccountType.Asset && !c.isContraAsset), [categories]);

    const handleSave = (asset: Omit<FixedAsset, 'id'> | FixedAsset) => {
        if ('id' in asset) onUpdateFixedAsset(asset);
        else onAddFixedAsset(asset);
        setIsModalOpen(false);
    };

    return (
        <>
            {isModalOpen && <FixedAssetModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSave={handleSave} assetToEdit={assetToEdit} assetCategories={assetCategories} />}
            <Card>
                <div className="flex justify-end items-center p-6">
                    <button onClick={() => { setAssetToEdit(null); setIsModalOpen(true); }} className="flex items-center px-3 py-1.5 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
                        <PlusCircleIcon className="h-5 w-5 mr-2" /> {t('settings.fixedAssets.addBtn')}
                    </button>
                </div>
                <div className="overflow-x-auto px-6 pb-6">
                    <table className="min-w-full text-sm">
                        <thead>
                            <tr className="border-b"><th className="text-left py-2">{t('settings.fixedAssets.name')}</th><th className="text-left py-2">{t('settings.fixedAssets.acquisitionDate')}</th><th className="text-right py-2">{t('settings.fixedAssets.cost')}</th><th className="text-right py-2">{t('common.actions')}</th></tr>
                        </thead>
                        <tbody>
                            {fixedAssets.map(asset => (
                                <tr key={asset.id} className="border-b">
                                    <td className="py-2">{asset.name}</td>
                                    <td className="py-2">{asset.acquisitionDate}</td>
                                    <td className="py-2 text-right font-mono">{new Intl.NumberFormat('id-ID').format(asset.cost)}</td>
                                    <td className="py-2 text-right">
                                        <button onClick={() => { setAssetToEdit(asset); setIsModalOpen(true); }} className="p-1"><PencilIcon className="h-4 w-4"/></button>
                                        <button onClick={() => onRemoveFixedAsset(asset.id)} className="p-1"><TrashIcon className="h-4 w-4"/></button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </>
    );
};

const FixedAssetModal: React.FC<{
    isOpen: boolean; onClose: () => void;
    onSave: (data: Omit<FixedAsset, 'id'> | FixedAsset) => void;
    assetToEdit: FixedAsset | null;
    assetCategories: Category[];
}> = ({ isOpen, onClose, onSave, assetToEdit, assetCategories }) => {
    const { t } = useLocalization();
    const [formState, setFormState] = useState<Omit<FixedAsset, 'id'>>({ name: '', categoryId: '', acquisitionDate: '', cost: 0, usefulLife: 0, salvageValue: 0, depreciationMethod: 'straight-line' });
    
    useEffect(() => {
        if(assetToEdit) setFormState(assetToEdit);
        else setFormState({ name: '', categoryId: '', acquisitionDate: new Date().toISOString().split('T')[0], cost: 0, usefulLife: 0, salvageValue: 0, depreciationMethod: 'straight-line' });
    }, [assetToEdit, isOpen]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        const numValue = ['cost', 'usefulLife', 'salvageValue'].includes(name) ? parseFloat(value) : value;
        setFormState(p => ({...p, [name]: numValue }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSave(assetToEdit ? { ...formState, id: assetToEdit.id } : formState);
    };
    const inputClass = "w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm";

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-lg">
                 <form onSubmit={handleSubmit}>
                    <div className="p-6 border-b dark:border-neutral-700"><h3 className="text-xl font-semibold">{assetToEdit ? t('settings.fixedAssets.editTitle') : t('settings.fixedAssets.addTitle')}</h3></div>
                    <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                        <div className="grid grid-cols-2 gap-4">
                             <div><label>{t('settings.fixedAssets.name')}</label><input type="text" name="name" value={formState.name} onChange={handleChange} className={`mt-1 ${inputClass}`} required /></div>
                             <div><label>{t('settings.fixedAssets.category')}</label><select name="categoryId" value={formState.categoryId} onChange={handleChange} className={`mt-1 ${inputClass}`} required><option value="">{t('common.select')}</option>{assetCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                           <div><label>{t('settings.fixedAssets.acquisitionDate')}</label><input type="date" name="acquisitionDate" value={formState.acquisitionDate} onChange={handleChange} className={`mt-1 ${inputClass}`} required /></div>
                           <div><label>{t('settings.fixedAssets.cost')}</label><input type="number" name="cost" value={formState.cost} onChange={handleChange} className={`mt-1 ${inputClass}`} required /></div>
                        </div>
                         <div className="grid grid-cols-2 gap-4">
                           <div><label>{t('settings.fixedAssets.usefulLife')}</label><input type="number" name="usefulLife" value={formState.usefulLife} onChange={handleChange} className={`mt-1 ${inputClass}`} required /></div>
                           <div><label>{t('settings.fixedAssets.salvageValue')}</label><input type="number" name="salvageValue" value={formState.salvageValue} onChange={handleChange} className={`mt-1 ${inputClass}`} /></div>
                        </div>
                        <div><label>{t('settings.fixedAssets.depreciationMethod')}</label><select name="depreciationMethod" value={formState.depreciationMethod} onChange={handleChange} className={`mt-1 ${inputClass}`}><option value="straight-line">Straight-Line</option></select></div>
                    </div>
                     <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">{t('common.cancel')}</button>
                        <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">{t('common.save')}</button>
                    </div>
                 </form>
            </div>
        </div>
    );
};


export default Settings;