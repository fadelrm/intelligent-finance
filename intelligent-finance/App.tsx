

import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy, createContext, useContext } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { BackupReminderModal } from './components/BackupReminderModal';
import { useTheme } from './hooks/useTheme';
import { useAccessibility } from './hooks/useAccessibility';
import { ToastProvider, useToast } from './components/common/Toast';
import { ErrorBoundary } from './components/common/ErrorBoundary';
// FIX: Import ReportsConfig to be used in the component.
import { Business, Transaction, Account, Category, AccountType, FinancialNote, TaxConfig, User, UserData, PdfSettings, BackupPrefs, RecurringTransaction, DashboardConfig, ClassificationRule, AccessibilitySettings, FixedAsset, DashboardWidget, InventoryItem, ServiceItem, JournalEntry, JournalLeg, AuditFinding, ReportsConfig } from './types';
import { v4 as uuidv4 } from 'uuid';
import { batchClassifyTransactions } from './services/aiService';
import { authService } from './services/authService';
import { analyticsService } from './services/analyticsService';
import { Login } from './components/Login';
import { SignUp } from './components/SignUp';
import { classifyWithFallback } from './services/fallbackClassifier';
import { Loading } from './components/common/Loading';
import { translations } from './localization/translations';

// --- Code Splitting with React.lazy ---
const Dashboard = lazy(() => import('./components/Dashboard'));
const Transactions = lazy(() => import('./components/Transactions'));
const Reports = lazy(() => import('./components/Reports'));
const Insights = lazy(() => import('./components/Insights'));
const ComparativeAnalysis = lazy(() => import('./components/ComparativeAnalysis'));
const Settings = lazy(() => import('./components/Settings'));
const Inventory = lazy(() => import('./components/Inventory'));
const Services = lazy(() => import('./components/Services'));


// --- LOCALIZATION CONTEXT ---
export type Language = 'en' | 'id';
interface LocalizationContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, ...args: (string | number)[]) => string;
}
export const LocalizationContext = createContext<LocalizationContextType>(null!);
export const useLocalization = () => useContext(LocalizationContext);


