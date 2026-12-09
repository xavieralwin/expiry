const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

let cachedRecords = null;
let activeFetchPromise = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 30000; // 30 seconds

export function invalidateCache() {
  cachedRecords = null;
  activeFetchPromise = null;
  cacheTimestamp = 0;
}

export async function fetchRecords() {
  const now = Date.now();
  if (cachedRecords && (now - cacheTimestamp < CACHE_TTL_MS)) {
    return cachedRecords;
  }

  if (activeFetchPromise) {
    return activeFetchPromise;
  }

  activeFetchPromise = fetch(`${API_BASE}/urls`)
    .then(response => {
      if (!response.ok) throw new Error('Failed to fetch records');
      return response.json();
    })
    .then(data => {
      cachedRecords = data;
      cacheTimestamp = Date.now();
      activeFetchPromise = null;
      return data;
    })
    .catch(err => {
      activeFetchPromise = null;
      throw err;
    });

  return activeFetchPromise;
}

export async function addRecord(data) {
  const response = await fetch(`${API_BASE}/urls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error('Failed to add record');
  invalidateCache();
  return response.json();
}

export async function updateRecord(id, data) {
  const response = await fetch(`${API_BASE}/urls/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!response.ok) throw new Error('Failed to update record');
  invalidateCache();
  return response.json();
}

export async function deleteRecord(id) {
  const response = await fetch(`${API_BASE}/urls/${id}`, {
    method: 'DELETE'
  });
  if (!response.ok) throw new Error('Failed to delete record');
  invalidateCache();
  return response.json();
}

export async function batchImportCustomAPI(items) {
  const response = await fetch(`${API_BASE}/urls/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items })
  });
  if (!response.ok) throw new Error('Failed to import records');
  invalidateCache();
  return response.json();
}

export async function sendExpiryNotifications(records) {
  const response = await fetch(`${API_BASE}/urls/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ records })
  });
  if (!response.ok) throw new Error('Failed to send notifications');
  return response.json();
}

// ==================== MA LEAVES API HELPERS ====================

const INITIAL_MA_LEAVES = [
  { id: 'ma-1', seoId: 'AJ26015', idName: 'Alwin', mappingIds: 'Project', fromDate: '03-09-2026', toDate: '03-13-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-2', seoId: 'am28856', idName: 'Asaithambi', mappingIds: 'Moenage', fromDate: '03-16-2026', toDate: '03-20-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-3', seoId: 'AV90366', idName: 'Arun Kumar', mappingIds: 'BAU', fromDate: '04-13-2026', toDate: '04-17-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-4', seoId: 'Dj26014', idName: 'Dhanya', mappingIds: 'MC', fromDate: '05-04-2026', toDate: '05-08-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-5', seoId: 'DS13421', idName: 'Deepika', mappingIds: 'MboL', fromDate: '05-11-2026', toDate: '05-15-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-6', seoId: 'KA10005', idName: 'Ankit', mappingIds: 'Moenage', fromDate: '06-08-2026', toDate: '06-12-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-7', seoId: 'mm33844', idName: 'Mahadevi', mappingIds: 'BAU', fromDate: '07-06-2026', toDate: '07-10-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-8', seoId: 'nc70471', idName: 'Naveen', mappingIds: 'Project', fromDate: '07-13-2026', toDate: '07-17-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-9', seoId: 'Pg52851', idName: 'Prem Kumar', mappingIds: 'BAU', fromDate: '08-03-2026', toDate: '08-07-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-10', seoId: 'ps09955', idName: 'Sunil Jagtap, Pratik', mappingIds: 'BAU', fromDate: '08-10-2026', toDate: '08-14-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-11', seoId: 'SM39849', idName: 'Santhosh', mappingIds: 'BAU', fromDate: '09-14-2026', toDate: '09-18-2026', applied: 'Done', maStatus: 'Completed' },
  { id: 'ma-12', seoId: 'vb55549', idName: 'Vasanthakumar', mappingIds: 'Moenage', fromDate: '10-12-2026', toDate: '10-16-2026', applied: 'Done', maStatus: 'Not started' },
  { id: 'ma-13', seoId: 'TR71869', idName: 'Tamilarasi Rathinavelu', mappingIds: '', fromDate: '', toDate: '', applied: '', maStatus: 'Not started' }
];

