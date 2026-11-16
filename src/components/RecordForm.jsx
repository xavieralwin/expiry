import { useState } from 'react';
import { addRecord, updateRecord, fetchRecords } from '../lib/api';
import { trackButtonClick } from '../lib/analytics';
import { IS_DB_MIGRATION_ACTIVE } from '../lib/maintenance';

export default function RecordForm({ initialData, onClose, onSave, defaultPageType }) {
  const defaultFormState = {
    url: '',
    ownerSoeid: '',
    ownerEmail: '',
    pageType: defaultPageType || 'HTML',
    status: 'Live',
    expiryDate: '',
    ownerName: '',
    environment: 'ICMS',
    landingUrl: '',
    jiraNo: '',
    chgNo: '',
    releaseDate: '',
    wmrNo: ''
  };

  const [formData, setFormData] = useState(() => {
    const init = initialData ? { ...defaultFormState, ...initialData } : defaultFormState;
    if (init.expiryDate) init.expiryDate = init.expiryDate.substring(0, 10);
    if (init.releaseDate) init.releaseDate = init.releaseDate.substring(0, 10);
    return init;
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (IS_DB_MIGRATION_ACTIVE) {
      setError('Database migration is currently in progress. Saving data is disabled.');
      return;
    }
    setSaving(true);
    setError('');
    trackButtonClick(initialData ? 'RecordForm - Save Edit' : 'RecordForm - Save New');
    
    try {
      // Check for unique URL within its respective list
      // If we are editing, we ignore the check if the URL didn't change (or if type changed, we re-evaluate)
      if (!initialData || initialData.url !== formData.url || initialData.pageType !== formData.pageType) {
        const existingRecords = await fetchRecords();
        const getListCategory = (type) => {
          if (type === 'Akamai 301 Redirect') return 'Akamai 301 Redirect';
          if (type === 'Rewrite Rule') return 'Rewrite Rule';
          if (type === 'Vanity URL') return 'Vanity URL';
          return 'General';
        };

        const targetCategory = getListCategory(formData.pageType);

        const exists = existingRecords.some(r => {
           // If they don't belong to the same list category, they are not duplicates across lists
           if (getListCategory(r.pageType) !== targetCategory) return false;
           // If it's the exact same record we're editing, ignore
           if (initialData && r.id === initialData.id) return false;
           
           const normExisting = (r.url || '').toLowerCase().trim().replace(/\/index\.html?$/i, '').replace(/\/+$/, '');
           const normNew = (formData.url || '').toLowerCase().trim().replace(/\/index\.html?$/i, '').replace(/\/+$/, '');
           return normExisting === normNew;
        });
        if (exists) {
          setError('This URL already exists in this list. URLs must be unique per list.');
          setSaving(false);
          return;
        }
      }

      // Add or Update
      if (initialData && initialData.id) {
        await updateRecord(initialData.id, formData);
      } else {
        await addRecord(formData);
      }

      onSave();
      onClose();
    } catch (err) {
      console.error(err);
      setError('Failed to save record. Check console or firebase config.');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex justify-center items-center overflow-auto p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-800">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">{initialData ? 'Edit Record' : 'Add New Record'}</h2>
          <button type="button" onClick={onClose} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">✕</button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {IS_DB_MIGRATION_ACTIVE && (
            <div className="bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 p-4 rounded-xl text-sm border border-amber-200 dark:border-amber-900/50 flex items-start gap-2">
              <span className="font-bold">⚠️ Notice:</span>
              <span>Database migration is currently in progress. Data updates are disabled.</span>
            </div>
          )}
          {error && <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 p-3 rounded-lg text-sm border border-red-200 dark:border-red-900/50">{error}</div>}
          
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{formData.pageType === 'Akamai 301 Redirect' || formData.pageType === 'Rewrite Rule' ? 'Live URL (Must be unique)' : 'Full & Complete URL (Must be unique)'}</label>
            <input type="url" name="url" required value={formData.url} onChange={handleChange} placeholder="https://www.citibank.com.sg/..." className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
          </div>

          {(formData.pageType === 'Vanity URL' || formData.pageType === 'Akamai 301 Redirect' || formData.pageType === 'Rewrite Rule') && (
            <div className="bg-cyan-50/50 dark:bg-cyan-950/30 p-4 rounded-xl border border-cyan-100 dark:border-cyan-900/40">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">{formData.pageType === 'Rewrite Rule' ? 'Origin URL' : 'Destination/Landing URL'}</label>
              <input type="text" name="landingUrl" value={formData.landingUrl} onChange={handleChange} placeholder={formData.pageType === 'Rewrite Rule' ? "https://..." : "e.g. www.100gourmet.sg/"} className="w-full border border-slate-300 dark:border-slate-700 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500" />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">The actual destination the URL redirects to.</p>
            </div>
          )}

          {formData.pageType !== 'Akamai 301 Redirect' && formData.pageType !== 'Rewrite Rule' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Content owner SOEID</label>
                <input type="text" name="ownerSoeid" required={formData.pageType !== 'Akamai 301 Redirect'} value={formData.ownerSoeid} onChange={handleChange} placeholder="e.g. AB12345" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Content Owner Email ID</label>
                <input type="email" name="ownerEmail" required={formData.pageType !== 'Akamai 301 Redirect'} value={formData.ownerEmail} onChange={handleChange} placeholder="owner@citi.com" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
              </div>
            </div>
          )}

          {formData.pageType !== 'Rewrite Rule' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Page Type</label>
                <select name="pageType" value={formData.pageType} onChange={handleChange} className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all">
                  <option value="HTML">HTML</option>
                  <option value="PDF">PDF</option>
                  <option value="EDM">EDM</option>
                  <option value="Landing page">Landing page</option>
                  <option value="Vanity URL">Vanity URL</option>
                  <option value="Akamai 301 Redirect">Akamai 301 Redirect</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {formData.pageType !== 'Akamai 301 Redirect' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Page Status</label>
                    <select name="status" value={formData.status} onChange={handleChange} className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all">
                      <option value="Live">Live</option>
                      <option value="Deleted">Deleted</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Environment</label>
                    <select name="environment" value={formData.environment} onChange={handleChange} className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all">
                      <option value="ICMS">ICMS</option>
                      <option value="AEM">AEM</option>
                      <option value="Drupal">Drupal</option>
                    </select>
                  </div>

                  <div className="lg:col-span-1">
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Expiry Date</label>
                    <input type="date" name="expiryDate" required={formData.pageType !== 'Akamai 301 Redirect'} value={formData.expiryDate} onChange={handleChange} className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
                  </div>
                </>
              )}
            </div>
          )}

          {formData.pageType !== 'Akamai 301 Redirect' && formData.pageType !== 'Rewrite Rule' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Content Owner</label>
                <input type="text" name="ownerName" required={formData.pageType !== 'Akamai 301 Redirect'} value={formData.ownerName} onChange={handleChange} placeholder="Owner Name" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">WMR No</label>
                <input type="text" name="wmrNo" value={formData.wmrNo || ''} onChange={handleChange} placeholder="e.g. WMR12345" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
              </div>
            </div>
          )}

          {(formData.pageType === 'Akamai 301 Redirect' || formData.pageType === 'Rewrite Rule') && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">CHG</label>
                <input type="text" name="chgNo" value={formData.chgNo || ''} onChange={handleChange} placeholder="e.g. CHG0123456" className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Release Date</label>
                <input type="date" name="releaseDate" value={formData.releaseDate || ''} onChange={handleChange} className="w-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg p-2 focus:ring-2 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-none transition-all" />
              </div>
            </div>
          )}

          <div className="pt-4 flex justify-end space-x-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => { trackButtonClick('RecordForm - Cancel'); onClose(); }} disabled={saving} className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">Cancel</button>
            <button type="submit" disabled={saving || IS_DB_MIGRATION_ACTIVE} className="px-6 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-sm rounded-lg font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer">
              {saving ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
