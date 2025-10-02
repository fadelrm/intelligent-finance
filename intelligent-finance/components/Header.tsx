import React, { useState, useRef, useEffect } from 'react';
import { User, Business } from '../types';
import { SunIcon, MoonIcon, ChevronDownIcon, MenuIcon, LogoutIcon, BuildingStorefrontIcon } from './common/icons';
import { useLocalization } from '../App';

interface HeaderProps {
    user: User | null;
    onLogout: () => void;
    businesses: Business[];
    selectedBusiness: Business | null;
    onSelectBusiness: (business: Business) => void;
    theme: 'light' | 'dark';
    toggleTheme: () => void;
    onToggleSidebar: () => void;
}

export const Header: React.FC<HeaderProps> = ({
    user,
    onLogout,
    businesses,
    selectedBusiness,
    onSelectBusiness,
    theme,
    toggleTheme,
    onToggleSidebar,
}) => {
    const { t } = useLocalization();
    const [isBusinessDropdownOpen, setBusinessDropdownOpen] = useState(false);
    const [isUserDropdownOpen, setUserDropdownOpen] = useState(false);
    const businessDropdownRef = useRef<HTMLDivElement>(null);
    const userDropdownRef = useRef<HTMLDivElement>(null);

    const handleClickOutside = (event: MouseEvent) => {
        if (businessDropdownRef.current && !businessDropdownRef.current.contains(event.target as Node)) {
            setBusinessDropdownOpen(false);
        }
        if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
            setUserDropdownOpen(false);
        }
    };

    useEffect(() => {
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelectBusiness = (business: Business) => {
        onSelectBusiness(business);
        setBusinessDropdownOpen(false);
    };

    const UserAvatar: React.FC<{ user: User | null }> = ({ user }) => {
        if (user?.profilePicture) {
            return <img src={user.profilePicture} alt="Profile" className="h-9 w-9 rounded-full object-cover" />;
        }
        return (
            <div className="h-9 w-9 bg-neutral-200 dark:bg-neutral-700 rounded-full flex items-center justify-center font-bold text-neutral-600 dark:text-neutral-300">
                {user?.email?.[0].toUpperCase()}
            </div>
        );
    };

    return (
        <header className="h-20 flex-shrink-0 flex items-center justify-between px-4 sm:px-6 lg:px-8 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 no-print">
            <div className="flex items-center">
                <button onClick={onToggleSidebar} className="mr-4 text-neutral-500 dark:text-neutral-400">
                    <MenuIcon className="h-6 w-6" />
                </button>
                {/* Business Selector */}
                <div className="relative" ref={businessDropdownRef}>
                    <button
                        onClick={() => setBusinessDropdownOpen(!isBusinessDropdownOpen)}
                        className="flex items-center space-x-2 p-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    >
                        <BuildingStorefrontIcon className="h-6 w-6 text-primary-500"/>
                        <span className="font-semibold text-neutral-800 dark:text-neutral-100 hidden sm:inline">{selectedBusiness?.name || t('header.noBusiness')}</span>
                        <ChevronDownIcon className={`h-4 w-4 text-neutral-500 transition-transform ${isBusinessDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isBusinessDropdownOpen && (
                        <div className="absolute top-full mt-2 w-64 bg-white dark:bg-neutral-800 rounded-lg shadow-lg border dark:border-neutral-700 z-10">
                            <div className="p-2">
                                {businesses.map(business => (
                                    <button
                                        key={business.id}
                                        onClick={() => handleSelectBusiness(business)}
                                        className={`w-full text-left px-3 py-2 text-sm rounded-md ${
                                            selectedBusiness?.id === business.id
                                                ? 'bg-primary-500 text-white'
                                                : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                                        }`}
                                    >
                                        {business.name}
                                    </button>
                                ))}
                                {businesses.length === 0 && <div className="px-3 py-2 text-sm text-neutral-500">{t('header.noBusinessesFound')}</div>}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-center space-x-4">
                {/* Theme Toggle */}
                <button onClick={toggleTheme} className="p-2 rounded-full text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800">
                    {theme === 'light' ? <MoonIcon className="h-6 w-6" /> : <SunIcon className="h-6 w-6" />}
                </button>

                {/* User Dropdown */}
                <div className="relative" ref={userDropdownRef}>
                    <button onClick={() => setUserDropdownOpen(!isUserDropdownOpen)} className="flex items-center space-x-2">
                         <UserAvatar user={user} />
                        <div className="hidden sm:flex flex-col items-start">
                            <span className="text-sm font-medium text-neutral-800 dark:text-neutral-100">{user?.name || user?.email}</span>
                        </div>
                    </button>

                    {isUserDropdownOpen && (
                         <div className="absolute top-full right-0 mt-2 w-48 bg-white dark:bg-neutral-800 rounded-lg shadow-lg border dark:border-neutral-700 z-10">
                             <div className="p-1">
                                <button
                                    onClick={() => { onLogout(); setUserDropdownOpen(false); }}
                                    className="w-full flex items-center px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/50 rounded-md"
                                >
                                    <LogoutIcon className="h-5 w-5 mr-2" />
                                    {t('header.logout')}
                                </button>
                             </div>
                         </div>
                    )}
                </div>
            </div>
        </header>
    );
};