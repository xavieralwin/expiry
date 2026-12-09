import { useState, useEffect, useMemo } from 'react';
import {
  Activity, RefreshCw, Plus, Upload, Download, Search, ExternalLink,
  CheckCircle2, XCircle, ShieldAlert, AlertTriangle, Clock, Trash2, Edit2, X,
  CalendarClock, History
} from 'lucide-react';
import {
  fetchMonitoredUrls,
  addMonitoredUrl,
  batchImportMonitoredUrls,
  updateMonitoredUrl,
  deleteMonitoredUrl,
  checkMonitoredUrls,
  fetchMonitorSchedule,
  updateMonitorSchedule
} from '../lib/api';
import { exportToCsv, exportToXlsx } from '../lib/exportCsv';
import { trackButtonClick } from '../lib/analytics';

const STATUS_BADGE = {
  Live: {
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    icon: CheckCircle2
  },
  'Not Live': {
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: XCircle
  },
  'Blocked (403)': {
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: ShieldAlert
  },
  Error: {
    cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
    icon: AlertTriangle
  },
  Unchecked: {
    cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/25',
    icon: Clock
  }
};

export default function UrlMonitor() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingId, setCheckingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [domainFilter, setDomainFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Modals
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [formData, setFormData] = useState({ name: '', url: '', category: '' });
  const [savingForm, setSavingForm] = useState(false);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [importingBulk, setImportingBulk] = useState(false);

  // Auto-check schedule & run history
  const [schedule, setSchedule] = useState({ enabled: 1, runsPerDay: 6, lastRunAt: null, nextRunAt: null });
  const [runs, setRuns] = useState([]);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchMonitoredUrls(), fetchMonitorSchedule().catch(() => null)])
      .then(([data, schedData]) => {
        if (!cancelled) {
          setRows(data);
          if (schedData?.settings) setSchedule(schedData.settings);
          if (schedData?.runs) setRuns(schedData.runs);
          setLoading(false);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setErrorMsg(err.message || 'Failed to load monitored URLs');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const domains = useMemo(() => ['All', ...new Set(rows.map(r => r.domain).filter(Boolean))], [rows]);
  const categories = useMemo(() => ['All', ...new Set(rows.map(r => r.category).filter(Boolean))], [rows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter(r => {
      if (statusFilter !== 'All' && r.lastStatus !== statusFilter) return false;
      if (domainFilter !== 'All' && r.domain !== domainFilter) return false;
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (q) {
        const hay = `${r.name || ''} ${r.url || ''} ${r.category || ''} ${r.errorMessage || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, searchTerm, statusFilter, domainFilter, categoryFilter]);

  const stats = useMemo(() => {
    let live = 0;
    let notLive = 0;
    let blockedOrError = 0;
    let unchecked = 0;
    let latestCheck = null;

    for (const r of rows) {
      if (r.lastStatus === 'Live') live++;
      else if (r.lastStatus === 'Not Live') notLive++;
      else if (r.lastStatus === 'Blocked (403)' || r.lastStatus === 'Error') blockedOrError++;
      else unchecked++;

      if (r.lastCheckedAt && (!latestCheck || r.lastCheckedAt > latestCheck)) {
        latestCheck = r.lastCheckedAt;
      }
    }

    return { total: rows.length, live, notLive, blockedOrError, unchecked, latestCheck };
  }, [rows]);

  const handleCheckAll = async () => {
    trackButtonClick('URL Monitor - Check All');
    setCheckingAll(true);
    setErrorMsg('');
    try {
      const targetIds = filteredRows.length !== rows.length && filteredRows.length > 0
        ? filteredRows.map(r => r.id)
        : null;
      const res = await checkMonitoredUrls(targetIds);
      if (res.rows) setRows(res.rows);
      const schedData = await fetchMonitorSchedule().catch(() => null);
      if (schedData?.settings) setSchedule(schedData.settings);
      if (schedData?.runs) setRuns(schedData.runs);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to run live check');
    } finally {
      setCheckingAll(false);
    }
  };

  const handleToggleSchedule = async () => {
    setSavingSchedule(true);
    try {
      const res = await updateMonitorSchedule({ enabled: !schedule.enabled });
      if (res.settings) setSchedule(res.settings);
      if (res.runs) setRuns(res.runs);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleChangeFrequency = async (runsPerDay) => {
    setSavingSchedule(true);
    try {
      const res = await updateMonitorSchedule({ runsPerDay: Number(runsPerDay) });
      if (res.settings) setSchedule(res.settings);
      if (res.runs) setRuns(res.runs);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update frequency');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleCheckSingle = async (id) => {
    trackButtonClick('URL Monitor - Check Single');
    setCheckingId(id);
    setErrorMsg('');
    try {
      const res = await checkMonitoredUrls([id]);
      if (res.rows) setRows(res.rows);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to check URL');
    } finally {
      setCheckingId(null);
    }
  };

  const openAddModal = () => {
    setEditingRow(null);
    setFormData({ name: '', url: '', category: '' });
    setShowFormModal(true);
  };

  const openEditModal = (row) => {
    setEditingRow(row);
    setFormData({ name: row.name || '', url: row.url || '', category: row.category || '' });
    setShowFormModal(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    if (!formData.url.trim()) return;
    setSavingForm(true);
    setErrorMsg('');
    try {
      if (editingRow) {
        const updated = await updateMonitoredUrl(editingRow.id, formData);
        setRows(prev => prev.map(r => (r.id === updated.id ? updated : r)));
      } else {
        const created = await addMonitoredUrl(formData);
        setRows(prev => [...prev, created]);
      }
      setShowFormModal(false);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save URL');
    } finally {
      setSavingForm(false);
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Remove "${row.url}" from the monitor list?`)) return;
    try {
      await deleteMonitoredUrl(row.id);
      setRows(prev => prev.filter(r => r.id !== row.id));
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete URL');
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.startsWith('http://') || l.startsWith('https://'));
    if (lines.length === 0) {
      setErrorMsg('Please paste at least one valid http:// or https:// URL.');
      return;
    }
    setImportingBulk(true);
    setErrorMsg('');
    try {
      const res = await batchImportMonitoredUrls(lines);
      if (res.rows) setRows(res.rows);
      setBulkText('');
      setShowBulkModal(false);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to bulk import URLs');
    } finally {
      setImportingBulk(false);
    }
  };

  const buildExportData = () =>
    filteredRows.map((r, idx) => ({
      '#': idx + 1,
      Name: r.name || '',
      URL: r.url || '',
      Domain: r.domain || '',
      Category: r.category || '',
      Status: r.lastStatus || 'Unchecked',
      'HTTP Code': r.httpCode ?? '',
      'Latency (ms)': r.responseTimeMs ?? '',
      'Content-Type': r.contentType || '',
      'Final URL': r.finalUrl || '',
      Details: r.errorMessage || '',
      'Last Checked': r.lastCheckedAt ? new Date(r.lastCheckedAt).toLocaleString() : ''
    }));

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Live URL Monitor
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Monitor Citibank SG URLs &amp; files to verify live availability and HTTP status
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCheckAll}
            disabled={checkingAll || loading}
            className="inline-flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 disabled:opacity-60 text-white shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checkingAll ? 'animate-spin' : ''}`} />
            <span>
              {checkingAll
                ? 'Checking URLs...'
                : filteredRows.length !== rows.length
                  ? `Check Filtered (${filteredRows.length})`
                  : `Check All (${rows.length})`}
            </span>
          </button>

          <button
            onClick={openAddModal}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add URL</span>
          </button>

          <button
            onClick={() => setShowBulkModal(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Bulk Paste</span>
          </button>

          <button
            onClick={() => {
              trackButtonClick('URL Monitor - Export CSV');
              exportToCsv('url-monitor-report.csv', buildExportData());
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>

          <button
            onClick={() => {
              trackButtonClick('URL Monitor - Export XLSX');
              exportToXlsx('url-monitor-report.xlsx', buildExportData());
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="p-1 hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Auto-Check Schedule Bar */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
        <div className="flex items-center space-x-3">
          <div className={`p-2 rounded-lg border ${schedule.enabled ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' : 'bg-slate-500/10 text-slate-500 border-slate-500/20'}`}>
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Daily Auto-Check
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${schedule.enabled ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-500/15 text-slate-500'}`}>
                {schedule.enabled ? 'Active' : 'Paused'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {schedule.enabled && schedule.nextRunAt
                ? `Next scheduled run: ${new Date(schedule.nextRunAt).toLocaleString()}`
                : 'Automatic checks are currently paused'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={schedule.runsPerDay || 6}
            onChange={(e) => handleChangeFrequency(e.target.value)}
            disabled={savingSchedule}
            className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          >
            <option value={6}>6 times / day (Every 4 hrs)</option>
            <option value={5}>5 times / day (~4h 48m)</option>
            <option value={4}>4 times / day (Every 6 hrs)</option>
            <option value={8}>8 times / day (Every 3 hrs)</option>
            <option value={12}>12 times / day (Every 2 hrs)</option>
          </select>

          <button
            onClick={handleToggleSchedule}
            disabled={savingSchedule}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${schedule.enabled
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
              }`}
          >
            {schedule.enabled ? 'Pause' : 'Enable'}
          </button>

          <button
            onClick={() => setShowHistoryModal(true)}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>Run History ({runs.length})</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Monitored</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{stats.total}</div>
        </div>

        <button
          onClick={() => setStatusFilter(statusFilter === 'Live' ? 'All' : 'Live')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-500/25 hover:border-emerald-500/50 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Live (2xx)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">{stats.live}</div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'Not Live' ? 'All' : 'Not Live')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-rose-500/25 hover:border-rose-500/50 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-rose-600 dark:text-rose-400">Not Live (404/5xx)</div>
          <div className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-300">{stats.notLive}</div>
        </button>

        <button
          onClick={() => setStatusFilter(statusFilter === 'Blocked (403)' ? 'All' : 'Blocked (403)')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-500/25 hover:border-amber-500/50 shadow-2xs transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-amber-600 dark:text-amber-400">Blocked / Error</div>
          <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">{stats.blockedOrError}</div>
        </button>

        <div className="col-span-2 lg:col-span-1 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Last Checked</div>
          <div className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
            {stats.latestCheck ? new Date(stats.latestCheck).toLocaleString() : 'Never checked'}
          </div>
          {stats.unchecked > 0 && (
            <div className="mt-0.5 text-[11px] text-slate-400">{stats.unchecked} unchecked</div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by URL, page name, category, or error..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
        >
          <option value="All">All Statuses</option>
          <option value="Live">Live</option>
          <option value="Not Live">Not Live</option>
          <option value="Blocked (403)">Blocked (403)</option>
          <option value="Error">Error</option>
          <option value="Unchecked">Unchecked</option>
        </select>

        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
        >
          {domains.map(d => (
            <option key={d} value={d}>{d === 'All' ? 'All Domains' : d}</option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
        >
          {categories.map(c => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-3 w-10">#</th>
                <th className="py-3 px-3">Page / Category</th>
                <th className="py-3 px-3">URL</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">HTTP</th>
                <th className="py-3 px-3">Latency</th>
                <th className="py-3 px-3">Details / Redirect</th>
                <th className="py-3 px-3">Last Checked</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    Loading monitored URLs...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    No URLs match the current filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const badge = STATUS_BADGE[row.lastStatus] || STATUS_BADGE.Unchecked;
                  const StatusIcon = badge.icon;
                  const isRowChecking = checkingId === row.id || checkingAll;
                  const redirected = row.finalUrl && row.finalUrl !== row.url;

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-3 text-slate-400 font-mono">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{row.name}</div>
                        <div className="text-[11px] text-slate-400">{row.category} &bull; {row.domain}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs sm:max-w-sm">
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1 text-cyan-700 dark:text-cyan-400 hover:underline break-all"
                        >
                          <span>{row.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}>
                          <StatusIcon className="w-3 h-3" />
                          <span>{row.lastStatus || 'Unchecked'}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {row.httpCode ?? '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {row.responseTimeMs != null ? `${row.responseTimeMs} ms` : '-'}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs text-[11px] text-slate-500 dark:text-slate-400">
                        {row.errorMessage ? (
                          <span className="text-rose-600 dark:text-rose-400">{row.errorMessage}</span>
                        ) : redirected ? (
                          <span className="text-amber-600 dark:text-amber-400 break-all" title={row.finalUrl}>
                            Redirected &rarr; {row.finalUrl}
                          </span>
                        ) : (
                          <span>{row.contentType || '-'}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                        {row.lastCheckedAt ? new Date(row.lastCheckedAt).toLocaleString() : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1">
                          <button
                            onClick={() => handleCheckSingle(row.id)}
                            disabled={isRowChecking}
                            title="Re-check this URL"
                            className="p-1.5 rounded-lg text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 disabled:opacity-40 cursor-pointer"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${checkingId === row.id ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            onClick={() => openEditModal(row)}
                            title="Edit URL"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(row)}
                            title="Delete URL"
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingRow ? 'Edit Monitored URL' : 'Add Monitored URL'}
              </h2>
              <button onClick={() => setShowFormModal(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveForm} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">URL *</label>
                <input
                  type="url"
                  required
                  value={formData.url}
                  onChange={(e) => setFormData({ ...formData, url: e.target.value })}
                  placeholder="https://www.citibank.com.sg/..."
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Label / Name (optional)</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Auto-generated if left blank"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Category (optional)</label>
                <input
                  type="text"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  placeholder="e.g. Credit Cards, Loans, Wealth Management"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  {savingForm ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Paste Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Bulk Paste URLs</h2>
              <button onClick={() => setShowBulkModal(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Paste one URL per line. Duplicates already in the monitor list are automatically skipped.
            </p>
            <form onSubmit={handleBulkImport} className="space-y-3">
              <textarea
                rows={8}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'https://www.citibank.com.sg/...\nhttps://www1.citibank.com.sg/...'}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importingBulk}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  {importingBulk ? 'Importing...' : 'Import URLs'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Run History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Recent Check Runs</h2>
              <button onClick={() => setShowHistoryModal(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {runs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                No completed full runs recorded yet. Click &ldquo;Check All&rdquo; or wait for the next scheduled run.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-2">Trigger</th>
                      <th className="py-2 px-2">Finished At</th>
                      <th className="py-2 px-2">Checked</th>
                      <th className="py-2 px-2 text-emerald-600 dark:text-emerald-400">Live</th>
                      <th className="py-2 px-2 text-rose-600 dark:text-rose-400">Not Live</th>
                      <th className="py-2 px-2 text-amber-600 dark:text-amber-400">Blocked</th>
                      <th className="py-2 px-2 text-orange-600 dark:text-orange-400">Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {runs.map(run => (
                      <tr key={run.id}>
                        <td className="py-2 px-2 capitalize font-medium text-slate-700 dark:text-slate-200">{run.triggerType}</td>
                        <td className="py-2 px-2 text-slate-500 dark:text-slate-400">{new Date(run.finishedAt).toLocaleString()}</td>
                        <td className="py-2 px-2 font-mono">{run.totalChecked}</td>
                        <td className="py-2 px-2 font-mono text-emerald-600 dark:text-emerald-400">{run.liveCount}</td>
                        <td className="py-2 px-2 font-mono text-rose-600 dark:text-rose-400">{run.notLiveCount}</td>
                        <td className="py-2 px-2 font-mono text-amber-600 dark:text-amber-400">{run.blockedCount}</td>
                        <td className="py-2 px-2 font-mono text-orange-600 dark:text-orange-400">{run.errorCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
