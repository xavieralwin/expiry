import { useState, useEffect } from 'react';
import { fetchRecords, sendExpiryNotifications } from '../lib/api';
import { format, differenceInDays } from 'date-fns';
import { ExternalLink, AlertTriangle, Download, Search, Mail } from 'lucide-react';
import { exportToCsv } from '../lib/exportCsv';
import { trackButtonClick } from '../lib/analytics';

export default function ExpiringSoon() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [sendingEmail, setSendingEmail] = useState(false);
  const rowsPerPage = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    fetchRecords()
      .then(fetched => {
        const filtered = fetched.filter(record => {
          if (record.pageType === 'Akamai 301 Redirect' || record.pageType === 'Rewrite Rule' || record.pageType === 'Vanity URL') return false;
          if ((record.status !== 'Active' && record.status !== 'Live') || !record.expiryDate) return false;
          const daysToExpiry = differenceInDays(new Date(record.expiryDate), new Date());
          return daysToExpiry <= 30 && daysToExpiry >= -9999; // include already expired ones
        });
        
        // Sort by closest expiry first
        filtered.sort((a,b) => new Date(a.expiryDate) - new Date(b.expiryDate));

        setRecords(filtered);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  let filteredDisplayRecords = records.filter(record => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (record.url || '').toLowerCase().includes(term) ||
      (record.ownerName || '').toLowerCase().includes(term) ||
      (record.ownerSoeid || '').toLowerCase().includes(term) ||
      (record.ownerEmail || '').toLowerCase().includes(term) ||
      (record.pageType || '').toLowerCase().includes(term) ||
      (record.environment || '').toLowerCase().includes(term) ||
      (record.wmrNo || '').toLowerCase().includes(term)
    );
  });

  // Smart Exact Match: Ignore index.html and trailing slashes so all variations match as exact
  if (searchTerm) {
    const cleanUrl = (str) => (str || '').toLowerCase().trim().replace(/\/index\.html?$/i, '').replace(/\/+$/, '');
    const normTerm = cleanUrl(searchTerm);
    const exactMatches = filteredDisplayRecords.filter(r => {
      const normUrl = cleanUrl(r.url);
      const normLanding = cleanUrl(r.landingUrl);
      return normUrl === normTerm || (normLanding && normLanding === normTerm);
    });
    if (exactMatches.length > 0) {
      filteredDisplayRecords = exactMatches;
    }
  }

  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedRecords = filteredDisplayRecords.slice(startIndex, startIndex + rowsPerPage);
  const totalPages = Math.ceil(filteredDisplayRecords.length / rowsPerPage);

  const handleSendAlerts = async () => {
    if (filteredDisplayRecords.length === 0) {
      alert("No expiring records currently displayed to send.");
      return;
    }
    
    setSendingEmail(true);
    try {
      const response = await sendExpiryNotifications(filteredDisplayRecords);
      if (response.previewUrl) {
         console.log("Email Preview URL:", response.previewUrl);
         alert("Alert sent successfully! (Check console for ethereal preview URL)");
      } else {
         alert("Alert sent successfully!");
      }
    } catch (err) {
      console.error(err);
      alert("Failed to send alerts. Check console for details.");
    }
    setSendingEmail(false);
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 w-full space-y-6">
      <header className="flex flex-col xl:flex-row justify-between items-start xl:items-center bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 md:p-4 rounded-xl shadow-2xs gap-3">
        <div className="flex-shrink-0 min-w-max">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base md:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  Expiring Soon
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  Priority Action
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                Active URLs expiring within the next 30 days requiring renewal or retirement.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col md:flex-row items-stretch md:items-center flex-wrap gap-2.5 w-full xl:justify-end xl:w-auto">
          <div className="relative w-full md:w-auto">
            <input 
              type="text" 
              placeholder="Search expiring..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none w-full md:w-56 text-xs bg-white dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-2" />
          </div>
          <div className="grid grid-cols-2 md:flex md:flex-row gap-2 w-full md:w-auto">
            <button 
              onClick={() => { trackButtonClick('ExpiringSoon - Send Alerts'); handleSendAlerts(); }}
              disabled={sendingEmail}
              className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 px-3 py-1.5 rounded-lg font-semibold shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs col-span-1"
            >
              <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{sendingEmail ? 'Sending...' : 'Alerts'}</span>
            </button>
            <button 
              onClick={() => { trackButtonClick('ExpiringSoon - Export CSV'); exportToCsv('expiring_records.csv', filteredDisplayRecords); }}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg font-semibold shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs col-span-1"
            >
              <Download className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>CSV</span>
            </button>
            <div className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg font-bold shadow-xs col-span-2 md:col-auto flex justify-center items-center text-xs">
              {records.length} Action Needed
            </div>
          </div>
        </div>
      </header>
      
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xs border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left min-w-[1000px] text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
              <th className="py-2 px-3 font-semibold">Full & Complete URL</th>
              <th className="py-2 px-3 font-semibold">Page Type</th>
              <th className="py-2 px-3 font-semibold min-w-[100px]">Environment</th>
              <th className="py-2 px-3 font-semibold">Owner SOEID & Email</th>
              <th className="py-2 px-3 font-semibold">Content Owner</th>
              <th className="py-2 px-3 font-semibold">WMR No</th>
              <th className="py-2 px-3 font-semibold">Expiry Date</th>
              <th className="py-2 px-3 font-semibold text-right">Days Left</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading ? (
              <tr><td colSpan="8" className="p-8 text-center text-slate-400 dark:text-slate-500">Loading records...</td></tr>
            ) : paginatedRecords.length === 0 ? (
              <tr><td colSpan="8" className="p-12 text-center text-slate-400 dark:text-slate-500">No records found.</td></tr>
            ) : paginatedRecords.map(record => {
              const daysLeft = differenceInDays(new Date(record.expiryDate), new Date());
              const isExpired = daysLeft < 0;

              return (
              <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-2 px-3">
                  <a href={record.url} target="_blank" rel="noreferrer" className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:underline flex items-center gap-1 w-48 truncate" title={record.url}>
                    {record.url} <ExternalLink className="w-3 h-3 inline" />
                  </a>
                </td>
                <td className="py-2 px-3 text-slate-600 dark:text-slate-300 font-medium">{record.pageType || '-'}</td>
                <td className="py-2 px-3 text-slate-600 dark:text-slate-300 font-medium">{record.environment || 'ICMS'}</td>
                <td className="py-2 px-3">
                  <div className="flex flex-col gap-0.5 w-48 truncate">
                    <span className="text-slate-700 dark:text-slate-200 font-medium">{record.ownerSoeid || '-'}</span>
                    <span className="text-slate-500 dark:text-slate-400 text-[11px] truncate" title={record.ownerEmail}>{record.ownerEmail || '-'}</span>
                  </div>
                </td>
                <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{record.ownerName || '-'}</td>
                <td className="py-2 px-3 text-slate-600 dark:text-slate-300 font-medium">{record.wmrNo || '-'}</td>
                <td className="py-2 px-3 font-bold text-rose-600 dark:text-rose-400">
                  {format(new Date(record.expiryDate), 'MMM d, yyyy')}
                </td>
                <td className="py-2 px-3 text-right">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${isExpired ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'}`}>
                    {isExpired ? 'Expired' : `${daysLeft} Days`}
                  </span>
                </td>
              </tr>
              )
            })}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 sm:px-5 rounded-b-xl">
            <div className="flex flex-1 justify-between sm:hidden">
              <button type="button" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1} className="relative inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">Previous</button>
              <button type="button" onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages} className="relative ml-3 inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">Next</button>
            </div>
            <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Showing <span className="font-medium">{startIndex + 1}</span> to <span className="font-medium">{Math.min(startIndex + rowsPerPage, filteredDisplayRecords.length)}</span> of <span className="font-medium">{filteredDisplayRecords.length}</span> results
                </p>
              </div>
              <div>
                <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                  <button type="button" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1} className="relative inline-flex items-center rounded-l-md px-2 py-2 text-orange-400 dark:text-orange-500 ring-1 ring-inset ring-orange-300 dark:ring-orange-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 focus:z-20 focus:outline-offset-0 disabled:opacity-50 cursor-pointer">
                    <span className="sr-only">Previous</span>
                    &lt;
                  </button>
                  <span className="relative inline-flex items-center px-3 py-1 text-xs font-semibold text-orange-900 dark:text-orange-200 ring-1 ring-inset ring-orange-300 dark:ring-orange-800 focus:outline-offset-0 bg-orange-50/50 dark:bg-orange-950/30">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button type="button" onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages} className="relative inline-flex items-center rounded-r-md px-2 py-2 text-orange-400 dark:text-orange-500 ring-1 ring-inset ring-orange-300 dark:ring-orange-800 hover:bg-orange-50 dark:hover:bg-orange-950/40 focus:z-20 focus:outline-offset-0 disabled:opacity-50 cursor-pointer">
                    <span className="sr-only">Next</span>
                    &gt;
                  </button>
                </nav>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