export async function fetchMALeaves() {
  try {
    const res = await fetch(`${API_BASE}/ma-leaves`);
    if (!res.ok) throw new Error('API Error');
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      localStorage.setItem('ma_leaves_backup', JSON.stringify(data));
      return data;
    }
  } catch {
    // Fallback to localStorage or INITIAL_MA_LEAVES
  }
  const stored = localStorage.getItem('ma_leaves_backup');
  if (stored) {
    try { return JSON.parse(stored); } catch { /* ignore */ }
  }
  localStorage.setItem('ma_leaves_backup', JSON.stringify(INITIAL_MA_LEAVES));
  return INITIAL_MA_LEAVES;
}

export async function addMALeave(data) {
  try {
    const res = await fetch(`${API_BASE}/ma-leaves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch { /* ignore */ }

  const current = await fetchMALeaves();
  const newItem = { id: `ma-${Date.now()}`, ...data };
  const updated = [newItem, ...current];
  localStorage.setItem('ma_leaves_backup', JSON.stringify(updated));
  return newItem;
}

export async function updateMALeave(id, data) {
  try {
    const res = await fetch(`${API_BASE}/ma-leaves/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch { /* ignore */ }

  const current = await fetchMALeaves();
  const updated = current.map(item => item.id === id ? { ...item, ...data } : item);
  localStorage.setItem('ma_leaves_backup', JSON.stringify(updated));
  return { id, ...data };
}

export async function deleteMALeave(id) {
  try {
    const res = await fetch(`${API_BASE}/ma-leaves/${id}`, { method: 'DELETE' });
    if (res.ok) return await res.json();
  } catch { /* ignore */ }

  const current = await fetchMALeaves();
  const updated = current.filter(item => item.id !== id);
  localStorage.setItem('ma_leaves_backup', JSON.stringify(updated));
  return { success: true, id };
}

// ==================== SOE ACCESS API HELPERS ====================

const INITIAL_SOE_ACCESS = [
  { id: 'soe-1', name: 'Alwin', soeId: 'AJ26015', email: 'alwin.johnpackiam@citi.com', accessFlags: { drupal_sg: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, drupal_cloud_sg: true, drupal_cloud_ipb: true, drupal_cloud_uat2_sg: true, drupal_cloud_uat2_ipb: true, moengage_sg: true, aem_sg: true, aem_uat2_sg: true, akamai_sg: true, intralinks: true } },
  { id: 'soe-2', name: 'Ankit', soeId: 'KA10005', email: 'kushagra.ankit.amitverma@citi.com', accessFlags: {} },
  { id: 'soe-3', name: 'Asaithambi', soeId: 'AM28856', email: 'asaithambi@citi.com', accessFlags: {} },
  { id: 'soe-4', name: 'Arun', soeId: 'AV90366', email: 'arunkumar.venu@citi.com', accessFlags: {} },
  { id: 'soe-5', name: 'Dhanya', soeId: 'DJ26014', email: 'dhanya.jamesgodwin@citi.com', accessFlags: {} },
  { id: 'soe-6', name: 'Naveen', soeId: 'NC70471', email: 'naveen.c@citi.com', accessFlags: { drupal_sg: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, drupal_cloud_sg: true, moengage_sg: true, moengage_ipb: true, aem_sg: true, akamai_sg: true, intralinks: true } },
  { id: 'soe-7', name: 'Premkumar', soeId: 'PG52851', email: 'premkumar.govindaannan@citi.com', accessFlags: {} },
  { id: 'soe-8', name: 'Sunil', soeId: 'PS09955', email: 'sunil.pratick@citi.com', accessFlags: {} },
  { id: 'soe-9', name: 'Santhosh', soeId: 'SM39849', email: 'santhosh.kumar.murugesan@citi.com', accessFlags: { drupal_sg: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, drupal_cloud_sg: true, moengage_sg: true, moengage_ipb: true, aem_sg: true } },
  { id: 'soe-10', name: 'Deepika', soeId: 'SV52825', email: 'deepikasanglilimuthu@citi.com', accessFlags: { drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_ipb: true, aem_sg: true } },
  { id: 'soe-11', name: 'Vasanth', soeId: 'VB55549', email: 'vasanthakumar.baskaran@citi.com', accessFlags: { drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_ipb: true, aem_sg: true } },
  { id: 'soe-12', name: 'Mahadevi', soeId: 'MM33844', email: 'mahadevi.marichamy@citi.com', accessFlags: { drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_ipb: true, aem_sg: true } },
  { id: 'soe-13', name: 'Tamillarasi', soeId: 'TR71869', email: 'tamilarasi.rathinavelu@citi.com', accessFlags: { drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_sg: true } }
];

export async function fetchSOEAccess() {
  try {
    const res = await fetch(`${API_BASE}/soe-access`);
    if (!res.ok) throw new Error('API Error');
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      localStorage.setItem('soe_access_backup', JSON.stringify(data));
      return data;
    }
  } catch { /* ignore */ }

  const stored = localStorage.getItem('soe_access_backup');
  if (stored) {
    try { return JSON.parse(stored); } catch { /* ignore */ }
  }
  localStorage.setItem('soe_access_backup', JSON.stringify(INITIAL_SOE_ACCESS));
  return INITIAL_SOE_ACCESS;
}

export async function addSOEResource(data) {
  try {
    const res = await fetch(`${API_BASE}/soe-access`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch { /* ignore */ }

  const current = await fetchSOEAccess();
  const newItem = { id: `soe-${Date.now()}`, ...data };
  const updated = [newItem, ...current];
  localStorage.setItem('soe_access_backup', JSON.stringify(updated));
  return newItem;
}

export async function updateSOEResource(id, data) {
  try {
    const res = await fetch(`${API_BASE}/soe-access/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (res.ok) return await res.json();
  } catch { /* ignore */ }

  const current = await fetchSOEAccess();
  const updated = current.map(item => item.id === id ? { ...item, ...data } : item);
  localStorage.setItem('soe_access_backup', JSON.stringify(updated));
  return { id, ...data };
}

export async function deleteSOEResource(id) {
  try {
    const res = await fetch(`${API_BASE}/soe-access/${id}`, { method: 'DELETE' });
    if (res.ok) return await res.json();
  } catch { /* ignore */ }

  const current = await fetchSOEAccess();
  const updated = current.filter(item => item.id !== id);
  localStorage.setItem('soe_access_backup', JSON.stringify(updated));
  return { success: true, id };
}

// ==================== GOOGLE SHEET TRACKER API HELPERS ====================

const GOOGLE_SCRIPT_FALLBACK_URL = 'https://script.google.com/macros/s/AKfycbx4PSVnMOJsXjUQMaW46keHRG_3XpJLwLUbn9Kzi9nbdwsroUyPeiVDN9b9eltM2wrLrg/exec';

export async function fetchTrackerData() {
  try {
    const res = await fetch(`${API_BASE}/tracker`);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.rows) && data.rows.length > 0) {
        localStorage.setItem('tracker_data_backup', JSON.stringify(data));
        return data;
      }
    }
  } catch (err) {
    console.warn('Backend /api/tracker unreachable, trying direct Google Sheet fallback...', err);
  }

  // Direct fetch fallback in case backend is down or running purely frontend
  try {
    const res = await fetch(GOOGLE_SCRIPT_FALLBACK_URL, { redirect: 'follow' });
    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const payload = {
          rows,
          lastSynced: new Date().toISOString(),
          totalRows: rows.length
        };
        localStorage.setItem('tracker_data_backup', JSON.stringify(payload));
        return payload;
      }
    }
  } catch (err) {
    console.warn('Direct Google script fetch failed, checking localStorage backup...', err);
  }

  const stored = localStorage.getItem('tracker_data_backup');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch { /* ignore */ }
  }

  return { rows: [], lastSynced: null, totalRows: 0 };
}

export async function syncTrackerData() {
  try {
    const res = await fetch(`${API_BASE}/tracker/sync`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.rows)) {
        localStorage.setItem('tracker_data_backup', JSON.stringify(data));
        return data;
      }
    }
  } catch (err) {
    console.warn('Backend /api/tracker/sync unreachable, trying direct Google Sheet fallback...', err);
  }

  // Direct fetch fallback
  const res = await fetch(GOOGLE_SCRIPT_FALLBACK_URL, { redirect: 'follow' });
  if (!res.ok) throw new Error('Failed to fetch from Google Sheet');
  const rows = await res.json();
  const payload = {
    rows,
    lastSynced: new Date().toISOString(),
    totalRows: rows.length
  };
  localStorage.setItem('tracker_data_backup', JSON.stringify(payload));
  return payload;
}

// ==========================================
// CALCULATOR CODE DIFFERENCE TRACKER APIS
// ==========================================

export async function fetchCalculators() {
  const res = await fetch(`${API_BASE}/calculators`);
  if (!res.ok) throw new Error('Failed to fetch calculators');
  return res.json();
}

export async function createCalculatorDefinition(data) {
  const res = await fetch(`${API_BASE}/calculators`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create page');
  }
  return res.json();
}

export async function updateCalculatorDefinition(id, data) {
  const res = await fetch(`${API_BASE}/calculators/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Failed to update calculator details');
  return res.json();
}

export async function deleteCalculatorDefinition(id) {
  const res = await fetch(`${API_BASE}/calculators/${id}`, {
    method: 'DELETE'
  });
  if (!res.ok) throw new Error('Failed to delete page');
  return res.json();
}

export async function fetchCalculatorVersions(calculatorId) {
  const res = await fetch(`${API_BASE}/calculators/${calculatorId}/versions`);
  if (!res.ok) throw new Error('Failed to fetch versions');
  return res.json();
}

export async function fetchVersionDetails(versionId) {
  const res = await fetch(`${API_BASE}/calculators/versions/${versionId}`);
  if (!res.ok) throw new Error('Failed to fetch version details');
  return res.json();
}

export async function saveCalculatorVersion(calculatorId, data) {
  const res = await fetch(`${API_BASE}/calculators/${calculatorId}/versions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to save calculator version');
  }
  return res.json();
}

export async function submitCheckerReview(versionId, reviewData) {
  const res = await fetch(`${API_BASE}/calculators/versions/${versionId}/review`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reviewData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to submit checker review');
  }
  return res.json();
}

export async function deleteCalculatorVersion(versionId) {
  const res = await fetch(`${API_BASE}/calculators/versions/${versionId}`, {
    method: 'DELETE'
  });
  if (!res.ok) throw new Error('Failed to delete version');
  return res.json();
}

// ==================== MONITORED URLs API HELPERS ====================

export async function fetchMonitoredUrls() {
  const res = await fetch(`${API_BASE}/monitor-urls`);
  if (!res.ok) throw new Error('Failed to fetch monitored URLs');
  return res.json();
}

export async function addMonitoredUrl(data) {
  const res = await fetch(`${API_BASE}/monitor-urls`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add URL');
  }
  return res.json();
}

export async function batchImportMonitoredUrls(items) {
  const res = await fetch(`${API_BASE}/monitor-urls/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to import URLs');
  }
  return res.json();
}

export async function updateMonitoredUrl(id, data) {
  const res = await fetch(`${API_BASE}/monitor-urls/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Failed to update monitored URL');
  return res.json();
}

export async function deleteMonitoredUrl(id) {
  const res = await fetch(`${API_BASE}/monitor-urls/${id}`, {
    method: 'DELETE'
  });
  if (!res.ok) throw new Error('Failed to delete monitored URL');
  return res.json();
}

export async function checkMonitoredUrls(ids = null) {
  const res = await fetch(`${API_BASE}/monitor-urls/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ids ? { ids } : {})
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to check URLs');
  }
  return res.json();
}

export async function fetchMonitorSchedule() {
  const res = await fetch(`${API_BASE}/monitor-urls/schedule`);
  if (!res.ok) throw new Error('Failed to fetch monitor schedule');
  return res.json();
}

export async function updateMonitorSchedule(data) {
  const res = await fetch(`${API_BASE}/monitor-urls/schedule`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Failed to update monitor schedule');
  return res.json();
}





