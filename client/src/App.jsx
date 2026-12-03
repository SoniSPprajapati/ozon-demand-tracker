import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Moon,
  Settings,
  ShoppingBag,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from './api/client';
import { useAsync } from './hooks/useAsync';
import { GlobalMockBanner } from './components/StatusPanels';
import { OverviewPage } from './pages/OverviewPage';
import { CategoryExplorerPage } from './pages/CategoryExplorerPage';
import { RisingQueriesPage } from './pages/RisingQueriesPage';
import { DemandingProductsPage } from './pages/DemandingProductsPage';
import { OpportunityViewPage } from './pages/OpportunityViewPage';
import { TrackedNichesPage } from './pages/TrackedNichesPage';
import { CsvUploadPage } from './pages/CsvUploadPage';
import { SettingsPage } from './pages/SettingsPage';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'categories', label: 'Category Explorer', icon: FolderTree },
  { id: 'queries', label: 'Rising Queries', icon: TrendingUp },
  { id: 'products', label: 'Demanding Products', icon: ShoppingBag },
  { id: 'opportunities', label: 'Opportunity View', icon: Lightbulb },
  { id: 'niches', label: 'Tracked Niches', icon: Bookmark },
  { id: 'csv', label: 'CSV Upload', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('ozon_theme') === 'dark');
  const [realOnly, setRealOnly] = useState(() => localStorage.getItem('ozon_real_only') === 'true');

  const { data: status, reload: reloadStatus } = useAsync(() => api.getStatus(), []);

  useEffect(() => {
    localStorage.setItem('ozon_real_only', String(realOnly));
  }, [realOnly]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('ozon_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('ozon_theme', 'light');
    }
  }, [darkMode]);

  const navigate = (pageId) => {
    setActivePage(pageId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <GlobalMockBanner status={status} realOnly={realOnly} />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ozon-500 font-black text-white">
                OZ
              </span>
              <div>
                <div className="text-sm font-bold leading-tight">Ozon.ru Demand Tracker</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Free-Source Trend &amp; Niche Radar (RU → EN)
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setRealOnly(!realOnly)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                realOnly
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
              title="Hide all mock records (isMock=true) globally"
            >
              <span className={`h-2 w-2 rounded-full ${realOnly ? 'bg-white' : 'bg-slate-400'}`} />
              Real data only: {realOnly ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              {darkMode ? 'Light' : 'Dark'}
            </button>
          </div>
        </div>

        {/* Navigation Bar */}
        <nav
          className={`mx-auto max-w-7xl px-4 pb-2.5 ${
            mobileMenuOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex flex-col gap-1 lg:flex-row lg:flex-wrap">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activePage === id;
              return (
                <button
                  key={id}
                  onClick={() => navigate(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-ozon-500 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {activePage === 'overview' && (
          <OverviewPage status={status} onRefreshStatus={reloadStatus} onNavigate={navigate} realOnly={realOnly} />
        )}
        {activePage === 'categories' && <CategoryExplorerPage realOnly={realOnly} />}
        {activePage === 'queries' && <RisingQueriesPage realOnly={realOnly} />}
        {activePage === 'products' && <DemandingProductsPage realOnly={realOnly} />}
        {activePage === 'opportunities' && <OpportunityViewPage realOnly={realOnly} />}
        {activePage === 'niches' && <TrackedNichesPage realOnly={realOnly} />}
        {activePage === 'csv' && <CsvUploadPage onImported={reloadStatus} />}
        {activePage === 'settings' && <SettingsPage onConfigSaved={reloadStatus} />}
      </main>
    </div>
  );
}
