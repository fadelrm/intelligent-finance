import { UserData, AccountType, DashboardWidget, Category, Transaction, ServiceItem, RecurringTransaction, FixedAsset, JournalEntry } from './types';
import { v4 as uuidv4 } from 'uuid';

const defaultWidgets: DashboardWidget[] = [
    { id: 'kpiHealth', type: 'kpi', isVisible: true },
    { id: 'kpiCash', type: 'kpi', isVisible: true },
    { id: 'cashFlowChart', type: 'cashFlowChart', isVisible: true },
    { id: 'threeMonthChart', type: 'kpi', isVisible: true },
    { id: 'expenseBreakdown', type: 'expenseBreakdown', isVisible: true },
    { id: 'incomeBreakdown', type: 'incomeBreakdown', isVisible: true },
    { id: 'accountBalances', type: 'accountBalances', isVisible: true },
];


export const generateInitialUserData = (): UserData => {
  const businessId = uuidv4();
  const cashAccountId = uuidv4();
  const bankAccountId = uuidv4();
  const today = new Date();
  const now = today.toISOString();

  const categories: Category[] = [
    // Service specific
    { id: uuidv4(), name: 'Consulting Revenue', type: AccountType.Revenue, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Project Fees', type: AccountType.Revenue, cashFlowActivity: 'operating' },
    
    // Common
    { id: uuidv4(), name: 'Salaries & Wages', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Office Rent', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Software Subscriptions', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Marketing & Advertising', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Utilities', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Office Supplies', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: 'uncategorized', name: 'Uncategorized', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Owner Investment', type: AccountType.Equity, cashFlowActivity: 'financing' },
    { id: uuidv4(), name: 'Owner Drawings', type: AccountType.Equity, cashFlowActivity: 'financing' },
    { id: uuidv4(), name: 'Bank Loan', type: AccountType.Liability, classification: 'non-current', cashFlowActivity: 'financing' },
    { id: uuidv4(), name: 'Computer Equipment', type: AccountType.Asset, classification: 'non-current', cashFlowActivity: 'investing' },
    { id: uuidv4(), name: 'Depreciation Expense', type: AccountType.Expense, cashFlowActivity: 'operating' },
    { id: uuidv4(), name: 'Accumulated Depreciation', type: AccountType.Asset, classification: 'non-current', cashFlowActivity: 'investing', isContraAsset: true },
  ];

  const categoryMap = new Map(categories.map(c => [c.name, c.id]));
  
  const serviceItems: ServiceItem[] = [
      { id: uuidv4(), name: 'Standard Website Design', sku: 'WEB-STD', defaultPrice: 75_000_000, description: '5-page responsive website design and development.' },
      { id: uuidv4(), name: 'Monthly SEO Retainer', sku: 'SEO-RET', defaultPrice: 25_000_000, description: 'Ongoing SEO services.' },
      { id: uuidv4(), name: 'Hourly Consulting', sku: 'CON-HR', defaultPrice: 1_500_000, description: 'Strategic business consulting.' },
  ];
  const serviceMap = new Map(serviceItems.map(s => [s.name, s]));

  const recurringTransactions: RecurringTransaction[] = [
    {
        id: uuidv4(),
        description: 'Software Subscriptions (Adobe, Figma, etc)',
        amount: 5_000_000,
        type: 'debit',
        categoryId: categoryMap.get('Software Subscriptions')!,
        accountId: bankAccountId,
        frequency: 'monthly',
        startDate: new Date(today.getFullYear() - 1, today.getMonth(), 5).toISOString().split('T')[0],
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
    },
    {
        id: uuidv4(),
        description: 'Monthly SEO Retainer - Client A',
        amount: 25_000_000,
        type: 'credit',
        categoryId: categoryMap.get('Consulting Revenue')!,
        accountId: bankAccountId,
        frequency: 'monthly',
        startDate: new Date(today.getFullYear(), today.getMonth() - 8, 10).toISOString().split('T')[0], // Starts in month 4 of our 12 month history
        createdAt: now,
        updatedAt: now,
        isDeleted: false,
    }
  ];

  const fixedAssets: FixedAsset[] = [
    {
        id: uuidv4(),
        name: 'Macbook Pro 16-inch for Design',
        categoryId: categoryMap.get('Computer Equipment')!,
        acquisitionDate: new Date(today.getFullYear() - 1, today.getMonth(), 15).toISOString().split('T')[0],
        cost: 45_000_000,
        salvageValue: 5_000_000,
        usefulLife: 3, // years
        depreciationMethod: 'straight-line',
    }
  ];

  const transactions: Transaction[] = [];
  const journalEntries: JournalEntry[] = [];

  const addJournalAndTransactions = (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>, primaryAccountId: string) => {
    const journalId = uuidv4();
    const newEntry: JournalEntry = { ...entry, id: journalId, createdAt: now, updatedAt: now };
    journalEntries.push(newEntry);
    
    newEntry.legs.forEach(leg => {
        const isPrimaryLeg = leg.categoryId === primaryAccountId || (leg.type === 'debit' && entry.legs.length === 2);
        const transaction: Transaction = {
            id: uuidv4(),
            journalId,
            date: newEntry.date,
            description: leg.description || newEntry.description,
            amount: leg.amount,
            type: leg.type,
            categoryId: leg.categoryId,
            accountId: primaryAccountId,
            status: 'classified',
            createdAt: now,
            updatedAt: now,
            isDeleted: false,
            reconciliationStatus: 'uncleared'
        };
        // For simple entries, push both legs as transactions for visibility in single-entry views
        if(newEntry.legs.length <= 2) {
             transactions.push(transaction);
        } else {
            // For complex entries (like COGS), only push the 'cash' part of the transaction
            if(isPrimaryLeg) {
                transactions.push(transaction);
            }
        }
    });
};
  
  // Initial Capital Injection of 1 Billion
   addJournalAndTransactions({
        date: new Date(today.getFullYear() - 1, today.getMonth(), 1).toISOString().split('T')[0],
        description: 'Initial Owner Investment',
        isReversal: false,
        legs: [
            { id: uuidv4(), categoryId: bankAccountId, type: 'debit', amount: 103314229, description: 'Suntikan dana awal' },
            { id: uuidv4(), categoryId: categoryMap.get('Owner Investment')!, type: 'credit', amount: 103314229, description: 'Modal disetor' },
        ]
    }, bankAccountId);


  // Generate 12 months of data telling a growth story
  for (let i = 11; i >= 0; i--) {
    const month = today.getMonth() - i;
    const year = today.getFullYear();
    const randomDay = (max: number) => Math.floor(Math.random() * max) + 1;
    const date = (day: number) => new Date(year, month, day).toISOString().split('T')[0];

    // --- REVENUE (GROWING OVER TIME) ---
    if (i >= 9) { // Months 1-3
        const consultingHours = 10 + randomDay(10);
        const service = serviceMap.get('Hourly Consulting')!;
        const revenue = service.defaultPrice * consultingHours;
        addJournalAndTransactions({
            date: date(randomDay(28)),
            description: `Hourly Consulting: ${consultingHours} hours`,
            isReversal: false,
            legs: [
                { id: uuidv4(), categoryId: bankAccountId, type: 'debit', amount: revenue },
                { id: uuidv4(), categoryId: categoryMap.get('Consulting Revenue')!, type: 'credit', amount: revenue }
            ]
        }, bankAccountId);
    }
    
    if (i === 2) { // Month 10
        const project = serviceMap.get('Standard Website Design')!;
        addJournalAndTransactions({
            date: date(20),
            description: project.name,
            isReversal: false,
            legs: [
                 { id: uuidv4(), categoryId: bankAccountId, type: 'debit', amount: project.defaultPrice },
                 { id: uuidv4(), categoryId: categoryMap.get('Project Fees')!, type: 'credit', amount: project.defaultPrice }
            ]
        }, bankAccountId);
    }

    // --- EXPENSES (MANUAL & GROWING) ---
    let marketingSpend = 10_000_000 + (11 - i) * 1_500_000;
    let salarySpend = 30_000_000 + (i < 6 ? 20_000_000 : 0);

    if (salarySpend > 0) {
      addJournalAndTransactions({
          date: date(25), description: `Salaries for month`, isReversal: false,
          legs: [
              { id: uuidv4(), categoryId: categoryMap.get('Salaries & Wages')!, type: 'debit', amount: salarySpend },
              { id: uuidv4(), categoryId: bankAccountId, type: 'credit', amount: salarySpend }
          ]
      }, bankAccountId);
    }
    addJournalAndTransactions({
        date: date(3), description: 'Office Rent', isReversal: false,
        legs: [
            { id: uuidv4(), categoryId: categoryMap.get('Office Rent')!, type: 'debit', amount: 15_000_000 },
            { id: uuidv4(), categoryId: bankAccountId, type: 'credit', amount: 15_000_000 }
        ]
    }, bankAccountId);
    addJournalAndTransactions({
        date: date(15), description: 'Online Ads Campaign', isReversal: false,
        legs: [
            { id: uuidv4(), categoryId: categoryMap.get('Marketing & Advertising')!, type: 'debit', amount: marketingSpend },
            { id: uuidv4(), categoryId: bankAccountId, type: 'credit', amount: marketingSpend }
        ]
    }, bankAccountId);
  }

  return {
    businesses: [{ id: businessId, name: 'My First Business', businessType: 'service' }],
    accounts: {
      [businessId]: [ { id: cashAccountId, name: 'Cash on Hand' }, { id: bankAccountId, name: 'Bank BCA' } ],
    },
    categories: { [businessId]: categories },
    transactions: { [businessId]: transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()) },
    journalEntries: { [businessId]: journalEntries },
    recurringTransactions: { [businessId]: recurringTransactions },
    financialNotes: { [businessId]: [] },
    taxConfig: { [businessId]: { isEnabled: false, name: 'PPN', rate: 11 } },
    pdfSettings: {
      [businessId]: {
        headerLine1: '{{businessName}}', headerLine2: '{{reportTitle}}',
        footerLine1: 'Generated by InFin on {{generationDate}}',
      }
    },
    dashboardConfig: { [businessId]: { widgets: defaultWidgets } },
    reportsConfig: { [businessId]: { keyMetricIds: ['totalRevenue', 'totalExpenses', 'netIncome', 'profitMargin'] } },
    auditLog: [],
    accessibilitySettings: { fontSize: 'medium', highContrast: false, reduceMotion: false, language: 'id' },
    classificationRules: { [businessId]: [] },
    fixedAssets: { [businessId]: fixedAssets },
    inventoryItems: { [businessId]: [] },
    serviceItems: { [businessId]: serviceItems },
    geminiApiKey: '',
    openrouterApiKey: '',
    aiProvider: 'gemini' as const,
    aiModel: 'gemini-2.5-flash',
  };
};