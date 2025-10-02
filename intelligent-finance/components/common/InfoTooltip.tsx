import React from 'react';
import { InformationCircleIcon } from './icons';

export const InfoTooltip: React.FC<{ text: React.ReactNode }> = ({ text }) => (
    <div className="relative group inline-flex" aria-label="More information">
        <InformationCircleIcon className="h-4 w-4 text-neutral-400 cursor-help" />
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3 bg-neutral-800 text-white text-xs rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-30" role="tooltip">
            {text}
        </div>
    </div>
);
