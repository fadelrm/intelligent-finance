// A very simple keyword-based fallback classifier

const categoryKeywords: { [category: string]: string[] } = {
    'Project Revenue': ['project', 'payment', 'milestone', 'invoice'],
    'Retainer Revenue': ['retainer', 'monthly fee'],
    'Salaries & Wages': ['salary', 'payroll', 'wages'],
    'Office Rent': ['rent', 'lease', 'office space'],
    'Software Subscriptions': ['saas', 'adobe', 'figma', 'notion', 'subscription', 'aws', 'gcp'],
    'Marketing & Advertising': ['ads', 'google ads', 'facebook ads', 'marketing', 'campaign'],
    'Utilities': ['internet', 'electricity', 'pln', 'wifi', 'utilities'],
    'Office Supplies': ['supplies', 'stationery', 'office depot'],
    'Client Entertainment': ['lunch', 'dinner', 'entertainment', 'client meeting'],
    'Owner Investment': ['investment', 'capital', 'injection'],
    'Owner Drawings': ['drawing', 'prive', 'withdrawal'],
    'Bank Loan': ['loan', 'repayment', 'bank loan'],
    'Computer Equipment': ['laptop', 'macbook', 'computer', 'monitor'],
};

export const classifyWithFallback = (description: string, categories: string[]): string => {
    const lowerDesc = description.toLowerCase();
    
    for (const category of categories) {
        const keywords = categoryKeywords[category];
        if (keywords) {
            for (const keyword of keywords) {
                if (lowerDesc.includes(keyword)) {
                    return category;
                }
            }
        }
    }
    
    return 'Uncategorized';
};
