import React, { useState, useEffect } from 'react';
import { Card } from './common/Card';
import { CheckCircleIcon, ArrowRightIcon, BuildingStorefrontIcon, WalletIcon, DocumentTextIcon, ChartBarIcon, SparklesIcon } from './common/icons';
import { Business, Account, Category, AccountType } from '../types';
import { v4 as uuidv4 } from 'uuid';

interface OnboardingWorkflowProps {
    isOpen: boolean;
    onClose: () => void;
    onComplete: () => void;
    onAddBusiness: (business: Omit<Business, 'id'>) => void;
    onAddAccount: (account: Omit<Account, 'id'>) => void;
    onAddCategory: (category: Omit<Category, 'id'>) => void;
    businesses: Business[];
    accounts: Account[];
    categories: Category[];
}

interface OnboardingStep {
    id: string;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    completed: boolean;
    component: React.ComponentType<{ onComplete: () => void; onNext: () => void }>;
}

const BusinessSetup: React.FC<{ onComplete: () => void; onNext: () => void }> = ({ onComplete, onNext }) => {
    const [businessName, setBusinessName] = useState('');
    const [businessType, setBusinessType] = useState<'service' | 'retail'>('service');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (businessName.trim()) {
            onComplete();
            onNext();
        }
    };

    return (
        <div className="space-y-4">
            <div className="text-center">
                <BuildingStorefrontIcon className="h-12 w-12 text-primary-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">Set Up Your Business</h3>
                <p className="text-neutral-600 dark:text-neutral-400">Tell us about your business to get started</p>
            </div>
            
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium mb-2">Business Name</label>
                    <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Enter your business name"
                        className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-600 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                        required
                    />
                </div>
                
                <div>
                    <label className="block text-sm font-medium mb-2">Business Type</label>
                    <select
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value as 'service' | 'retail')}
                        className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-600 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                        <option value="service">Service Business</option>
                        <option value="retail">Retail Business</option>
                    </select>
                </div>
                
                <button
                    type="submit"
                    className="w-full bg-primary-600 text-white py-2 px-4 rounded-md hover:bg-primary-700 transition-colors"
                >
                    Create Business
                </button>
            </form>
        </div>
    );
};

const AccountSetup: React.FC<{ onComplete: () => void; onNext: () => void }> = ({ onComplete, onNext }) => {
    const [accounts, setAccounts] = useState([
        { name: 'Cash', type: 'cash' },
        { name: 'Bank Account', type: 'bank' },
        { name: 'Accounts Receivable', type: 'receivable' },
    ]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onComplete();
        onNext();
    };

    return (
        <div className="space-y-4">
            <div className="text-center">
                <WalletIcon className="h-12 w-12 text-primary-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">Set Up Your Accounts</h3>
                <p className="text-neutral-600 dark:text-neutral-400">Create your basic chart of accounts</p>
            </div>
            
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-3">
                    {accounts.map((account, index) => (
                        <div key={index} className="flex items-center gap-3 p-3 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
                            <div className="w-8 h-8 bg-primary-100 dark:bg-primary-900/20 rounded-full flex items-center justify-center">
                                <span className="text-sm font-medium text-primary-600">{index + 1}</span>
                            </div>
                            <div className="flex-1">
                                <p className="font-medium">{account.name}</p>
                                <p className="text-sm text-neutral-500 capitalize">{account.type} Account</p>
                            </div>
                        </div>
                    ))}
                </div>
                
                <button
                    type="submit"
                    className="w-full bg-primary-600 text-white py-2 px-4 rounded-md hover:bg-primary-700 transition-colors"
                >
                    Create Accounts
                </button>
            </form>
        </div>
    );
};

