// types.ts

export interface User {
    id: string;
    email: string;
    name: string;
    profilePicture?: string;
}

export interface Business {
    id: string;
    name: string;
    businessType: 'service' | 'retail';
}

export interface Account {
    id: string;
    name: string;
}

export enum AccountType {
    Revenue = 'Revenue',
    Expense = 'Expense',
    Asset = 'Asset',
    Liability = 'Liability',
    Equity = 'Equity',
}

export interface Category {
    id: string;
    name: string;
    type: AccountType;
    classification?: 'current' | 'non-current';
    cashFlowActivity?: 'operating' | 'investing' | 'financing';
    isContraAsset?: boolean;
}

export interface TransactionSplit {
    id: string;
    categoryId: string;
    amount: number;
    description?: string;
}

export interface Transaction {
    id: string;
    date: string;
    description: string;
    amount: number;
    type: 'credit' | 'debit';
    categoryId: string;
    accountId: string;
    status: 'classifying' | 'unclassified' | 'classified';
    createdAt: string;
    updatedAt: string;
    isDeleted: boolean;
    reconciliationStatus: 'cleared' | 'uncleared';
    recurringTransactionId?: string;
    originalDate?: string;
    splits?: TransactionSplit[];
    aiConfidence?: number;
    aiSuggestions?: string[];
    journalId?: string;
    attachment?: {
        name: string;
        type: string;
        data: string; // Base64 encoded
    };
    inventoryItemId?: string;
    serviceItemId?: string;
    quantity?: number;
}

export interface RecurringTransaction {
    id: string;
    description: string;
    amount: number;
    type: 'credit' | 'debit';
    categoryId: string;
    accountId: string;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
    startDate: string;
    endDate?: string;
    lastGeneratedDate?: string;
    totalOccurrences?: number;
    occurrencesGenerated?: number;
    createdAt: string;
    updatedAt: string;
    isDeleted: boolean;
}

export interface JournalLeg {
    id: string;
    categoryId: string;
    amount: number;
    type: 'debit' | 'credit';
    description?: string;
}

export interface JournalEntry {
    id: string;
    date: string;
    description: string;
    createdAt: string;
    updatedAt: string;
    isReversal: boolean;
    reversesJournalEntryId?: string;
    legs: JournalLeg[];
}

export interface AuditLog {
    id: string;
    timestamp: string;
    userId: string;
    businessId: string;
    entityType: 'transaction' | 'journal_entry' | 'category' | 'account' | 'business' | 'user' | 'note';
    entityId: string;
    action: 'create' | 'update' | 'delete' | 'reversal';
    details: string;
}

export interface AuditFinding {
    transactionId: string;
    issue: string;
    suggestion: string;
    reasoning: string;
    recommendedCategoryId: string;
}


export interface FinancialNote {
    id: string;
    content: string;
}

export interface TaxConfig {
    isEnabled: boolean;
    name: string;
    rate: number;
}

export interface PdfSettings {
    headerLine1: string;
    headerLine2: string;
    footerLine1: string;
}

export interface DashboardWidget {
    id: string;
    type: string;
    isVisible: boolean;
}

export interface DashboardConfig {
    widgets: DashboardWidget[];
}

export interface ReportsConfig {
    keyMetricIds: string[];
}

export interface ClassificationRule {
    id: string;
    condition: 'contains' | 'equals' | 'startsWith';
    keyword: string;
    categoryId: string;
}

export interface FixedAsset {
    id: string;
    name: string;
    categoryId: string;
    acquisitionDate: string;
    cost: number;
    salvageValue: number;
    usefulLife: number; // in years
    depreciationMethod: 'straight-line';
}

export interface InventoryItem {
    id: string;
    name: string;
    sku: string;
    quantityOnHand: number;
    purchasePrice: number;
    salePrice: number;
}

export interface ServiceItem {
    id: string;
    name: string;
    sku: string;
    defaultPrice: number;
    description?: string;
}

export interface AccessibilitySettings {
    fontSize: 'small' | 'medium' | 'large';
    highContrast: boolean;
    reduceMotion: boolean;
    language: 'en' | 'id';
}

export interface BackupPrefs {
    frequency: 'daily' | 'weekly' | 'monthly' | 'never';
    lastBackup: string | null;
}

export interface PdfExportBranding {
    themeColor: string;
    logoDataUrl?: string;
}

export interface PdfExportOptions {
    reportsToInclude: string[];
    branding: PdfExportBranding;
    reportTitle: string;
    preparedFor: string;
    preparedBy: string;
    orientation: 'portrait' | 'landscape';
}

export interface UserData {
    businesses: Business[];
    accounts: { [businessId: string]: Account[] };
    categories: { [businessId: string]: Category[] };
    transactions: { [businessId: string]: Transaction[] };
    journalEntries: { [businessId: string]: JournalEntry[] }; // New: Source of truth
    recurringTransactions: { [businessId: string]: RecurringTransaction[] };
    financialNotes: { [businessId: string]: FinancialNote[] };
    taxConfig: { [businessId: string]: TaxConfig };
    pdfSettings: { [businessId: string]: PdfSettings };
    dashboardConfig: { [businessId: string]: DashboardConfig };
    reportsConfig: { [businessId: string]: ReportsConfig };
    classificationRules: { [businessId: string]: ClassificationRule[] };
    fixedAssets: { [businessId: string]: FixedAsset[] };
    inventoryItems: { [businessId: string]: InventoryItem[] };
    serviceItems: { [businessId: string]: ServiceItem[] };
    auditLog: AuditLog[]; // New: Immutable log
    accessibilitySettings: AccessibilitySettings;
    geminiApiKey: string;
    openrouterApiKey: string;
    aiProvider: 'gemini' | 'openrouter';
    aiModel: string;
}

export type AIProvider = 'gemini' | 'openrouter';

export interface AIModel {
    id: string;
    name: string;
    provider: AIProvider;
    description?: string;
}