import React from 'react';
import {
  ChartPieIcon,
  ArrowsRightLeftIcon,
  DocumentChartBarIcon,
  LightbulbIcon,
  PresentationChartLineIcon,
  Cog6ToothIcon,
  Logo,
  CubeIcon,
  ClipboardDocumentListIcon,
} from './common/icons';
import { Business } from '../types';
import { useLocalization } from '../App';

interface SidebarProps {
  activeView: string;
  onNavigate: (view: string) => void;
  isSidebarOpen: boolean;
  selectedBusiness: Business | null;
}

const NavItem: React.FC<{
  item: { view: string; label: string; icon: React.FC<any> };
  isActive: boolean;
  onClick: () => void;
  isSidebarOpen: boolean;
}> = ({ item, isActive, onClick, isSidebarOpen }) => {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      className={`flex items-center w-full px-4 py-3 text-sm font-medium rounded-lg transition-colors duration-150 ${
        isActive
          ? 'bg-primary-500 text-white shadow-lg'
          : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
      } ${!isSidebarOpen && 'justify-center'}`}
      title={!isSidebarOpen ? item.label : undefined}
    >
      <Icon className={`h-6 w-6 shrink-0 ${isSidebarOpen ? 'mr-4' : ''}`} />
      {isSidebarOpen && <span className="whitespace-nowrap">{item.label}</span>}
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({ activeView, onNavigate, isSidebarOpen, selectedBusiness }) => {
  const { t } = useLocalization();
  
  const navItems = [
    { view: 'dashboard', label: t('sidebar.dashboard'), icon: ChartPieIcon },
    { view: 'transactions', label: t('sidebar.transactions'), icon: ArrowsRightLeftIcon },
    { view: 'inventory', label: t('sidebar.inventory'), icon: CubeIcon, type: 'retail' },
    { view: 'services', label: t('sidebar.services'), icon: ClipboardDocumentListIcon, type: 'service' },
    { view: 'reports', label: t('sidebar.reports'), icon: DocumentChartBarIcon },
    { view: 'insights', label: t('sidebar.insights'), icon: LightbulbIcon },
    { view: 'comparative', label: t('sidebar.comparative'), icon: PresentationChartLineIcon },
  ];

  const settingsNavItems = [
      { view: 'settings', label: t('sidebar.settings'), icon: Cog6ToothIcon },
  ];

  const visibleNavItems = navItems.filter(item => {
    if (item.type) {
      return selectedBusiness?.businessType === item.type;
    }
    return true;
  });

  return (
    <aside
      className={`flex-shrink-0 bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 flex flex-col transition-all duration-300 no-print ${
        isSidebarOpen ? 'w-64' : 'w-0 overflow-hidden lg:w-20 lg:overflow-visible'
      }`}
    >
      <div className={`h-20 flex items-center px-4 flex-shrink-0 ${isSidebarOpen ? 'justify-start' : 'justify-center'}`}>
        <Logo size={32} />
        {isSidebarOpen && <span className="ml-3 text-xl font-bold text-neutral-800 dark:text-neutral-100">InFin</span>}
      </div>
      <nav className="flex-1 px-2 py-4 space-y-2">
        {visibleNavItems.map((item) => (
          <NavItem
            key={item.view}
            item={item}
            isActive={activeView === item.view}
            onClick={() => onNavigate(item.view)}
            isSidebarOpen={isSidebarOpen}
          />
        ))}
      </nav>
      <div className="px-2 py-4 mt-auto space-y-2">
         {settingsNavItems.map((item) => (
            <NavItem
                key={item.view}
                item={item}
                isActive={activeView === item.view}
                onClick={() => onNavigate(item.view)}
                isSidebarOpen={isSidebarOpen}
            />
        ))}
      </div>
    </aside>
  );
};