const CategorySetup: React.FC<{ onComplete: () => void; onNext: () => void }> = ({ onComplete, onNext }) => {
    const [categories, setCategories] = useState([
        { name: 'Consulting Revenue', type: AccountType.Revenue },
        { name: 'Project Fees', type: AccountType.Revenue },
        { name: 'Office Rent', type: AccountType.Expense },
        { name: 'Software Subscriptions', type: AccountType.Expense },
        { name: 'Marketing & Advertising', type: AccountType.Expense },
    ]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onComplete();
        onNext();
    };

    return (
        <div className="space-y-4">
            <div className="text-center">
                <DocumentTextIcon className="h-12 w-12 text-primary-600 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">Set Up Categories</h3>
                <p className="text-neutral-600 dark:text-neutral-400">Create your expense and revenue categories</p>
            </div>
            
            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-3">
                    {categories.map((category, index) => (
                        <div key={index} className="flex items-center gap-3 p-3 bg-neutral-50 dark:bg-neutral-800 rounded-lg">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                category.type === AccountType.Revenue 
                                    ? 'bg-green-100 dark:bg-green-900/20' 
                                    : 'bg-red-100 dark:bg-red-900/20'
                            }`}>
                                <span className={`text-sm font-medium ${
                                    category.type === AccountType.Revenue 
                                        ? 'text-green-600' 
                                        : 'text-red-600'
                                }`}>
                                    {category.type === AccountType.Revenue ? 'R' : 'E'}
                                </span>
                            </div>
                            <div className="flex-1">
                                <p className="font-medium">{category.name}</p>
                                <p className="text-sm text-neutral-500">{category.type}</p>
                            </div>
                        </div>
                    ))}
                </div>
                
                <button
                    type="submit"
                    className="w-full bg-primary-600 text-white py-2 px-4 rounded-md hover:bg-primary-700 transition-colors"
                >
                    Create Categories
                </button>
            </form>
        </div>
    );
};

const Completion: React.FC<{ onComplete: () => void; onNext: () => void }> = ({ onComplete, onNext }) => {
    useEffect(() => {
        onComplete();
        onNext();
    }, [onComplete, onNext]);

    return (
        <div className="text-center space-y-4">
            <div className="w-16 h-16 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center mx-auto">
                <CheckCircleIcon className="h-8 w-8 text-green-600" />
            </div>
            <h3 className="text-xl font-semibold">Setup Complete!</h3>
            <p className="text-neutral-600 dark:text-neutral-400">
                Your financial management system is ready. You can now start recording transactions and generating reports.
            </p>
            <div className="flex items-center justify-center gap-2 text-sm text-primary-600">
                <SparklesIcon className="h-4 w-4" />
                <span>You're all set to manage your finances!</span>
            </div>
        </div>
    );
};

export const OnboardingWorkflow: React.FC<OnboardingWorkflowProps> = ({
    isOpen,
    onClose,
    onComplete,
    onAddBusiness,
    onAddAccount,
    onAddCategory,
    businesses,
    accounts,
    categories
}) => {
    const [currentStep, setCurrentStep] = useState(0);
    const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

    const steps: OnboardingStep[] = [
        {
            id: 'business',
            title: 'Business Setup',
            description: 'Create your business profile',
            icon: BuildingStorefrontIcon,
            completed: businesses.length > 0,
            component: BusinessSetup
        },
        {
            id: 'accounts',
            title: 'Account Setup',
            description: 'Set up your chart of accounts',
            icon: WalletIcon,
            completed: accounts.length > 0,
            component: AccountSetup
        },
        {
            id: 'categories',
            title: 'Category Setup',
            description: 'Create expense and revenue categories',
            icon: DocumentTextIcon,
            completed: categories.length > 0,
            component: CategorySetup
        },
        {
            id: 'complete',
            title: 'Complete',
            description: 'You\'re all set!',
            icon: ChartBarIcon,
            completed: false,
            component: Completion
        }
    ];

    const handleStepComplete = (stepIndex: number) => {
        setCompletedSteps(prev => new Set([...prev, stepIndex]));
    };

    const handleNext = () => {
        if (currentStep < steps.length - 1) {
            setCurrentStep(currentStep + 1);
        } else {
            onComplete();
            onClose();
        }
    };

    const handlePrevious = () => {
        if (currentStep > 0) {
            setCurrentStep(currentStep - 1);
        }
    };

    if (!isOpen) return null;

    const currentStepData = steps[currentStep];
    const CurrentStepComponent = currentStepData.component;
    const progress = ((currentStep + 1) / steps.length) * 100;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-2xl">
                {/* Header */}
                <div className="p-6 border-b dark:border-neutral-700">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-xl font-semibold">Welcome to Intelligent Finance</h2>
                            <p className="text-sm text-neutral-600 dark:text-neutral-400">Let's set up your financial management system</p>
                        </div>
                        <button onClick={onClose} className="text-neutral-400 hover:text-neutral-600">
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                    
                    {/* Progress Bar */}
                    <div className="mt-4">
                        <div className="flex justify-between text-sm text-neutral-600 dark:text-neutral-400 mb-2">
                            <span>Step {currentStep + 1} of {steps.length}</span>
                            <span>{Math.round(progress)}% Complete</span>
                        </div>
                        <div className="w-full bg-neutral-200 dark:bg-neutral-700 rounded-full h-2">
                            <div 
                                className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Step Navigation */}
                <div className="p-6 border-b dark:border-neutral-700">
                    <div className="flex items-center justify-between">
                        {steps.map((step, index) => (
                            <div key={step.id} className="flex items-center">
                                <div className={`flex items-center justify-center w-8 h-8 rounded-full border-2 ${
                                    index <= currentStep
                                        ? 'border-primary-500 bg-primary-500 text-white'
                                        : 'border-neutral-300 dark:border-neutral-600 text-neutral-400'
                                }`}>
                                    {completedSteps.has(index) ? (
                                        <CheckCircleIcon className="h-5 w-5" />
                                    ) : (
                                        <span className="text-sm font-medium">{index + 1}</span>
                                    )}
                                </div>
                                {index < steps.length - 1 && (
                                    <div className={`w-12 h-0.5 mx-2 ${
                                        index < currentStep ? 'bg-primary-500' : 'bg-neutral-300 dark:bg-neutral-600'
                                    }`} />
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Step Content */}
                <div className="p-6">
                    <CurrentStepComponent 
                        onComplete={() => handleStepComplete(currentStep)}
                        onNext={handleNext}
                    />
                </div>

                {/* Navigation Buttons */}
                <div className="p-6 border-t dark:border-neutral-700 flex justify-between">
                    <button
                        onClick={handlePrevious}
                        disabled={currentStep === 0}
                        className="px-4 py-2 text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Previous
                    </button>
                    
                    <div className="flex gap-2">
                        <button
                            onClick={onClose}
                            className="px-4 py-2 text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200"
                        >
                            Skip Setup
                        </button>
                        <button
                            onClick={handleNext}
                            className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700 transition-colors"
                        >
                            {currentStep === steps.length - 1 ? 'Finish' : 'Next'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

