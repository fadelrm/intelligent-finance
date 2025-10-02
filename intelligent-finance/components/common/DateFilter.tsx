import React from 'react';

interface DateFilterProps {
    activeFilter: string;
    startDate: string;
    endDate: string;
    onFilterChange: (params: { startDate: string; endDate: string; activeFilter: string }) => void;
}

const formatDateForInput = (date: Date) => date.toISOString().split('T')[0];

export const DateFilter: React.FC<DateFilterProps> = ({ activeFilter, startDate, endDate, onFilterChange }) => {
    const filters = [{ label: '7D', value: 7 }, { label: '14D', value: 14 }, { label: '30D', value: 30 }, { label: '90D', value: 90 }];

    const handleQuickFilterClick = (days: number) => {
        const newEndDate = new Date();
        const newStartDate = new Date();
        newStartDate.setDate(newEndDate.getDate() - (days - 1));
        
        onFilterChange({
            startDate: formatDateForInput(newStartDate),
            endDate: formatDateForInput(newEndDate),
            activeFilter: `${days}d`,
        });
    };

    const handleCustomDateChange = (date: string, type: 'start' | 'end') => {
        const newDates = {
            startDate: type === 'start' ? date : startDate,
            endDate: type === 'end' ? date : endDate,
        };
        
        // Ensure start date is not after end date
        if (new Date(newDates.startDate) > new Date(newDates.endDate)) {
            if (type === 'start') newDates.endDate = newDates.startDate;
            else newDates.startDate = newDates.endDate;
        }

        onFilterChange({
            ...newDates,
            activeFilter: 'custom',
        });
    };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-neutral-100 dark:bg-neutral-800/50 p-1 rounded-lg">
                {filters.map(f => (
                    <button 
                        key={f.value} 
                        onClick={() => handleQuickFilterClick(f.value)}
                        className={`px-3 py-1 text-sm font-medium rounded-md transition-colors ${activeFilter === `${f.value}d` ? 'bg-white dark:bg-neutral-700 text-primary-600 dark:text-primary-400 shadow-sm' : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700/50'}`}
                    >
                        {f.label}
                    </button>
                ))}
            </div>
            <div className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
                <input 
                    type="date" 
                    value={startDate} 
                    onChange={e => handleCustomDateChange(e.target.value, 'start')}
                    className="bg-neutral-100 dark:bg-neutral-800/50 p-1.5 rounded-lg border-neutral-300 dark:border-neutral-700 focus:ring-2 focus:ring-primary-500"
                />
                <span className="text-neutral-400">to</span>
                <input 
                    type="date" 
                    value={endDate} 
                    onChange={e => handleCustomDateChange(e.target.value, 'end')}
                    className="bg-neutral-100 dark:bg-neutral-800/50 p-1.5 rounded-lg border-neutral-300 dark:border-neutral-700 focus:ring-2 focus:ring-primary-500"
                />
            </div>
        </div>
    );
};
