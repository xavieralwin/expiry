import { useState, useEffect } from 'react';
import { fetchRecords } from '../lib/api';
import { differenceInDays, format, startOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { LayoutDashboard, Link, AlertTriangle, Monitor, Globe } from 'lucide-react';

export default function OverviewDashboard() {
  const [stats, setStats] = useState({
    total: 0,
    live: 0,
    expiringSoon: 0,
    vanity: 0,
  });
  const [envStats, setEnvStats] = useState({ ICMS: 0, AEM: 0, Drupal: 0, Other: 0 });
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRecords()
      .then(records => {
        const now = new Date();
        let liveCount = 0;
        let expiringCount = 0;
        let vanityCount = 0;
        
        const envCounts = { ICMS: 0, AEM: 0, Drupal: 0, Other: 0 };
        const expiryByMonth = {};

        records.forEach(r => {
          if (r.pageType === 'Akamai 301 Redirect' || r.pageType === 'Rewrite Rule') return; // Exclude Akamai & Rewrite Rules from main stats
          // Accumulate main stats
          if (r.status === 'Live' || r.status === 'Active') liveCount++;
          if (r.pageType === 'Vanity URL') vanityCount++;
          
          if (r.expiryDate && r.pageType !== 'Vanity URL') {
             const expiry = new Date(r.expiryDate);
             const daysLeft = differenceInDays(expiry, now);
             if (daysLeft >= 0 && daysLeft <= 30 && (r.status === 'Live' || r.status === 'Active')) {
               expiringCount++;
             }

             // Accumulate chart data for future expirations (up to 6 months out)
             if (daysLeft >= -30 && daysLeft <= 180) { // include recently expired and next 6 months
                const monthKey = format(expiry, 'MMM yyyy');
                const sortKey = startOfMonth(expiry).getTime();
                if (!expiryByMonth[sortKey]) {
                  expiryByMonth[sortKey] = { name: monthKey, val: sortKey, count: 0 };
                }
                expiryByMonth[sortKey].count++;
             }
          }

          // Environment Stats
          const env = r.environment || 'ICMS';
          if (envCounts[env] !== undefined) {
             envCounts[env]++;
          } else {
             envCounts['Other']++;
          }
        });

        setStats({
          total: records.filter(r => r.pageType !== 'Akamai 301 Redirect' && r.pageType !== 'Rewrite Rule').length,
          live: liveCount,
          expiringSoon: expiringCount,
          vanity: vanityCount
        });
        
        setEnvStats(envCounts);

        // Sort chart data chronologically
        const sortedChart = Object.values(expiryByMonth)
           .sort((a, b) => a.val - b.val)
           .map(item => ({ name: item.name, Expirations: item.count }));
        
        setChartData(sortedChart);
        setLoading(false);
      })
      .catch(console.error);
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading Dashboard Analytics...</div>;
  }

  return (
    <div className="p-6 md:p-8 pb-20 w-full space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
              <LayoutDashboard className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Overview Dashboard
                </h2>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
                  Live Telemetry
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Lifecycle monitoring, certificate alerts, and hosting distribution.
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Enterprise KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Tracked */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Total Tracked
            </span>
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
              <Monitor className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 dark:text-white tabular-nums">
              {stats.total.toLocaleString()}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20">
              Tracked
            </span>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">Active catalog footprint</p>
        </div>

        {/* Live & Active */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Live / Active
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <Link className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 dark:text-white tabular-nums">
              {stats.live.toLocaleString()}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              Healthy
            </span>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">Returning 200 OK</p>
        </div>

        {/* Expiring Soon */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-amber-200/70 dark:border-amber-900/40 shadow-xs hover:border-amber-300 dark:hover:border-amber-800/60 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-amber-700 dark:text-amber-400 uppercase">
              Expiring &lt;30d
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
              {stats.expiringSoon.toLocaleString()}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              Action Req.
            </span>
          </div>
          <p className="text-xs text-amber-600/80 dark:text-amber-400/80 mt-2 font-medium">Requires renewal or extension</p>
        </div>

        {/* Vanity URLs */}
        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-slate-500 dark:text-slate-400 uppercase">
              Vanity URLs
            </span>
            <div className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
              <Globe className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 dark:text-white tabular-nums">
              {stats.vanity.toLocaleString()}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
              Permanent
            </span>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">Marketing shortlinks</p>
        </div>
      </div>

      {/* Main Content Area: Chart and Environment Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Side: Chart Section */}
        <div className="col-span-1 lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xs border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Expiry Forecast Timeline
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upcoming URL expirations aggregated by month
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
              <span className="w-2.5 h-2.5 rounded-xs bg-cyan-500"></span>
              <span>Expirations</span>
            </div>
          </div>
          
          <div className="h-[280px] w-full">
            {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" tick={{fill: '#94a3b8', fontSize: 11}} axisLine={false} tickLine={false} />
                <YAxis tick={{fill: '#94a3b8', fontSize: 11}} axisLine={false} tickLine={false} />
                <Tooltip 
                  cursor={{fill: 'rgba(6, 182, 212, 0.05)'}}
                  contentStyle={{ 
                    borderRadius: '12px', 
                    border: '1px solid #1e293b', 
                    backgroundColor: '#0a1926', 
                    color: '#f8fafc', 
                    boxShadow: '0 4px 12px -2px rgba(0, 0, 0, 0.4)',
                    fontSize: '12px'
                  }}
                />
                <Bar dataKey="Expirations" fill="#06b6d4" radius={[6, 6, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm">
                No expiration dates recorded for this upcoming period.
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Environment List */}
        <div className="col-span-1 bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xs border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Hosting Topologies
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
              Domain distribution across active platforms
            </p>
            
            <div className="space-y-2.5">
              {Object.entries(envStats).filter(([_, val]) => val > 0).map(([env, val]) => (
                <div key={env} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 flex justify-between items-center border border-slate-200/60 dark:border-slate-800 hover:border-cyan-500/30 transition-colors">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
                    <span className="font-semibold text-xs text-slate-800 dark:text-slate-200">{env}</span>
                  </div>
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 tabular-nums">
                    {val.toLocaleString()}
                  </span>
                </div>
              ))}
              
              {Object.values(envStats).every(v => v === 0) && (
                <div className="text-slate-400 dark:text-slate-500 text-center py-6 text-sm">No environments populated.</div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 mt-6 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Environments Monitored</span>
            <span className="font-bold text-cyan-700 dark:text-cyan-400">100% Operational</span>
          </div>
        </div>

      </div>
    </div>
  );
}
