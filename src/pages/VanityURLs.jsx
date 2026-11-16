import { useState, useEffect } from 'react';
import { fetchRecords, deleteRecord } from '../lib/api';
import { format } from 'date-fns';
import { Trash2, Edit, ExternalLink, Download, Upload, Search } from 'lucide-react';
import { exportToCsv, exportToXlsx } from '../lib/exportCsv';
import RecordForm from '../components/RecordForm';
import ImportForm from '../components/ImportForm';
import { trackButtonClick } from '../lib/analytics';
import { IS_DB_MIGRATION_ACTIVE } from '../lib/maintenance';

export default function VanityURLs() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const loadRecords = () => {
    setLoading(true);
    fetchRecords()
      .then(fetched => {
        setRecords(fetched);
        setLoading(false);
      })
      .catch(err => {
        console.error("Fetch error:", err);
        setLoading(false);
      });
  };

  useEffect(() => {
    loadRecords();
  }, []);

  const handleDelete = async (id) => {
    if (IS_DB_MIGRATION_ACTIVE) {
      alert('Database migration is currently in progress. Deletion of records is disabled.');
      return;
    }
    if (window.confirm('Are you sure you want to delete this record?')) {
      try {
        await deleteRecord(id);
        setRecords(prev => prev.filter(r => r.id !== id));
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleEdit = (record) => {
    setEditingRecord(record);
    setShowForm(true);
  };

  let filteredRecords = records.filter(record => {
    // Only show Vanity URLs
    if (record.pageType !== 'Vanity URL') return false;
    
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (record.url || '').toLowerCase().includes(term) ||
      (record.landingUrl || '').toLowerCase().includes(term) ||
      (record.ownerName || '').toLowerCase().includes(term) ||
      (record.ownerSoeid || '').toLowerCase().includes(term) ||
      (record.ownerEmail || '').toLowerCase().includes(term) ||
      (record.pageType || '').toLowerCase().includes(term) ||
      (record.environment || '').toLowerCase().includes(term) ||
      (record.status || '').toLowerCase().includes(term)
    );
  });

  // Smart Exact Match: Ignore index.html and trailing slashes so all variations match as exact
  if (searchTerm) {
    const cleanUrl = (str) => (str || '').toLowerCase().trim().replace(/\/index\.html?$/i, '').replace(/\/+$/, '');
    const normTerm = cleanUrl(searchTerm);
    const exactMatches = filteredRecords.filter(r => {
      const normUrl = cleanUrl(r.url);
      const normLanding = cleanUrl(r.landingUrl);
      return normUrl === normTerm || (normLanding && normLanding === normTerm);
    });
    if (exactMatches.length > 0) {
      filteredRecords = exactMatches;
    }
  }

  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedRecords = filteredRecords.slice(startIndex, startIndex + rowsPerPage);
  const totalPages = Math.ceil(filteredRecords.length / rowsPerPage);

  return (
    <div className="p-4 sm:p-6 md:p-8">
      <header className="mb-6 md:mb-8 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div className="flex-shrink-0 min-w-max">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">Vanity URLs</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">Manage and track all Vanity URLs</p>
        </div>
        <div className="flex flex-col md:flex-row flex-wrap gap-4 items-start md:items-center w-full xl:justify-end">
          <div className="relative w-full md:w-auto">
            <input 
              type="text" 
              placeholder="Search records..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none w-full md:w-64 text-sm"
            />
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
          </div>
          <div className="grid grid-cols-2 md:flex md:flex-wrap gap-2 md:gap-3 w-full md:w-auto">
          <button 
            onClick={() => { 
              if (IS_DB_MIGRATION_ACTIVE) {
                alert('Database migration in progress. Importing data is disabled.');
                return;
              }
              trackButtonClick('VanityURLs - Import Data'); 
              setShowImportForm(true); 
            }}
            disabled={IS_DB_MIGRATION_ACTIVE}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 px-3.5 py-2 rounded-xl font-semibold shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Upload className="w-4 h-4" />
            <span>Import</span>
          </button>
          <button 
            onClick={() => { trackButtonClick('VanityURLs - Export CSV'); exportToCsv('vanity_records.csv', filteredRecords); }}
            className="bg-[#bfdbfe] dark:bg-blue-900/60 border-none hover:bg-blue-300 dark:hover:bg-blue-800 text-blue-900 dark:text-blue-200 px-4 py-2.5 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
          <button 
            onClick={() => { trackButtonClick('VanityURLs - Export XLSX'); exportToXlsx('vanity_records.xlsx', filteredRecords); }}
            className="bg-[#bfdbfe] dark:bg-blue-900/60 border-none hover:bg-blue-300 dark:hover:bg-blue-800 text-blue-900 dark:text-blue-200 px-4 py-2.5 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            <span>XLSX</span>
          </button>
          <button 
            onClick={() => { 
              if (IS_DB_MIGRATION_ACTIVE) {
                alert('Database migration in progress. Adding records is disabled.');
                return;
              }
              trackButtonClick('VanityURLs - Add Record'); 
              setEditingRecord(null); 
              setShowForm(true); 
            }}
            disabled={IS_DB_MIGRATION_ACTIVE}
            className="bg-cyan-600 hover:bg-cyan-700 text-white px-3.5 py-2 rounded-xl font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>+ Add Record</span>
          </button>
        </div>
        </div>
      </header>
      
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-left min-w-[1000px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <th className="py-2.5 px-3 font-semibold">Vanity URL</th>
              <th className="py-2.5 px-3 font-semibold">Landing URL</th>
              <th className="py-2.5 px-3 font-semibold">Page Type</th>
              <th className="py-2.5 px-3 font-semibold min-w-[100px]">Environment</th>
              <th className="py-2.5 px-3 font-semibold" style={{minWidth: '120px'}}>Page Status</th>
              <th className="py-2.5 px-3 font-semibold">Owner SOEID & Email</th>
              <th className="py-2.5 px-3 font-semibold">Content Owner</th>
              <th className="py-2.5 px-3 font-semibold">Expiry Date</th>
              <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading ? (
              <tr><td colSpan="8" className="p-8 text-center text-slate-400 dark:text-slate-500">Loading records...</td></tr>
            ) : paginatedRecords.length === 0 ? (
              <tr><td colSpan="8" className="p-12 text-center text-slate-400 dark:text-slate-500">No records found matching your criteria.</td></tr>
            ) : paginatedRecords.map(record => (
              <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-2.5 px-3">
                  <div className="w-48 lg:w-64">
                    <a href={record.url} target="_blank" rel="noreferrer" className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:underline flex items-center gap-1 truncate" title={record.url}>
                      <span className="font-semibold truncate">{record.url}</span> <ExternalLink className="w-3 h-3 flex-shrink-0" />
                    </a>
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="w-48 lg:w-64">
                    {record.landingUrl ? (
                      <a href={record.landingUrl.startsWith('http') ? record.landingUrl : `https://${record.landingUrl}`} target="_blank" rel="noreferrer" className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:underline text-xs truncate flex items-center gap-1" title={record.landingUrl}>
                        <span className="truncate">{record.landingUrl}</span> <ExternalLink className="w-3 h-3 flex-shrink-0" />
                      </a>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 text-xs">-</span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 font-medium">
                  {record.pageType || '-'}
                </td>
                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 font-medium">
                  {record.environment || 'ICMS'}
                </td>
                <td className="py-2.5 px-3">
                  <span className={`inline-flex px-2 py-1 rounded text-xs font-bold w-max ${record.status === 'Live' || record.status === 'Active' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'}`}>
                    {record.status || 'Live'}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex flex-col gap-1 w-48 truncate">
                    <span className="text-slate-700 dark:text-slate-200 font-medium">{record.ownerSoeid || '-'}</span>
                    <span className="text-slate-500 dark:text-slate-400 text-xs truncate" title={record.ownerEmail}>{record.ownerEmail || '-'}</span>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                  {record.ownerName || '-'}
                </td>
                <td className="py-2.5 px-3">
                  {record.expiryDate ? (
                    <span className={`font-medium ${new Date(record.expiryDate) < new Date() ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      {format(new Date(record.expiryDate), 'MMM d, yyyy')}
                    </span>
                  ) : '-'}
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                  <button 
                    onClick={() => {
                      if (IS_DB_MIGRATION_ACTIVE) {
                        alert('Database migration in progress. Editing records is disabled.');
                        return;
                      }
                      trackButtonClick('VanityURLs - Edit Record');
                      handleEdit(record);
                    }}
                    disabled={IS_DB_MIGRATION_ACTIVE}
                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Edit"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button 
                    onClick={() => {
                      if (IS_DB_MIGRATION_ACTIVE) {
                        alert('Database migration in progress. Deleting records is disabled.');
                        return;
                      }
                      trackButtonClick('VanityURLs - Delete Record');
                      handleDelete(record.id);
                    }}
                    disabled={IS_DB_MIGRATION_ACTIVE}
                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 sm:px-6">
            <div className="flex flex-1 justify-between sm:hidden">
              <button type="button" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1} className="relative inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">Previous</button>
              <button type="button" onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages} className="relative ml-3 inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">Next</button>
            </div>
            <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  Showing <span className="font-medium">{startIndex + 1}</span> to <span className="font-medium">{Math.min(startIndex + rowsPerPage, filteredRecords.length)}</span> of <span className="font-medium">{filteredRecords.length}</span> results
                </p>
              </div>
              <div>
                <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                  <button type="button" onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1} className="relative inline-flex items-center rounded-l-md px-2 py-2 text-slate-400 dark:text-slate-500 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 focus:z-20 focus:outline-offset-0 disabled:opacity-50 cursor-pointer">
                    <span className="sr-only">Previous</span>
                    &lt;
                  </button>
                  <span className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-900 dark:text-slate-100 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 focus:outline-offset-0">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button type="button" onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages} className="relative inline-flex items-center rounded-r-md px-2 py-2 text-slate-400 dark:text-slate-500 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 focus:z-20 focus:outline-offset-0 disabled:opacity-50 cursor-pointer">
                    <span className="sr-only">Next</span>
                    &gt;
                  </button>
                </nav>
              </div>
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <RecordForm 
          initialData={editingRecord}
          onClose={() => setShowForm(false)} 
          onSave={() => loadRecords()} 
          defaultPageType="Vanity URL"
        />
      )}

      {showImportForm && (
        <ImportForm 
          onClose={() => setShowImportForm(false)} 
          onSave={() => { loadRecords(); setShowImportForm(false); }} 
          defaultPageType="Vanity URL"
        />
      )}
    </div>
  );
}
