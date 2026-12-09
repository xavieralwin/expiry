import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, Link as RouterLink } from 'react-router-dom';
import { Activity, Clock, List, LogOut, Globe, LayoutDashboard, Network, Menu, X, Link, Calendar, Bell, UserCheck, ShieldCheck, Sun, Moon, TableProperties, GitCompare } from 'lucide-react';
import { trackButtonClick } from '../lib/analytics';
import { IS_DB_MIGRATION_ACTIVE, IS_DB_MIGRATION_COMPLETE } from '../lib/maintenance';
import MaintenanceModal from './MaintenanceModal';
import { fetchMALeaves } from '../lib/api';
import leafIcon from '../assets/leaf-icon.png';

function parseDateString(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const str = dateStr.trim();
  if (!str) return null;

  const mdYMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (mdYMatch) {
    const month = parseInt(mdYMatch[1], 10) - 1;
    const day = parseInt(mdYMatch[2], 10);
    const year = parseInt(mdYMatch[3], 10);
    return new Date(year, month, day);
  }

  const yMdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (yMdMatch) {
    const year = parseInt(yMdMatch[1], 10);
    const month = parseInt(yMdMatch[2], 10) - 1;
    const day = parseInt(yMdMatch[3], 10);
    return new Date(year, month, day);
  }

  const fallback = new Date(str);
  return isNaN(fallback.getTime()) ? null : fallback;
}