const AppContent: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const [isSidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);
  
  // --- AUTH & SESSION MANAGEMENT ---
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authView, setAuthView] = useState<'login' | 'signup'>('login');

  // --- APP STATE (now user-specific) ---
  const [userData, setUserData] = useState<UserData | null>(null);
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [view, setView] = useState('dashboard');
  
  // --- LOCALIZATION ---
  const [language, setLanguage] = useState<Language>('en');

  // --- ACCESSIBILITY ---
  const { accessibilitySettings, setAccessibilitySettings } = useAccessibility(userData?.accessibilitySettings);

  
  // --- Backup Reminder State ---
  const [isBackupReminderVisible, setBackupReminderVisible] = useState(false);
  
  const t = useCallback((key: string, ...args: (string | number)[]): string => {
    let template = translations[key]?.[language] || key;
    if (args.length > 0) {
        args.forEach((arg, index) => {
            template = template.replace(`{${index}}`, String(arg));
        });
    }
    return template;
  }, [language]);


  // Session check on initial load
  useEffect(() => {
    const checkSession = async () => {
      const sessionUser = authService.getSession();
      if (sessionUser) {
        handleSuccessfulLogin(sessionUser);
        checkBackupStatus(sessionUser.id);
      }
      setIsLoading(false);
    };
    checkSession();
  }, []);
  
  const checkBackupStatus = (userId: string) => {
    const backupPrefs: BackupPrefs | null = authService.getBackupPrefs(userId);
    if (!backupPrefs || backupPrefs.frequency === 'never') return;

    const { lastBackup } = backupPrefs;
    if (!lastBackup) {
      setBackupReminderVisible(true);
      return;
    }

    const lastBackupDate = new Date(lastBackup);
    const today = new Date();
    let daysSinceBackup = (today.getTime() - lastBackupDate.getTime()) / (1000 * 3600 * 24);
    
    let due = false;
    if (backupPrefs.frequency === 'daily' && daysSinceBackup >= 1) due = true;
    if (backupPrefs.frequency === 'weekly' && daysSinceBackup >= 7) due = true;
    if (backupPrefs.frequency === 'monthly' && daysSinceBackup >= 30) due = true;

    if (due) {
      setBackupReminderVisible(true);
    }
  };


  const handleSuccessfulLogin = (loggedInUser: User) => {
    let data = authService.getUserData(loggedInUser.id);
    setUser(loggedInUser);
    
    // Track successful login
    analyticsService.identify(loggedInUser.id, {
      user_type: 'authenticated',
      login_method: 'email'
    });
    analyticsService.track('user_login', {
      user_id: loggedInUser.id,
      login_method: 'email'
    });

    // --- ONE-TIME MIGRATION: inventoryEnabled -> businessType ---
    const needsMigration = data.businesses.some(b => !(b as any).businessType);
    if (needsMigration) {
      data.businesses = data.businesses.map(b => {
        const legacyBusiness = b as any;
        if (!legacyBusiness.businessType) {
          return {
            id: legacyBusiness.id,
            name: legacyBusiness.name,
            businessType: legacyBusiness.inventoryEnabled ? 'retail' : 'service'
          };
        }
        return b;
      });
      // Save migrated data immediately
      authService.saveUserData(loggedInUser.id, data);
    }
    
    setUserData(data);
    setLanguage(data.accessibilitySettings?.language || 'id');


    // Try to load the last selected business from localStorage
    const lastSelectedBusinessId = localStorage.getItem(`infin_last_selected_business_${loggedInUser.id}`);
    let businessToSelect = data.businesses[0] || null; // Default to first business
    if (lastSelectedBusinessId) {
      const foundBusiness = data.businesses.find(b => b.id === lastSelectedBusinessId);
      if (foundBusiness) {
        businessToSelect = foundBusiness; // Use the found business if it still exists
      }
    }
    setSelectedBusiness(businessToSelect);

    setAuthView('login');
  };

  const handleLogout = () => {
    authService.logout();
    setUser(null);
    setUserData(null);
    setSelectedBusiness(null);
    setView('dashboard');
  };

  // Persist user data whenever it changes
  useEffect(() => {
    if (user && userData) {
      authService.saveUserData(user.id, userData);
    }
  }, [user, userData]);

  // Persist the selected business to localStorage for the current user
  useEffect(() => {
    if (user && selectedBusiness) {
      localStorage.setItem(`infin_last_selected_business_${user.id}`, selectedBusiness.id);
    }
  }, [user, selectedBusiness]);


  const handleUpdateUser = async (updateData: Partial<User> & { currentPassword?: string; newPassword?: string }) => {
    if (!user) return;
    try {
        const updatedUser = await authService.updateUser(user.id, updateData);
        setUser(updatedUser); // Update user state in the app
        addToast({
          type: 'success',
          title: 'Profile updated successfully!',
        });
    } catch (error: any) {
        addToast({
          type: 'error',
          title: 'Error updating profile',
          message: error.message,
        });
    }
  };

  // --- DERIVED STATE (for selected business) ---
  const currentBusinessData = useMemo(() => {
    if (!selectedBusiness || !userData) {
      return {
        transactions: [], accounts: [], categories: [], recurringTransactions: [],
        financialNotes: [], taxConfig: { isEnabled: false, name: 'Tax', rate: 0 },
        pdfSettings: { headerLine1: '', headerLine2: '', footerLine1: '' },
        dashboardConfig: { widgets: [] }, classificationRules: [],
        fixedAssets: [], inventoryItems: [], serviceItems: [],
        journalEntries: [],
        // FIX: Add reportsConfig to default object.
        reportsConfig: { keyMetricIds: ['totalRevenue', 'totalExpenses', 'netIncome', 'profitMargin'] },
      };
    }
    return {
      transactions: userData.transactions[selectedBusiness.id] || [],
      accounts: userData.accounts[selectedBusiness.id] || [],
      categories: userData.categories[selectedBusiness.id] || [],
      recurringTransactions: userData.recurringTransactions[selectedBusiness.id] || [],
      financialNotes: userData.financialNotes[selectedBusiness.id] || [],
      taxConfig: userData.taxConfig[selectedBusiness.id] || { isEnabled: false, name: 'Tax', rate: 0 },
      pdfSettings: userData.pdfSettings?.[selectedBusiness.id] || { headerLine1: '', headerLine2: '', footerLine1: '' },
      dashboardConfig: userData.dashboardConfig[selectedBusiness.id] || { widgets: [] },
      // FIX: Add reportsConfig to derived business data.
      reportsConfig: userData.reportsConfig?.[selectedBusiness.id] || { keyMetricIds: ['totalRevenue', 'totalExpenses', 'netIncome', 'profitMargin'] },
      classificationRules: userData.classificationRules?.[selectedBusiness.id] || [],
      fixedAssets: userData.fixedAssets?.[selectedBusiness.id] || [],
      inventoryItems: userData.inventoryItems?.[selectedBusiness.id] || [],
      serviceItems: userData.serviceItems?.[selectedBusiness.id] || [],
      journalEntries: userData.journalEntries?.[selectedBusiness.id] || [],
    };
  }, [userData, selectedBusiness]);

  // --- BUSINESS CRUD ---
  const handleAddBusiness = (name: string, businessType: 'service' | 'retail') => {
    const newBusiness: Business = { id: uuidv4(), name, businessType };

    const newCashAccountId = uuidv4();
    const newBankAccountId = uuidv4();
    
    let defaultCategories: Category[] = [
        { id: uuidv4(), name: 'Project Revenue', type: AccountType.Revenue, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Retainer Revenue', type: AccountType.Revenue, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Salaries & Wages', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Office Rent', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Software Subscriptions', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Marketing & Advertising', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Utilities', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Office Supplies', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Client Entertainment', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: 'uncategorized', name: 'Uncategorized', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Owner Investment', type: AccountType.Equity, cashFlowActivity: 'financing' },
        { id: uuidv4(), name: 'Owner Drawings', type: AccountType.Equity, cashFlowActivity: 'financing' },
        { id: uuidv4(), name: 'Bank Loan', type: AccountType.Liability, classification: 'non-current', cashFlowActivity: 'financing' },
        { id: uuidv4(), name: 'Computer Equipment', type: AccountType.Asset, classification: 'non-current', cashFlowActivity: 'investing' },
        { id: uuidv4(), name: 'Depreciation Expense', type: AccountType.Expense, cashFlowActivity: 'operating' },
        { id: uuidv4(), name: 'Accumulated Depreciation', type: AccountType.Asset, classification: 'non-current', cashFlowActivity: 'investing', isContraAsset: true },
    ];
    
    if (businessType === 'retail') {
        defaultCategories.push({ id: uuidv4(), name: 'Inventory', type: AccountType.Asset, classification: 'current', cashFlowActivity: 'operating' });
        defaultCategories.push({ id: uuidv4(), name: 'Cost of Goods Sold', type: AccountType.Expense, cashFlowActivity: 'operating' });
        defaultCategories.push({ id: uuidv4(), name: 'Sales Revenue', type: AccountType.Revenue, cashFlowActivity: 'operating' });
    }

    const defaultAccounts: Account[] = [
        { id: newCashAccountId, name: 'Cash on Hand' },
        { id: newBankAccountId, name: 'Bank Account' }
    ];

    const defaultWidgets: DashboardWidget[] = [
        { id: 'kpiHealth', type: 'kpi', isVisible: true }, { id: 'kpiCash', type: 'kpi', isVisible: true },
        { id: 'cashFlowChart', type: 'cashFlowChart', isVisible: true }, { id: 'threeMonthChart', type: 'kpi', isVisible: true },
        { id: 'expenseBreakdown', type: 'expenseBreakdown', isVisible: true }, { id: 'incomeBreakdown', type: 'incomeBreakdown', isVisible: true },
        { id: 'accountBalances', type: 'accountBalances', isVisible: true },
    ];
    
    setUserData(d => {
        const newUserData = { ...d! };
        newUserData.businesses = [...newUserData.businesses, newBusiness];
        
        newUserData.transactions[newBusiness.id] = [];
        newUserData.accounts[newBusiness.id] = defaultAccounts;
        newUserData.categories[newBusiness.id] = defaultCategories;
        newUserData.recurringTransactions[newBusiness.id] = [];
        newUserData.financialNotes[newBusiness.id] = [];
        newUserData.taxConfig[newBusiness.id] = { isEnabled: false, name: 'PPN', rate: 11 };
        newUserData.journalEntries[newBusiness.id] = [];
        
        if (!newUserData.pdfSettings) newUserData.pdfSettings = {};
        newUserData.pdfSettings[newBusiness.id] = { headerLine1: '{{businessName}}', headerLine2: '{{reportTitle}}', footerLine1: 'Generated by InFin on {{generationDate}}' };
        
        if (!newUserData.dashboardConfig) newUserData.dashboardConfig = {};
        newUserData.dashboardConfig[newBusiness.id] = { widgets: defaultWidgets };
        
        // FIX: Initialize reportsConfig for new businesses.
        if (!newUserData.reportsConfig) newUserData.reportsConfig = {};
        newUserData.reportsConfig[newBusiness.id] = { keyMetricIds: ['totalRevenue', 'totalExpenses', 'netIncome', 'profitMargin'] };
        
        if (!newUserData.classificationRules) newUserData.classificationRules = {};
        newUserData.classificationRules[newBusiness.id] = [];
        
        if (!newUserData.fixedAssets) newUserData.fixedAssets = {};
        newUserData.fixedAssets[newBusiness.id] = [];
        
        if (!newUserData.inventoryItems) newUserData.inventoryItems = {};
        newUserData.inventoryItems[newBusiness.id] = [];
        
        if (!newUserData.serviceItems) newUserData.serviceItems = {};
        newUserData.serviceItems[newBusiness.id] = [];
        
        return newUserData;
    });
    setSelectedBusiness(newBusiness);
  };
    const handleUpdateBusiness = (id: string, updates: Partial<Business>) => {
        setUserData(d => {
            const newUserData = { ...d! };
            const updatedBusinesses = newUserData.businesses.map(b => b.id === id ? { ...b, ...updates } : b);
            
            if (selectedBusiness?.id === id) {
                setSelectedBusiness(updatedBusinesses.find(b => b.id === id) || null);
            }
            
            return { ...newUserData, businesses: updatedBusinesses };
        });
    };
  const handleRemoveBusiness = (id: string) => {
      setUserData(d => {
        const newBusinesses = d!.businesses.filter(b => b.id !== id);
        
        // Clean up associated data
        const { [id]: removedTxs, ...restTxs } = d!.transactions;
        const { [id]: removedAccs, ...restAccs } = d!.accounts;
        const { [id]: removedCats, ...restCats } = d!.categories;
        const { [id]: removedRec, ...restRec } = d!.recurringTransactions;
        const { [id]: removedNotes, ...restNotes } = d!.financialNotes;
        const { [id]: removedTax, ...restTax } = d!.taxConfig;
        const { [id]: removedJournal, ...restJournal } = d!.journalEntries;
        
        const { [id]: removedPdf, ...restPdf } = d!.pdfSettings || {};
        const { [id]: removedDash, ...restDash } = d!.dashboardConfig || {};
        // FIX: Clean up reportsConfig when removing a business.
        const { [id]: removedReports, ...restReports } = d!.reportsConfig || {};
        const { [id]: removedRules, ...restRules } = d!.classificationRules || {};
        const { [id]: removedAssets, ...restAssets } = d!.fixedAssets || {};
        const { [id]: removedInventory, ...restInventory } = d!.inventoryItems || {};
        const { [id]: removedServices, ...restServices } = d!.serviceItems || {};


        setSelectedBusiness(newBusinesses[0] || null);

        return { 
          ...d!, 
          businesses: newBusinesses,
          transactions: restTxs, 
          accounts: restAccs, 
          categories: restCats,
          recurringTransactions: restRec, 
          financialNotes: restNotes, 
          taxConfig: restTax,
          journalEntries: restJournal,
          pdfSettings: restPdf,
          dashboardConfig: restDash,
          // FIX: Add reportsConfig to the returned state.
          reportsConfig: restReports,
          classificationRules: restRules,
          fixedAssets: restAssets,
          inventoryItems: restInventory,
          serviceItems: restServices,
        };
      });
  };

  // --- CATEGORY CRUD ---
  const handleAddCategory = (data: Omit<Category, 'id'>) => {
    if (!selectedBusiness) return;
    const newCategory = { ...data, id: uuidv4() };
    setUserData(d => ({...d!, categories: { ...d!.categories, [selectedBusiness.id]: [...d!.categories[selectedBusiness.id], newCategory] }}));
  };
  const handleUpdateCategory = (id: string, data: Partial<Omit<Category, 'id'>>) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, categories: { ...d!.categories, [selectedBusiness.id]: d!.categories[selectedBusiness.id].map(c => c.id === id ? { ...c, ...data } : c) }}));
  };
  const handleRemoveCategory = (id: string) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, categories: { ...d!.categories, [selectedBusiness.id]: d!.categories[selectedBusiness.id].filter(c => c.id !== id) }}));
  };

  // --- ACCOUNT CRUD ---
  const handleAddAccount = (name: string) => {
    if (!selectedBusiness) return;
    const newAccount: Account = { id: uuidv4(), name };
    setUserData(d => ({...d!, accounts: { ...d!.accounts, [selectedBusiness.id]: [...d!.accounts[selectedBusiness.id], newAccount] }}));
  };
  const handleUpdateAccount = (id: string, name: string) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, accounts: { ...d!.accounts, [selectedBusiness.id]: d!.accounts[selectedBusiness.id].map(a => a.id === id ? { ...a, name } : a) }}));
  };
  const handleRemoveAccount = (id: string) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, accounts: { ...d!.accounts, [selectedBusiness.id]: d!.accounts[selectedBusiness.id].filter(a => a.id !== id) }}));
  };
  
  // --- CLASSIFICATION RULES CRUD ---
  const handleAddRule = (newRuleData: Omit<ClassificationRule, 'id'>) => {
      if (!selectedBusiness) return;
      const newRule: ClassificationRule = { id: uuidv4(), ...newRuleData };
      setUserData(d => {
          const currentRules = d!.classificationRules?.[selectedBusiness.id] || [];
          return { ...d!, classificationRules: { ...d!.classificationRules, [selectedBusiness.id]: [...currentRules, newRule] } };
      });
  };
  const handleUpdateRule = (updatedRule: ClassificationRule) => {
      if (!selectedBusiness) return;
      setUserData(d => {
          const currentRules = d!.classificationRules?.[selectedBusiness.id] || [];
          return { ...d!, classificationRules: { ...d!.classificationRules, [selectedBusiness.id]: currentRules.map(r => r.id === updatedRule.id ? updatedRule : r) } };
      });
  };
  const handleRemoveRule = (id: string) => {
      if (!selectedBusiness) return;
      setUserData(d => {
          const currentRules = d!.classificationRules?.[selectedBusiness.id] || [];
          return { ...d!, classificationRules: { ...d!.classificationRules, [selectedBusiness.id]: currentRules.filter(r => r.id !== id) } };
      });
  };


  // --- TAX/PDF/ACCESSIBILITY CONFIG ---
  const handleUpdateTaxConfig = (config: TaxConfig) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, taxConfig: { ...d!.taxConfig, [selectedBusiness.id]: config }}));
  };
  const handleUpdatePdfSettings = (settings: PdfSettings) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, pdfSettings: { ...d!.pdfSettings, [selectedBusiness.id]: settings }}));
  };
  const handleUpdateAccessibilitySettings = (settings: AccessibilitySettings) => {
    setUserData(d => ({ ...d!, accessibilitySettings: settings }));
    setAccessibilitySettings(settings);
    if(settings.language) {
      setLanguage(settings.language);
    }
  };
  const handleUpdateDashboardConfig = (config: DashboardConfig) => {
    if (!selectedBusiness) return;
    setUserData(d => ({ ...d!, dashboardConfig: { ...d!.dashboardConfig, [selectedBusiness.id]: config } }));
  };
  // FIX: Add handler for updating reports config.
  const handleUpdateReportsConfig = (config: ReportsConfig) => {
    if (!selectedBusiness) return;
    setUserData(d => ({ ...d!, reportsConfig: { ...d!.reportsConfig, [selectedBusiness.id]: config } }));
  };

  // --- FINANCIAL NOTES ---
  const handleAddNote = (content: string) => {
    if (!selectedBusiness) return;
    const newNote: FinancialNote = { id: uuidv4(), content };
    setUserData(d => ({...d!, financialNotes: { ...d!.financialNotes, [selectedBusiness.id]: [...d!.financialNotes[selectedBusiness.id], newNote] }}));
  };
  const handleUpdateNote = (id: string, content: string) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, financialNotes: { ...d!.financialNotes, [selectedBusiness.id]: d!.financialNotes[selectedBusiness.id].map(n => n.id === id ? { ...n, content } : n) }}));
  };
  const handleRemoveNote = (id: string) => {
    if (!selectedBusiness) return;
    setUserData(d => ({...d!, financialNotes: { ...d!.financialNotes, [selectedBusiness.id]: d!.financialNotes[selectedBusiness.id].filter(n => n.id !== id) }}));
  };

  // --- DOUBLE-ENTRY CORE LOGIC ---
  const addJournalAndTransactions = useCallback((entryData: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>, primaryAccountId: string) => {
    if (!selectedBusiness) return;
    
    // FIX: Move newJournalEntry definition outside of setUserData callback to make it available in the return statement's scope.
    const now = new Date().toISOString();
    const newJournalEntry: JournalEntry = {
      ...entryData,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
    };

    setUserData(d => {
      
      const newTransactions = newJournalEntry.legs.map(leg => ({
        id: uuidv4(),
        journalId: newJournalEntry.id,
        date: newJournalEntry.date,
        description: leg.description || newJournalEntry.description,
        amount: leg.amount,
        type: leg.type,
        categoryId: leg.categoryId,
        accountId: primaryAccountId, // All legs are associated with the primary cash account for single-entry view
        status: 'classified' as const,
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
        reconciliationStatus: 'uncleared' as const,
      }));

      const businessTxs = d!.transactions[selectedBusiness.id] || [];
      const businessJournals = d!.journalEntries[selectedBusiness.id] || [];

      return {
        ...d!,
        transactions: { ...d!.transactions, [selectedBusiness.id]: [...newTransactions, ...businessTxs] },
        journalEntries: { ...d!.journalEntries, [selectedBusiness.id]: [newJournalEntry, ...businessJournals] },
      };
    });

    return newJournalEntry.id;
  }, [selectedBusiness]);

  // --- TRANSACTION CRUD (REFACTORED) ---
  const handleAddTransaction = useCallback(async (newTxData: Omit<Transaction, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'reconciliationStatus'>) => {
    if (!selectedBusiness || !userData) return;

    const category = userData.categories[selectedBusiness.id].find(c => c.id === newTxData.categoryId);
    if (!category) return;

    // --- Standard Expense/Revenue Entry ---
    if (newTxData.type === 'debit') { // Expense
        addJournalAndTransactions({
            date: newTxData.date,
            description: newTxData.description,
            isReversal: false,
            legs: [
                { id: uuidv4(), categoryId: newTxData.categoryId, type: 'debit', amount: newTxData.amount },
                { id: uuidv4(), categoryId: newTxData.accountId, type: 'credit', amount: newTxData.amount }
            ]
        }, newTxData.accountId);
    } else { // Revenue
         addJournalAndTransactions({
            date: newTxData.date,
            description: newTxData.description,
            isReversal: false,
            legs: [
                { id: uuidv4(), categoryId: newTxData.accountId, type: 'debit', amount: newTxData.amount },
                { id: uuidv4(), categoryId: newTxData.categoryId, type: 'credit', amount: newTxData.amount }
            ]
        }, newTxData.accountId);
    }
    
    // --- INVENTORY LOGIC ---
    if (selectedBusiness.businessType === 'retail' && newTxData.inventoryItemId && newTxData.quantity && newTxData.quantity > 0) {
        setUserData(d => {
            const newInventoryItems = [...(d!.inventoryItems?.[selectedBusiness.id] || [])];
            const itemIndex = newInventoryItems.findIndex(item => item.id === newTxData.inventoryItemId);
            
            if (itemIndex > -1) {
                const item = newInventoryItems[itemIndex];
                
                if (newTxData.type === 'credit') { // Sale of inventory
                    newInventoryItems[itemIndex] = { ...item, quantityOnHand: item.quantityOnHand - newTxData.quantity };

                    const cogsCategoryId = d!.categories[selectedBusiness.id].find(c => c.name === 'Cost of Goods Sold')?.id;
                    const inventoryCategoryId = d!.categories[selectedBusiness.id].find(c => c.name === 'Inventory')?.id;
                    
                    if (cogsCategoryId && inventoryCategoryId) {
                        const costOfSale = item.purchasePrice * newTxData.quantity;
                        addJournalAndTransactions({
                            date: newTxData.date,
                            description: `COGS for sale of ${item.name} (x${newTxData.quantity})`,
                            isReversal: false,
                            legs: [
                                { id: uuidv4(), categoryId: cogsCategoryId, type: 'debit', amount: costOfSale },
                                { id: uuidv4(), categoryId: inventoryCategoryId, type: 'credit', amount: costOfSale }
                            ]
                        }, newTxData.accountId);
                    }
                } else if (newTxData.type === 'debit') { // Purchase of inventory
                     const inventoryCategoryId = d!.categories[selectedBusiness.id].find(c => c.name === 'Inventory')?.id;
                     if (newTxData.categoryId === inventoryCategoryId) {
                        newInventoryItems[itemIndex] = { ...item, quantityOnHand: item.quantityOnHand + newTxData.quantity };
                     }
                }
            }
            return { ...d!, inventoryItems: { ...d!.inventoryItems, [selectedBusiness.id]: newInventoryItems } };
        });
    }

  }, [selectedBusiness, userData, addJournalAndTransactions]);

  const handleUpdateTransaction = (updatedTx: Transaction) => {
    if (!selectedBusiness || !updatedTx.journalId) return;

    // Create a reversing entry for the original journal
    const originalJournal = currentBusinessData.journalEntries.find(je => je.id === updatedTx.journalId);
    if (!originalJournal) return;

    addJournalAndTransactions({
      date: originalJournal.date,
      description: `Reversal for: ${originalJournal.description}`,
      isReversal: true,
      reversesJournalEntryId: originalJournal.id,
      legs: originalJournal.legs.map(leg => ({ ...leg, type: leg.type === 'debit' ? 'credit' : 'debit' }))
    }, updatedTx.accountId);

    // Add the new, corrected transaction
    handleAddTransaction(updatedTx);
    
    // Mark old transaction as deleted for UI cleanup
    setUserData(d => ({ ...d!, transactions: { ...d!.transactions, [selectedBusiness.id]: d!.transactions[selectedBusiness.id].map(t => t.journalId === originalJournal.id ? { ...t, isDeleted: true } : t) }}));
  };

  const handleApplyAuditFixes = (fixes: { transactionId: string, newCategoryId: string }[]) => {
      if (!selectedBusiness) return;
      fixes.forEach(fix => {
          const originalTx = currentBusinessData.transactions.find(t => t.id === fix.transactionId);
          if (originalTx) {
              handleUpdateTransaction({ ...originalTx, categoryId: fix.newCategoryId });
          }
      });
      addToast({
        type: 'success',
        title: 'Audit fixes applied',
        message: `${fixes.length} transaction(s) have been successfully corrected!`,
      });
  };


  const handleDeleteTransaction = (id: string) => {
    if (!selectedBusiness) return;
    const txToDelete = currentBusinessData.transactions.find(t => t.id === id);
    if (!txToDelete?.journalId) return;

    const journalToReverse = currentBusinessData.journalEntries.find(je => je.id === txToDelete.journalId);
    if (!journalToReverse) return;
    
    addJournalAndTransactions({
      date: journalToReverse.date,
      description: `Reversal for: ${journalToReverse.description}`,
      isReversal: true,
      reversesJournalEntryId: journalToReverse.id,
      legs: journalToReverse.legs.map(leg => ({...leg, type: leg.type === 'debit' ? 'credit' : 'debit'}))
    }, txToDelete.accountId);
    
    setUserData(d => ({ ...d!, transactions: { ...d!.transactions, [selectedBusiness.id]: d!.transactions[selectedBusiness.id].map(t => t.journalId === journalToReverse.id ? { ...t, isDeleted: true } : t) }}));
  };
  const handleRestoreTransaction = (id: string) => {
      // This is complex with double-entry. For now, we prevent restoring and advise re-entry.
      addToast({
        type: 'warning',
        title: 'Restore not supported',
        message: "Restoring archived transactions is not supported in double-entry mode. Please re-enter the transaction if needed.",
      });
  };
  const handleToggleReconciliation = (id: string) => {
    if (!selectedBusiness) return;
    setUserData(d => ({ ...d!, transactions: { ...d!.transactions, [selectedBusiness.id]: d!.transactions[selectedBusiness.id].map(t => t.id === id ? { ...t, reconciliationStatus: t.reconciliationStatus === 'cleared' ? 'uncleared' : 'cleared' } : t) }}));
  };

  const handleUpdateTransactionSeries = (tx: Transaction, updates: Partial<Transaction>, mode: 'single' | 'future' | 'all') => {
      if (!selectedBusiness) return;
      
      setUserData(d => {
          const businessTxs = [...d!.transactions[selectedBusiness.id]];
          
          if (mode === 'single') {
              const index = businessTxs.findIndex(t => t.id === tx.id);
              if (index > -1) {
                  const updatedTx = { ...businessTxs[index], ...updates, recurringTransactionId: undefined, originalDate: businessTxs[index].date };
                  handleUpdateTransaction(updatedTx); // Use the new update logic
              }
          } else {
              const targetTxs = businessTxs.filter(t => {
                  if (t.recurringTransactionId !== tx.recurringTransactionId) return false;
                  if (mode === 'future') return new Date(t.date) >= new Date(tx.date);
                  return true; // 'all'
              });
              
              targetTxs.forEach(targetTx => {
                  const updatedTx = { ...targetTx, ...updates };
                  handleUpdateTransaction(updatedTx);
              });
          }

          // Note: handleUpdateTransaction modifies state, so we don't return a new state here.
          // This might need refinement depending on React's batching behavior.
          return d!;
      });
  };

  const handleDeleteTransactionSeries = (tx: Transaction, mode: 'single' | 'future' | 'all') => {
      if (!selectedBusiness) return;

      const shouldDelete = (targetTx: Transaction) => {
          if (targetTx.recurringTransactionId !== tx.recurringTransactionId) return false;
          if (mode === 'single') return targetTx.id === tx.id;
          if (mode === 'future') return new Date(targetTx.date) >= new Date(tx.date);
          return true; // 'all'
      };

      currentBusinessData.transactions.forEach(t => {
          if (shouldDelete(t)) {
              handleDeleteTransaction(t.id);
          }
      });
  };
  
  // --- BULK OPERATIONS ---
  const handleBulkAddTransactions = (newTxs: Omit<Transaction, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'reconciliationStatus'>[]) => {
      newTxs.forEach(tx => handleAddTransaction(tx));
  };
   const handleBulkAddCategories = (names: string[]) => {
        if (!selectedBusiness) return;
        const newCategories = names.map(name => ({ id: uuidv4(), name, type: AccountType.Expense, cashFlowActivity: 'operating' as const }));
        setUserData(d => ({ ...d!, categories: { ...d!.categories, [selectedBusiness.id]: [...d!.categories[selectedBusiness.id], ...newCategories] }}));
   };
    const handleBulkAddFullCategories = (newCatsData: Omit<Category, 'id'>[]) => {
        if (!selectedBusiness) return;
        const newCategories = newCatsData.map(catData => ({ ...catData, id: uuidv4() }));
        setUserData(d => ({ ...d!, categories: { ...d!.categories, [selectedBusiness.id]: [...d!.categories[selectedBusiness.id], ...newCategories] }}));
    };
   const handleBulkAddAccounts = (names: string[]) => {
       if (!selectedBusiness) return;
        const newAccounts = names.map(name => ({ id: uuidv4(), name }));
        setUserData(d => ({ ...d!, accounts: { ...d!.accounts, [selectedBusiness.id]: [...d!.accounts[selectedBusiness.id], ...newAccounts] }}));
   };
    const handleAddJournalEntry = (lines: { categoryId: string, description: string, debit: number, credit: number, date: string }[]) => {
        if (!selectedBusiness || !currentBusinessData.accounts.length) return;
        
        const journalLegs: JournalLeg[] = lines.map(line => ({
            id: uuidv4(),
            categoryId: line.categoryId,
            amount: line.debit > 0 ? line.debit : line.credit,
            type: line.debit > 0 ? 'debit' : 'credit',
        }));
        
        addJournalAndTransactions({
            date: lines[0].date,
            description: lines[0].description,
            isReversal: false,
            legs: journalLegs
        }, currentBusinessData.accounts[0].id);
    };
    
    const handleBulkUpdateTransactions = (ids: string[], updates: Partial<Omit<Transaction, 'id'>>) => {
        if (!selectedBusiness) return;
        ids.forEach(id => {
            const tx = currentBusinessData.transactions.find(t => t.id === id);
            if (tx) {
                handleUpdateTransaction({ ...tx, ...updates });
            }
        });
    };

  // --- RECURRING TRANSACTIONS ---
    const handleAddRecurringTransaction = (newRtData: Omit<RecurringTransaction, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted'>, endCondition: 'date' | 'occurrences') => {
      if (!selectedBusiness) return;
      const now = new Date().toISOString();
      const newRt: RecurringTransaction = {
          ...newRtData,
          id: uuidv4(),
          createdAt: now,
          updatedAt: now,
          isDeleted: false,
          endDate: endCondition === 'date' ? newRtData.endDate : undefined,
          totalOccurrences: endCondition === 'occurrences' ? newRtData.totalOccurrences : undefined,
      };
      setUserData(d => ({ ...d!, recurringTransactions: { ...d!.recurringTransactions, [selectedBusiness.id]: [...(d!.recurringTransactions[selectedBusiness.id] || []), newRt] }}));
  };
  const handleUpdateRecurringTransaction = (updatedRt: RecurringTransaction, endCondition: 'date' | 'occurrences') => {
      if (!selectedBusiness) return;
      const now = new Date().toISOString();
      const finalRt = {
          ...updatedRt,
          updatedAt: now,
          endDate: endCondition === 'date' ? updatedRt.endDate : undefined,
          totalOccurrences: endCondition === 'occurrences' ? updatedRt.totalOccurrences : undefined,
      };
      setUserData(d => ({ ...d!, recurringTransactions: { ...d!.recurringTransactions, [selectedBusiness.id]: (d!.recurringTransactions[selectedBusiness.id] || []).map(rt => rt.id === finalRt.id ? finalRt : rt) }}));
  };
  const handleDeleteRecurringTransaction = (id: string) => {
      if (!selectedBusiness) return;
      setUserData(d => ({ ...d!, recurringTransactions: { ...d!.recurringTransactions, [selectedBusiness.id]: (d!.recurringTransactions[selectedBusiness.id] || []).map(rt => rt.id === id ? { ...rt, isDeleted: true } : rt) }}));
  };
  
  // Auto-generation of recurring transactions
  useEffect(() => {
    if (!selectedBusiness || !userData) return;

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const recurringTxsForBusiness = currentBusinessData.recurringTransactions.filter(rt => !rt.isDeleted);
    const updatedRecurringTxs: RecurringTransaction[] = [];

    recurringTxsForBusiness.forEach(rt => {
        let lastGenerated = rt.lastGeneratedDate ? new Date(rt.lastGeneratedDate) : new Date(rt.startDate);
        let occurrences = rt.occurrencesGenerated || 0;
        let nextDueDate = new Date(rt.startDate);
        if(rt.lastGeneratedDate) {
            nextDueDate = new Date(rt.lastGeneratedDate);
            switch (rt.frequency) {
                case 'daily': nextDueDate.setDate(nextDueDate.getDate() + 1); break;
                case 'weekly': nextDueDate.setDate(nextDueDate.getDate() + 7); break;
                case 'monthly': nextDueDate.setMonth(nextDueDate.getMonth() + 1); break;
                case 'quarterly': nextDueDate.setMonth(nextDueDate.getMonth() + 3); break;
                case 'yearly': nextDueDate.setFullYear(nextDueDate.getFullYear() + 1); break;
            }
        } else {
             nextDueDate = new Date(rt.startDate);
        }

        while (nextDueDate <= today) {
            if (rt.endDate && nextDueDate > new Date(rt.endDate)) break;
            if (rt.totalOccurrences && occurrences >= rt.totalOccurrences) break;

            const txData = { ...rt, date: nextDueDate.toISOString().split('T')[0], recurringTransactionId: rt.id };
            handleAddTransaction(txData);
            
            lastGenerated = new Date(nextDueDate);
            occurrences++;
            
            switch (rt.frequency) {
                case 'daily': nextDueDate.setDate(nextDueDate.getDate() + 1); break;
                case 'weekly': nextDueDate.setDate(nextDueDate.getDate() + 7); break;
                case 'monthly': nextDueDate.setMonth(nextDueDate.getMonth() + 1); break;
                case 'quarterly': nextDueDate.setMonth(nextDueDate.getMonth() + 3); break;
                case 'yearly': nextDueDate.setFullYear(nextDueDate.getFullYear() + 1); break;
            }
        }
        
        if (occurrences > (rt.occurrencesGenerated || 0)) {
            updatedRecurringTxs.push({ ...rt, lastGeneratedDate: lastGenerated.toISOString().split('T')[0], occurrencesGenerated: occurrences });
        }
    });

    if (updatedRecurringTxs.length > 0) {
      setUserData(d => {
        const finalUpdatedRecTxs = [...(d!.recurringTransactions[selectedBusiness.id] || [])];
        finalUpdatedRecTxs.forEach((origRt, index) => {
            const updatedVersion = updatedRecurringTxs.find(uRt => uRt.id === origRt.id);
            if (updatedVersion) {
                finalUpdatedRecTxs[index] = updatedVersion;
            }
        });
        
        return {
          ...d!,
          recurringTransactions: { ...d!.recurringTransactions, [selectedBusiness.id]: finalUpdatedRecTxs }
        };
      });
    }
  }, [selectedBusiness?.id, userData?.businesses]); // Rerun when business changes or on load

    // --- FIXED ASSET & DEPRECIATION ---
    const handleAddFixedAsset = (newAssetData: Omit<FixedAsset, 'id'>) => {
        if (!selectedBusiness) return;
        const newAsset: FixedAsset = { id: uuidv4(), ...newAssetData };
        setUserData(d => ({ ...d!, fixedAssets: { ...d!.fixedAssets, [selectedBusiness.id]: [...(d!.fixedAssets?.[selectedBusiness.id] || []), newAsset] } }));
    };
    const handleUpdateFixedAsset = (updatedAsset: FixedAsset) => {
        if (!selectedBusiness) return;
        setUserData(d => ({ ...d!, fixedAssets: { ...d!.fixedAssets, [selectedBusiness.id]: (d!.fixedAssets?.[selectedBusiness.id] || []).map(fa => fa.id === updatedAsset.id ? updatedAsset : fa) } }));
    };
    const handleRemoveFixedAsset = (id: string) => {
        if (!selectedBusiness) return;
        setUserData(d => ({ ...d!, fixedAssets: { ...d!.fixedAssets, [selectedBusiness.id]: (d!.fixedAssets?.[selectedBusiness.id] || []).filter(fa => fa.id !== id) } }));
    };

    // Auto-generation of depreciation journal entries
    useEffect(() => {
        if (!selectedBusiness || !userData) return;

        const depreciationExpenseCat = currentBusinessData.categories.find(c => c.name === 'Depreciation Expense');
        const accumulatedDepCat = currentBusinessData.categories.find(c => c.name === 'Accumulated Depreciation');
        if (!depreciationExpenseCat || !accumulatedDepCat) return;

        const today = new Date();

        currentBusinessData.fixedAssets.forEach(asset => {
            if (asset.usefulLife <= 0) return;
            const monthlyDepreciation = (asset.cost - asset.salvageValue) / (asset.usefulLife * 12);
            if (monthlyDepreciation <= 0) return;
            
            const acquisitionDate = new Date(asset.acquisitionDate);
            
            const journalledDepreciationEntries = currentBusinessData.journalEntries.filter(je => je.description.includes(`Depreciation for ${asset.name}`));

            let lastDepreciationDate: Date;
            if (journalledDepreciationEntries.length > 0) {
                 lastDepreciationDate = new Date(Math.max(...journalledDepreciationEntries.map(t => new Date(t.date).getTime())));
            } else {
                lastDepreciationDate = new Date(acquisitionDate.getFullYear(), acquisitionDate.getMonth(), 0);
            }
            
            let nextDepreciationDate = new Date(lastDepreciationDate.getFullYear(), lastDepreciationDate.getMonth() + 1, 1);
            nextDepreciationDate = new Date(nextDepreciationDate.getFullYear(), nextDepreciationDate.getMonth() + 1, 0); // End of next month

            while (nextDepreciationDate <= today && (journalledDepreciationEntries.length < asset.usefulLife * 12)) {
                const entryDate = nextDepreciationDate.toISOString().split('T')[0];
                const journalData = {
                    date: entryDate,
                    description: `Depreciation for ${asset.name}`,
                    isReversal: false,
                    legs: [
                        { id: uuidv4(), categoryId: depreciationExpenseCat.id, type: 'debit' as const, amount: monthlyDepreciation, description: `Depreciation for ${asset.name}`},
                        { id: uuidv4(), categoryId: accumulatedDepCat.id, type: 'credit' as const, amount: monthlyDepreciation, description: `Accumulated Depreciation for ${asset.name}`}
                    ]
                };
                addJournalAndTransactions(journalData, currentBusinessData.accounts[0].id);
                
                 nextDepreciationDate = new Date(nextDepreciationDate.getFullYear(), nextDepreciationDate.getMonth() + 2, 0); // End of next month
            }
        });

    }, [selectedBusiness?.id, userData?.businesses]);

    // --- INVENTORY ITEM CRUD ---
    const handleAddInventoryItem = (newItemData: Omit<InventoryItem, 'id'>) => {
        if (!selectedBusiness) return;
        const newItem: InventoryItem = { id: uuidv4(), ...newItemData };
        setUserData(d => ({ ...d!, inventoryItems: { ...d!.inventoryItems, [selectedBusiness.id]: [...(d!.inventoryItems?.[selectedBusiness.id] || []), newItem] } }));
    };
    const handleUpdateInventoryItem = (updatedItem: InventoryItem) => {
        if (!selectedBusiness) return;
        setUserData(d => ({ ...d!, inventoryItems: { ...d!.inventoryItems, [selectedBusiness.id]: (d!.inventoryItems?.[selectedBusiness.id] || []).map(item => item.id === updatedItem.id ? updatedItem : item) } }));
    };
    const handleRemoveInventoryItem = (id: string) => {
        if (!selectedBusiness) return;
        setUserData(d => ({ ...d!, inventoryItems: { ...d!.inventoryItems, [selectedBusiness.id]: (d!.inventoryItems?.[selectedBusiness.id] || []).filter(item => item.id !== id) } }));
    };
    
    // --- SERVICE ITEM CRUD ---
    const handleAddServiceItem = (newItemData: Omit<ServiceItem, 'id'>) => {
        if (!selectedBusiness) return;
        const newItem: ServiceItem = { id: uuidv4(), ...newItemData };
        setUserData(d => ({ ...d!, serviceItems: { ...d!.serviceItems, [selectedBusiness.id]: [...(d!.serviceItems?.[selectedBusiness.id] || []), newItem] } }));
    };
    const handleUpdateServiceItem = (updatedItem: ServiceItem) => {
        if (!selectedBusiness) return;
        setUserData(d => ({ ...d!, serviceItems: { ...d!.serviceItems, [selectedBusiness.id]: (d!.serviceItems?.[selectedBusiness.id] || []).map(item => item.id === updatedItem.id ? updatedItem : item) } }));
    };
    const handleRemoveServiceItem = (id: string) => {
        if (!selectedBusiness) return;
        setUserData(d => ({ ...d!, serviceItems: { ...d!.serviceItems, [selectedBusiness.id]: (d!.serviceItems?.[selectedBusiness.id] || []).filter(item => item.id !== id) } }));
    };


  // --- AI CLASSIFICATION EFFECT ---
  useEffect(() => {
    if (!selectedBusiness || !currentBusinessData.categories.length) return;

    const unclassified = currentBusinessData.transactions.filter(t => t.status === 'classifying');
    if (unclassified.length === 0) return;

    const classify = async () => {
        try {
            const results = await batchClassifyTransactions(unclassified, currentBusinessData.categories);
            setUserData(d => {
                const newTxs = [...d!.transactions[selectedBusiness.id]];
                results.forEach(res => {
                    const txIndex = newTxs.findIndex(t => t.id === res.id);
                    if (txIndex > -1) {
                        newTxs[txIndex] = { ...newTxs[txIndex], status: 'classified', categoryId: res.categoryId, aiConfidence: res.aiConfidence, aiSuggestions: res.aiSuggestions };
                    }
                });
                return { ...d!, transactions: { ...d!.transactions, [selectedBusiness.id]: newTxs } };
            });
        } catch (error) {
            console.error("Fallback to simple classification due to Gemini API error:", error);
            const uncategorizedId = currentBusinessData.categories.find(c => c.name === 'Uncategorized')?.id || '';
            const categoryNames = currentBusinessData.categories.map(c => c.name);
            const categoryMap = new Map(currentBusinessData.categories.map(c => [c.name, c.id]));
            
            setUserData(d => {
                const newTxs = [...d!.transactions[selectedBusiness.id]];
                unclassified.forEach(tx => {
                    const txIndex = newTxs.findIndex(t => t.id === tx.id);
                    if (txIndex > -1) {
                         const fallbackCategoryName = classifyWithFallback(tx.description, categoryNames);
                         const categoryId = categoryMap.get(fallbackCategoryName) || uncategorizedId;
                         newTxs[txIndex] = { ...newTxs[txIndex], status: 'classified', categoryId: categoryId, aiConfidence: 0.5 };
                    }
                });
                return { ...d!, transactions: { ...d!.transactions, [selectedBusiness.id]: newTxs } };
            });
        }
    };
    
    const timeoutId = setTimeout(classify, 500); // Debounce
    return () => clearTimeout(timeoutId);
  }, [currentBusinessData.transactions, currentBusinessData.categories, selectedBusiness]);


  const renderView = () => {
    switch (view) {
      case 'dashboard': return <Dashboard transactions={currentBusinessData.transactions} categories={currentBusinessData.categories} accounts={currentBusinessData.accounts} dashboardConfig={currentBusinessData.dashboardConfig} onUpdateDashboardConfig={handleUpdateDashboardConfig} />;
      // FIX: Added missing onDeleteRecurringTransaction prop
      case 'transactions': return <Transactions transactions={currentBusinessData.transactions} accounts={currentBusinessData.accounts} categories={currentBusinessData.categories} recurringTransactions={currentBusinessData.recurringTransactions} onAddTransaction={handleAddTransaction} onUpdateTransaction={handleUpdateTransaction} onDeleteTransaction={handleDeleteTransaction} onRestoreTransaction={handleRestoreTransaction} onAddRecurringTransaction={handleAddRecurringTransaction} onUpdateRecurringTransaction={handleUpdateRecurringTransaction} onDeleteRecurringTransaction={handleDeleteRecurringTransaction} onUpdateTransactionSeries={handleUpdateTransactionSeries} onDeleteTransactionSeries={handleDeleteTransactionSeries} onBulkAddTransactions={handleBulkAddTransactions} onBulkAddCategories={handleBulkAddCategories} onBulkAddAccounts={handleBulkAddAccounts} onToggleReconciliation={handleToggleReconciliation} onAddJournalEntry={handleAddJournalEntry} onBulkUpdateTransactions={handleBulkUpdateTransactions} onBulkAddFullCategories={handleBulkAddFullCategories} business={selectedBusiness} inventoryItems={currentBusinessData.inventoryItems} serviceItems={currentBusinessData.serviceItems} />;
      case 'inventory': return selectedBusiness?.businessType === 'retail' ? <Inventory inventoryItems={currentBusinessData.inventoryItems} onAddItem={handleAddInventoryItem} onUpdateItem={handleUpdateInventoryItem} onRemoveItem={handleRemoveInventoryItem} /> : <div>Inventory module not enabled for this business.</div>;
      case 'services': return selectedBusiness?.businessType === 'service' ? <Services serviceItems={currentBusinessData.serviceItems} onAddItem={handleAddServiceItem} onUpdateItem={handleUpdateServiceItem} onRemoveItem={handleRemoveServiceItem} /> : <div>Services module not enabled for this business.</div>;
      // FIX: Pass missing reportsConfig and onUpdateReportsConfig props to Reports component.
      case 'reports': return <Reports transactions={currentBusinessData.transactions} journalEntries={currentBusinessData.journalEntries} categories={currentBusinessData.categories} accounts={currentBusinessData.accounts} financialNotes={currentBusinessData.financialNotes} onAddNote={handleAddNote} onUpdateNote={handleUpdateNote} onRemoveNote={handleRemoveNote} taxConfig={currentBusinessData.taxConfig} selectedBusiness={selectedBusiness} pdfSettings={currentBusinessData.pdfSettings} fixedAssets={currentBusinessData.fixedAssets} reportsConfig={currentBusinessData.reportsConfig} onUpdateReportsConfig={handleUpdateReportsConfig} />;
      case 'insights': return <Insights transactions={currentBusinessData.transactions} categories={currentBusinessData.categories} accounts={currentBusinessData.accounts} onApplyAuditFixes={handleApplyAuditFixes} language={language} />;
      case 'comparative': return <ComparativeAnalysis transactions={userData.transactions[selectedBusiness!.id]} categories={userData.categories[selectedBusiness!.id]} />;
      case 'settings': return <Settings user={user} userData={userData} setUserData={setUserData} businesses={userData.businesses} onAddBusiness={handleAddBusiness} onUpdateBusiness={handleUpdateBusiness} onRemoveBusiness={handleRemoveBusiness} categories={currentBusinessData.categories} onAddCategory={handleAddCategory} onUpdateCategory={handleUpdateCategory} onRemoveCategory={handleRemoveCategory} accounts={currentBusinessData.accounts} onAddAccount={handleAddAccount} onUpdateAccount={handleUpdateAccount} onRemoveAccount={handleRemoveAccount} taxConfig={currentBusinessData.taxConfig} onUpdateTaxConfig={handleUpdateTaxConfig} onUpdateUser={handleUpdateUser} accessibilitySettings={userData.accessibilitySettings} onUpdateAccessibilitySettings={handleUpdateAccessibilitySettings} classificationRules={currentBusinessData.classificationRules} onAddRule={handleAddRule} onUpdateRule={handleUpdateRule} onRemoveRule={handleRemoveRule} fixedAssets={currentBusinessData.fixedAssets} onAddFixedAsset={handleAddFixedAsset} onUpdateFixedAsset={handleUpdateFixedAsset} onRemoveFixedAsset={handleRemoveFixedAsset} />;
      default: return <div>Not Found</div>;
    }
  };

  const localizationContextValue = { language, setLanguage: (lang: Language) => handleUpdateAccessibilitySettings({...accessibilitySettings, language: lang}), t };

  const renderAppContent = () => {
    if (isLoading) {
      return <Loading fullScreen text={t('loading.session')} />;
    }

    if (!user || !userData) {
      return authView === 'login' ? (
        <Login onLoginSuccess={handleSuccessfulLogin} onSwitchToSignUp={() => setAuthView('signup')} />
      ) : (
        <SignUp onSignUpSuccess={handleSuccessfulLogin} onSwitchToLogin={() => setAuthView('login')} />
      );
    }
    
    return (
      <div className={`flex h-screen bg-neutral-100 dark:bg-neutral-950 font-sans text-neutral-800 dark:text-neutral-200 ${theme}`}>
        <BackupReminderModal 
          isOpen={isBackupReminderVisible} 
          onClose={() => setBackupReminderVisible(false)}
          onGoToSettings={() => { setView('settings'); setBackupReminderVisible(false); }}
        />
        <Sidebar 
          activeView={view} 
          onNavigate={(newView) => {
            setView(newView);
            // Track view changes
            analyticsService.track('view_changed', {
              from_view: view,
              to_view: newView,
              user_id: user?.id
            });
          }} 
          isSidebarOpen={isSidebarOpen}
          selectedBusiness={selectedBusiness} 
        />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header
            user={user}
            onLogout={handleLogout}
            businesses={userData.businesses}
            selectedBusiness={selectedBusiness}
            onSelectBusiness={setSelectedBusiness}
            theme={theme}
            toggleTheme={toggleTheme}
            onToggleSidebar={() => setSidebarOpen(!isSidebarOpen)}
          />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <Suspense fallback={<Loading text={t('loading.view')} />}>
              {selectedBusiness ? renderView() : <div className="text-center"><p>{t('app.noBusiness')}</p><button onClick={() => setView('settings')} className="mt-4 px-4 py-2 bg-primary-600 text-white rounded-lg">{t('app.goToSettings')}</button></div>}
            </Suspense>
          </main>
        </div>
      </div>
    );
  };

  return (
    <LocalizationContext.Provider value={localizationContextValue}>
      <ErrorBoundary>
        {renderAppContent()}
      </ErrorBoundary>
    </LocalizationContext.Provider>
  );
};

const App: React.FC = () => {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
};

export default App;