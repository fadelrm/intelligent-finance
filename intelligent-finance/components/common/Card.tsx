import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  titleClassName?: string;
  contentClassName?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '', title, titleClassName, contentClassName }) => {
  return (
    <div className={`bg-white dark:bg-neutral-900 rounded-2xl shadow-sm border border-neutral-200 dark:border-neutral-800 overflow-hidden ${className}`}>
      {title && (
        <div className={`px-6 pt-5 pb-4 ${titleClassName}`}>
          <h3 className="font-semibold text-lg text-neutral-800 dark:text-neutral-100">{title}</h3>
        </div>
      )}
      <div className={`p-6 ${contentClassName}`}>
        {children}
      </div>
    </div>
  );
};