export default function Layout() {
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMigrationCompleteDismissed, setIsMigrationCompleteDismissed] = useState(
    () => sessionStorage.getItem('migration_complete_dismissed') === 'true'
  );

  // Theme State
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    trackButtonClick(`Theme Switcher - ${darkMode ? 'Light' : 'Dark'} Mode`);
    setDarkMode(prev => !prev);
  };

  // MA Leave notification state
  const [maBannerText, setMaBannerText] = useState('');

  useEffect(() => {
    loadMaNotification();
    const handleUpdate = () => loadMaNotification();
    window.addEventListener('ma-leaves-updated', handleUpdate);
    return () => window.removeEventListener('ma-leaves-updated', handleUpdate);
  }, []);

  const loadMaNotification = async () => {
    try {
      const leaves = await fetchMALeaves();
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Find active leaves based on date range or Ongoing status (if end date has not passed)
      const activeLeaves = leaves.filter(l => {
        const from = parseDateString(l.fromDate);
        const to = parseDateString(l.toDate);
        if (to) {
          to.setHours(23, 59, 59, 999);
          if (today > to) return false; // End date passed -> Completed
        }
        if (l.maStatus === 'Ongoing') return true;
        if (from && to) {
          from.setHours(0, 0, 0, 0);
          return today >= from && today <= to;
        }
        return false;
      });

      if (activeLeaves.length > 0) {
        const details = activeLeaves.map(l => `${l.seoId} (${l.idName})`).join(', ');
        setMaBannerText(`📢 MA Mandatory Leave Alert: ${details} ${activeLeaves.length === 1 ? 'is' : 'are'} on mandatory leave (mandy) this week!`);
        return;
      }

      // If no active leave today, check for upcoming leave
      const upcomingLeaves = leaves
        .map(l => ({ ...l, parsedFrom: parseDateString(l.fromDate) }))
        .filter(l => l.parsedFrom && l.parsedFrom >= today)
        .sort((a, b) => a.parsedFrom - b.parsedFrom);

      if (upcomingLeaves.length > 0) {
        const next = upcomingLeaves[0];
        setMaBannerText(`📢 Upcoming MA Leave: ${next.seoId} (${next.idName}) is scheduled from ${next.fromDate} to ${next.toDate}.`);
        return;
      }

      // If no active or upcoming leaves scheduled
      setMaBannerText('📢 MA Mandatory Leave Alert: No mandatory leave scheduled for this week.');
    } catch {
      setMaBannerText('📢 MA Mandatory Leave Alert: No mandatory leave scheduled for this week.');
    }
  };

  const handleDismissMigrationComplete = () => {
    trackButtonClick('Migration Complete Notice - Dismissed');
    sessionStorage.setItem('migration_complete_dismissed', 'true');
    setIsMigrationCompleteDismissed(true);
  };

  const handleLogout = () => {
    trackButtonClick('Layout - Sign Out');
    localStorage.removeItem('isAuthenticated');
    navigate('/login');
  };

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false);
  };

  const getNavLinkClass = ({ isActive }) => `
    flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs transition-all group
    ${isActive
      ? 'bg-cyan-500/10 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-300 font-semibold border border-cyan-500/25 dark:border-cyan-500/30 shadow-2xs'
      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 font-medium'
    }
  `;

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-[#060e18] text-slate-800 dark:text-slate-100 font-sans overflow-hidden transition-colors duration-200">

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 z-20 shadow-xs">
        <div className="flex items-center space-x-2.5">
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 shadow-2xs">
            <img src={leafIcon} alt="SG Tracker Logo" className="w-7 h-7 object-contain animate-leaf-sway select-none" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">SG Tracker</h1>
        </div>
        <div className="flex items-center space-x-1">
          <button
            onClick={toggleDarkMode}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-cyan-600" />}
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 bg-slate-950/60 z-30 backdrop-blur-xs"
          onClick={closeMobileMenu}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed md:static inset-y-0 left-0 z-40 w-64 bg-slate-100/90 dark:bg-slate-900/95 text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800/80 flex flex-col transition-transform duration-300 ease-in-out backdrop-blur-md
        ${isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'}
        md:translate-x-0 md:flex
      `}>
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between space-x-2.5">
          <div className="flex items-center space-x-3">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700/80 shadow-2xs cursor-pointer">
              <img
                src={leafIcon}
                alt="SG Tracker Logo"
                className="w-8 h-8 object-contain animate-leaf-sway select-none"
              />
            </div>
            <div>
              <h1 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-none uppercase">
                SG Tracker
              </h1>

            </div>
          </div>
          <button onClick={closeMobileMenu} className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg md:hidden cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <NavLink
            to="/"
            onClick={() => { trackButtonClick('Sidebar - Dashboard'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <LayoutDashboard className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <span>Dashboard</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/records"
            onClick={() => { trackButtonClick('Sidebar - All Records'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <List className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <span>All Records</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/vanity"
            onClick={() => { trackButtonClick('Sidebar - Vanity URLs'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <Globe className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <span>Vanity URLs</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/akamai"
            onClick={() => { trackButtonClick('Sidebar - Akamai Redirects'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <Network className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <span>Akamai</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/rewrite-rules"
            onClick={() => { trackButtonClick('Sidebar - Rewrite Rules'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <Link className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <span>Rewrite Rules</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/url-monitor"
            onClick={() => { trackButtonClick('Sidebar - Live URL Monitor'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <Activity className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <div className="flex items-center justify-between w-full">
                  <span>Live URL Monitor</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
                    48
                  </span>
                </div>
              </>
            )}
          </NavLink>

          <NavLink
            to="/expiring"
            onClick={() => { trackButtonClick('Sidebar - Expiring Soon'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <Clock className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-amber-500' : 'text-amber-500/80 group-hover:text-amber-600'}`} />
                <div className="flex items-center justify-between w-full">
                  <span>Expiring Soon</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                    Action
                  </span>
                </div>
              </>
            )}
          </NavLink>

          <NavLink
            to="/tracker"
            onClick={() => { trackButtonClick('Sidebar - Tracker'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <TableProperties className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <div className="flex items-center justify-between w-full">
                  <span>Tracker</span>
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" title="Live Google Sheet Sync"></span>
                </div>
              </>
            )}
          </NavLink>

          <NavLink
            to="/page-tracker"
            onClick={() => { trackButtonClick('Sidebar - Page Code Diff'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <GitCompare className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <div className="flex items-center justify-between w-full">
                  <span>Codebase</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 uppercase tracking-wider">
                    Pages
                  </span>
                </div>
              </>
            )}
          </NavLink>

          <NavLink
            to="/ma-leave-tracker"
            onClick={() => { trackButtonClick('Sidebar - MA Leave Tracker'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <Calendar className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-teal-500 dark:text-teal-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <div className="flex items-center justify-between w-full">
                  <span>MA Leave Tracker</span>
                  <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse"></span>
                </div>
              </>
            )}
          </NavLink>

          <NavLink
            to="/soe-access-matrix"
            onClick={() => { trackButtonClick('Sidebar - SOE Access'); closeMobileMenu(); }}
            className={getNavLinkClass}
          >
            {({ isActive }) => (
              <>
                <ShieldCheck className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                <span>SOE Access</span>
              </>
            )}
          </NavLink>
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
          {/* Theme Toggle Button */}
          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-between px-3 py-2 rounded-lg w-full bg-slate-200/60 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all font-medium text-xs cursor-pointer border border-transparent dark:border-slate-700/50"
          >
            <div className="flex items-center space-x-2.5">
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-cyan-600" />}
              <span>{darkMode ? 'Light Theme' : 'Dark Theme'}</span>
            </div>
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-slate-300/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold">
              {darkMode ? 'Dark' : 'Light'}
            </span>
          </button>

          <button
            onClick={handleLogout}
            className="flex items-center space-x-2.5 px-3 py-2 rounded-lg w-full text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 transition-all font-medium text-xs cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-auto pt-16 md:pt-0 relative z-0">

        {/* Global MA Leave Notification Banner */}
        {maBannerText && (
          <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-teal-100 px-4 py-2.5 flex items-center justify-between gap-3 border-b border-teal-500/30 shadow-xs sticky top-0 z-40 backdrop-blur-md">
            <div className="flex items-center justify-center gap-2.5 flex-grow text-xs md:text-sm font-semibold tracking-wide">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400"></span>
              </span>
              <Bell className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span className="text-slate-100 font-semibold drop-shadow-xs">
                {maBannerText}
              </span>
              <RouterLink
                to="/ma-leave-tracker"
                className="ml-2 px-2.5 py-0.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 rounded-full text-xs font-bold transition-all hover:text-white"
              >
                View Tracker &rarr;
              </RouterLink>
            </div>
          </div>
        )}

        {IS_DB_MIGRATION_ACTIVE && (
          <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-4 py-3 flex items-center justify-center gap-2 border-b border-orange-400/20 shadow-sm sticky top-0 z-30 backdrop-blur-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-100 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
            </span>
            <span className="font-semibold text-xs md:text-sm tracking-wide text-center">
              DATABASE MIGRATION IN PROGRESS: READ-ONLY MODE ACTIVE. PLEASE DO NOT UPDATE OR DATA LOSS MAY OCCUR.
            </span>
          </div>
        )}
        {IS_DB_MIGRATION_COMPLETE && !IS_DB_MIGRATION_ACTIVE && !isMigrationCompleteDismissed && (
          <div className="bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 text-white px-4 py-3 flex items-center justify-between gap-2 border-b border-emerald-400/20 shadow-sm sticky top-0 z-30 backdrop-blur-sm transition-all duration-300">
            <div className="flex items-center justify-center gap-2 flex-grow">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-100 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
              </span>
              <span className="font-bold text-xs md:text-sm tracking-wide text-center uppercase">
                Database migration completed successfully. Full write access has been restored.
              </span>
            </div>
            <button
              onClick={handleDismissMigrationComplete}
              className="text-white hover:text-emerald-100 p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              title="Dismiss Notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <Outlet />
        {IS_DB_MIGRATION_ACTIVE && <MaintenanceModal />}
      </main>
    </div>
  );
}

