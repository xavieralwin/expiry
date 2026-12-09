import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { initDb, parseMonitoredUrlMetadata } from './db.js';
import nodemailer from 'nodemailer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Use standard 3001 locally or PORT from env, but let's stick to 8080 if environment provides it
const PORT = process.env.PORT || 3001;

// Fully permissive CORS since frontend URL might be dynamic
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});
let db;

initDb().then(database => {
  db = database;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    startMonitorScheduler();
  });
}).catch(err => {
  console.error("Failed to initialize database", err);
});

// GET /api/urls
app.get('/api/urls', async (req, res) => {
  try {
    const urls = await db.all('SELECT * FROM urls ORDER BY updatedAt DESC');
    res.json(urls);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch URLs' });
  }
});

// POST /api/urls
app.post('/api/urls', async (req, res) => {
  try {
    const id = req.body.id || uuidv4();
    const now = new Date().toISOString();
    const { url, landingUrl, ownerName, ownerSoeid, ownerEmail, pageType, status, expiryDate, environment, jiraNo, chgNo, releaseDate, wmrNo } = req.body;
    
    await db.run(
      `INSERT INTO urls (id, url, landingUrl, ownerName, ownerSoeid, ownerEmail, pageType, status, expiryDate, environment, jiraNo, chgNo, releaseDate, wmrNo, createdAt, updatedAt) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, url, landingUrl, ownerName, ownerSoeid, ownerEmail, pageType, status, expiryDate, environment || 'ICMS', jiraNo, chgNo, releaseDate, wmrNo, now, now]
    );
    
    const newRecord = await db.get('SELECT * FROM urls WHERE id = ?', id);
    res.status(201).json(newRecord);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create URL' });
  }
});

// PUT /api/urls/:id
app.put('/api/urls/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date().toISOString();
    const { url, landingUrl, ownerName, ownerSoeid, ownerEmail, pageType, status, expiryDate, environment, jiraNo, chgNo, releaseDate, wmrNo } = req.body;
    
    await db.run(
      `UPDATE urls SET url = ?, landingUrl = ?, ownerName = ?, ownerSoeid = ?, ownerEmail = ?, pageType = ?, status = ?, expiryDate = ?, environment = ?, jiraNo = ?, chgNo = ?, releaseDate = ?, wmrNo = ?, updatedAt = ? WHERE id = ?`,
      [url, landingUrl, ownerName, ownerSoeid, ownerEmail, pageType, status, expiryDate, environment || 'ICMS', jiraNo, chgNo, releaseDate, wmrNo, now, id]
    );
    
    const updatedRecord = await db.get('SELECT * FROM urls WHERE id = ?', id);
    res.json(updatedRecord);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update URL' });
  }
});

// DELETE /api/urls/:id
app.delete('/api/urls/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.run('DELETE FROM urls WHERE id = ?', id);
    res.json({ success: true, id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete URL' });
  }
});

// POST /api/urls/batch
app.post('/api/urls/batch', async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'Invalid items array' });
    }
    
    const now = new Date().toISOString();
    
    await db.run('BEGIN TRANSACTION');
    
    for (const item of items) {
      const id = item.id || uuidv4();
      await db.run(
        `INSERT INTO urls (id, url, landingUrl, ownerName, ownerSoeid, ownerEmail, pageType, status, expiryDate, environment, jiraNo, chgNo, releaseDate, wmrNo, createdAt, updatedAt) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, item.url, item.landingUrl, item.ownerName, item.ownerSoeid, item.ownerEmail, item.pageType, item.status, item.expiryDate, item.environment || 'ICMS', item.jiraNo, item.chgNo, item.releaseDate, item.wmrNo, now, now]
      );
    }
    
    await db.run('COMMIT');
    res.json({ success: true, count: items.length });
  } catch (error) {
    await db.run('ROLLBACK');
    console.error(error);
    res.status(500).json({ error: 'Failed to batch insert URLs' });
  }
});

// POST /api/urls/notify
app.post('/api/urls/notify', async (req, res) => {
  try {
    const { records } = req.body;
    if (!records || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'No records provided' });
    }

    // SMTP configuration from environment variables
    let transporter;
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.ethereal.email',
        port: process.env.SMTP_PORT || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER, 
          pass: process.env.SMTP_PASS, 
        },
      });
    } else {
      // Fallback to auto-generated test account for local testing
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    }

    // Send to specific admin people as requested
    const adminEmails = process.env.ADMIN_EMAIL_RECIPIENTS || 'alwin@xerago.com';

    // Generate HTML for the email
    const rowsHtml = records.map(r => `
      <tr>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; word-break: break-all;">
          <a href="${r.url}" style="color: #a78bfa; text-decoration: none;">${r.url}</a>
        </td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #475569; word-wrap: break-word;">${r.ownerName || '-'}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #475569; word-wrap: break-word;">${r.ownerEmail || '-'}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #f97316; font-weight: bold; white-space: nowrap;">
          ${r.expiryDate ? new Date(r.expiryDate).toLocaleDateString() : '-'}
        </td>
      </tr>
    `).join('');

    const htmlBody = `
      <div style="font-family: 'Inter', Arial, sans-serif; background-color: #f8fafc; padding: 40px 20px; font-size: 14px;">
        <div style="max-width: 800px; margin: 0 auto; background-color: #ffffff; border-radius: 24px; padding: 32px; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
          <h2 style="color: #f97316; margin-top: 0; font-size: 20px;">
            🚨 Action Required: Expiring URLs
          </h2>
          <p style="color: #475569; font-size: 14px; line-height: 1.5;">The following URLs are expiring soon and require your review:</p>
          
          <table style="width: 100%; border-collapse: collapse; text-align: left; margin: 24px 0; table-layout: fixed;">
            <thead>
              <tr style="background-color: #f8fafc;">
                <th style="width: 45%; padding: 10px 14px; border-bottom: 2px solid #e2e8f0; font-size: 13px; color: #1e293b; font-weight: 600;">URL</th>
                <th style="width: 25%; padding: 10px 14px; border-bottom: 2px solid #e2e8f0; font-size: 13px; color: #1e293b; font-weight: 600;">Content Owner</th>
                <th style="width: 15%; padding: 10px 14px; border-bottom: 2px solid #e2e8f0; font-size: 13px; color: #1e293b; font-weight: 600;">Owner Email</th>
                <th style="width: 15%; padding: 10px 14px; border-bottom: 2px solid #e2e8f0; font-size: 13px; color: #1e293b; font-weight: 600;">Expiry Date</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          
          <p style="color: #475569; font-size: 14px; line-height: 1.5; margin-bottom: 32px;">Please take action to renew or delete these pages in the system.</p>
          
          <div style="font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 24px;">
            This is an automated notification from the URL Expiry Tracker.
          </div>
        </div>
      </div>
    `;

    const mailOptions = {
      from: process.env.SMTP_FROM || '"URL Expiry Tracker" <noreply@example.com>',
      to: adminEmails,
      subject: `[Alert] ${records.length} URLs Expiring Soon`,
      html: htmlBody,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("Message sent: %s", info.messageId);

    // For ethereal email testing (if no credentials provided, nodemailer provides test URLs)
    let previewUrl = '';
    if (!process.env.SMTP_USER || process.env.SMTP_HOST === 'smtp.ethereal.email') {
       previewUrl = nodemailer.getTestMessageUrl(info);
       console.log("Preview URL: %s", previewUrl);
    }

    res.json({ success: true, messageId: info.messageId, previewUrl });
  } catch (error) {
    console.error("Email error:", error);
    res.status(500).json({ error: 'Failed to send emails. Check your SMTP configuration.' });
  }
});

// ==================== MA LEAVES API ====================

// GET /api/ma-leaves
app.get('/api/ma-leaves', async (req, res) => {
  try {
    const leaves = await db.all('SELECT * FROM ma_leaves ORDER BY idName ASC');
    res.json(leaves);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch MA leaves' });
  }
});

// POST /api/ma-leaves
app.post('/api/ma-leaves', async (req, res) => {
  try {
    const id = req.body.id || `ma-${uuidv4()}`;
    const now = new Date().toISOString();
    const { seoId, idName, mappingIds, fromDate, toDate, applied, maStatus } = req.body;
    
    await db.run(
      `INSERT INTO ma_leaves (id, seoId, idName, mappingIds, fromDate, toDate, applied, maStatus, createdAt, updatedAt) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, seoId, idName, mappingIds || '', fromDate || '', toDate || '', applied || 'Done', maStatus || 'Not started', now, now]
    );
    
    const newRecord = await db.get('SELECT * FROM ma_leaves WHERE id = ?', id);
    res.status(201).json(newRecord);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create MA leave record' });
  }
});

// PUT /api/ma-leaves/:id
app.put('/api/ma-leaves/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date().toISOString();
    const { seoId, idName, mappingIds, fromDate, toDate, applied, maStatus } = req.body;
    
    await db.run(
      `UPDATE ma_leaves SET seoId = ?, idName = ?, mappingIds = ?, fromDate = ?, toDate = ?, applied = ?, maStatus = ?, updatedAt = ? WHERE id = ?`,
      [seoId, idName, mappingIds, fromDate, toDate, applied, maStatus, now, id]
    );
    
    const updatedRecord = await db.get('SELECT * FROM ma_leaves WHERE id = ?', id);
    res.json(updatedRecord);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update MA leave record' });
  }
});

// DELETE /api/ma-leaves/:id
app.delete('/api/ma-leaves/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.run('DELETE FROM ma_leaves WHERE id = ?', id);
    res.json({ success: true, id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete MA leave record' });
  }
});

// ==================== SOE ACCESS API ====================

// GET /api/soe-access
app.get('/api/soe-access', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM soe_access ORDER BY name ASC');
    const result = rows.map(r => ({
      ...r,
      accessFlags: r.accessFlags ? JSON.parse(r.accessFlags) : {}
    }));
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch SOE access list' });
  }
});

// POST /api/soe-access
app.post('/api/soe-access', async (req, res) => {
  try {
    const id = req.body.id || `soe-${uuidv4()}`;
    const now = new Date().toISOString();
    const { name, soeId, email, accessFlags } = req.body;
    const flagsJson = JSON.stringify(accessFlags || {});

    await db.run(
      `INSERT INTO soe_access (id, name, soeId, email, accessFlags, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, name, soeId, email || '', flagsJson, now, now]
    );

    const newRecord = await db.get('SELECT * FROM soe_access WHERE id = ?', id);
    res.status(201).json({
      ...newRecord,
      accessFlags: newRecord.accessFlags ? JSON.parse(newRecord.accessFlags) : {}
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create SOE resource' });
  }
});

// PUT /api/soe-access/:id
app.put('/api/soe-access/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const now = new Date().toISOString();
    const { name, soeId, email, accessFlags } = req.body;
    const flagsJson = JSON.stringify(accessFlags || {});

    await db.run(
      `UPDATE soe_access SET name = ?, soeId = ?, email = ?, accessFlags = ?, updatedAt = ? WHERE id = ?`,
      [name, soeId, email, flagsJson, now, id]
    );

    const updatedRecord = await db.get('SELECT * FROM soe_access WHERE id = ?', id);
    res.json({
      ...updatedRecord,
      accessFlags: updatedRecord.accessFlags ? JSON.parse(updatedRecord.accessFlags) : {}
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update SOE resource' });
  }
});

// DELETE /api/soe-access/:id
app.delete('/api/soe-access/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.run('DELETE FROM soe_access WHERE id = ?', id);
    res.json({ success: true, id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete SOE resource' });
  }
});

// ==================== GOOGLE SHEET TRACKER API ====================
const GOOGLE_SHEET_TRACKER_URL = process.env.GOOGLE_SHEET_TRACKER_URL || 'https://script.google.com/macros/s/AKfycbx4PSVnMOJsXjUQMaW46keHRG_3XpJLwLUbn9Kzi9nbdwsroUyPeiVDN9b9eltM2wrLrg/exec';

let trackerCache = null;
let trackerCacheTimestamp = null;
const trackerCachePath = path.join(__dirname, '../data/tracker_cache.json');

function loadTrackerCacheFromFile() {
  try {
    if (fs.existsSync(trackerCachePath)) {
      const raw = fs.readFileSync(trackerCachePath, 'utf-8');
      const parsed = JSON.parse(raw);
      trackerCache = parsed.rows || [];
      trackerCacheTimestamp = parsed.lastSynced || new Date().toISOString();
    }
  } catch (err) {
    console.error('Failed to load tracker cache from file:', err);
  }
}

loadTrackerCacheFromFile();

async function fetchGoogleSheetData() {
  const response = await fetch(GOOGLE_SHEET_TRACKER_URL, { redirect: 'follow' });
  if (!response.ok) throw new Error(`Google Sheet fetch failed: ${response.status} ${response.statusText}`);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('Invalid format returned from Google Sheet');

  trackerCache = rows;
  trackerCacheTimestamp = new Date().toISOString();

  try {
    const dir = path.dirname(trackerCachePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(trackerCachePath, JSON.stringify({
      lastSynced: trackerCacheTimestamp,
      totalRows: rows.length,
      rows: rows
    }));
  } catch (err) {
    console.error('Failed to persist tracker cache to disk:', err);
  }

  return { rows, lastSynced: trackerCacheTimestamp, totalRows: rows.length };
}

// GET /api/tracker
app.get('/api/tracker', async (req, res) => {
  try {
    if (!trackerCache || trackerCache.length === 0) {
      const data = await fetchGoogleSheetData();
      return res.json(data);
    }
    res.json({
      rows: trackerCache,
      lastSynced: trackerCacheTimestamp,
      totalRows: trackerCache.length
    });
  } catch (error) {
    console.error('Tracker API error:', error);
    if (trackerCache && trackerCache.length > 0) {
      return res.json({
        rows: trackerCache,
        lastSynced: trackerCacheTimestamp,
        totalRows: trackerCache.length,
        warning: 'Serving cached data due to network error'
      });
    }
    res.status(500).json({ error: 'Failed to fetch tracker data from Google Sheet' });
  }
});

// POST /api/tracker/sync
app.post('/api/tracker/sync', async (req, res) => {
  try {
    const data = await fetchGoogleSheetData();
    res.json(data);
  } catch (error) {
    console.error('Tracker sync error:', error);
    res.status(500).json({ error: 'Failed to sync with Google Sheet: ' + error.message });
  }
});

// ==========================================
// CALCULATOR CODE DIFFERENCE TRACKER APIS
// ==========================================

function computeLineDiffStats(oldText, newText) {
  if (!oldText) {
    const count = newText ? newText.split(/\r?\n/).length : 0;
    return { added: count, removed: 0 };
  }
  const oldLines = oldText.split(/\r?\n/);
  const newLines = newText.split(/\r?\n/);
  const oldCounts = {};
  for (const l of oldLines) oldCounts[l] = (oldCounts[l] || 0) + 1;
  const newCounts = {};
  for (const l of newLines) newCounts[l] = (newCounts[l] || 0) + 1;

  let added = 0;
  for (const l of newLines) {
    if (!oldCounts[l] || oldCounts[l] <= 0) {
      added++;
    } else {
      oldCounts[l]--;
    }
  }

  let removed = 0;
  for (const l of oldLines) {
    if (!newCounts[l] || newCounts[l] <= 0) {
      removed++;
    } else {
      newCounts[l]--;
    }
  }
  return { added, removed };
}

// GET /api/calculators - List all 4 calculators with metadata & summary stats
app.get('/api/calculators', async (req, res) => {
  try {
    const calculators = await db.all('SELECT * FROM calculator_definitions ORDER BY id ASC');
    const enriched = await Promise.all(
      calculators.map(async (c) => {
        const stats = await db.get(
          `SELECT 
             COUNT(*) as totalVersions,
             SUM(CASE WHEN status = 'Pending Review' THEN 1 ELSE 0 END) as pendingCount
           FROM calculator_code_versions 
           WHERE calculatorId = ?`,
          [c.id]
        );
        const latest = await db.get(
          `SELECT id, versionTag, modifiedBy, reasonForChange, ticketNo, status, createdAt 
           FROM calculator_code_versions 
           WHERE calculatorId = ? 
           ORDER BY createdAt DESC LIMIT 1`,
          [c.id]
        );
        return {
          ...c,
          totalVersions: stats && stats.totalVersions ? stats.totalVersions : 0,
          pendingCount: stats && stats.pendingCount ? stats.pendingCount : 0,
          latestVersion: latest || null
        };
      })
    );
    res.json(enriched);
  } catch (error) {
    console.error('Error fetching calculators:', error);
    res.status(500).json({ error: 'Failed to fetch calculators' });
  }
});

// POST /api/calculators - Add a new Page to track
app.post('/api/calculators', async (req, res) => {
  try {
    const { name, description, category } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Page name is required' });
    }
    const id = `page-${uuidv4().slice(0, 8)}`;
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO calculator_definitions (id, name, description, category, updatedAt) VALUES (?, ?, ?, ?, ?)`,
      [id, name.trim(), (description || '').trim(), category || 'AEM Page', now]
    );
    const created = await db.get('SELECT * FROM calculator_definitions WHERE id = ?', [id]);
    res.status(201).json({
      ...created,
      totalVersions: 0,
      pendingCount: 0,
      latestVersion: null
    });
  } catch (error) {
    console.error('Error creating page definition:', error);
    res.status(500).json({ error: 'Failed to create page' });
  }
});

// PUT /api/calculators/:id - Rename / edit calculator metadata
app.put('/api/calculators/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category } = req.body;
    const now = new Date().toISOString();
    await db.run(
      `UPDATE calculator_definitions SET name = ?, description = ?, category = ?, updatedAt = ? WHERE id = ?`,
      [name, description, category || 'AEM Page', now, id]
    );
    const updated = await db.get('SELECT * FROM calculator_definitions WHERE id = ?', [id]);
    res.json(updated);
  } catch (error) {
    console.error('Error updating calculator definition:', error);
    res.status(500).json({ error: 'Failed to update calculator' });
  }
});

// DELETE /api/calculators/:id - Delete a page and its versions
app.delete('/api/calculators/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.run('DELETE FROM calculator_definitions WHERE id = ?', [id]);
    await db.run('DELETE FROM calculator_code_versions WHERE calculatorId = ?', [id]);
    res.json({ success: true, id });
  } catch (error) {
    console.error('Error deleting page definition:', error);
    res.status(500).json({ error: 'Failed to delete page' });
  }
});

// GET /api/calculators/:id/versions - List all versions for a calculator
app.get('/api/calculators/:id/versions', async (req, res) => {
  try {
    const { id } = req.params;
    const versions = await db.all(
      `SELECT id, calculatorId, versionTag, previousVersionId, reasonForChange, changeSummary, 
              modifiedBy, ticketNo, environment, linesAdded, linesRemoved, 
              checkerComments, checkerName, status, createdAt, updatedAt
       FROM calculator_code_versions 
       WHERE calculatorId = ? 
       ORDER BY createdAt DESC`,
      [id]
    );
    res.json(versions);
  } catch (error) {
    console.error('Error fetching calculator versions:', error);
    res.status(500).json({ error: 'Failed to fetch versions' });
  }
});

// GET /api/calculators/versions/:versionId - Get single version with full codeContent
app.get('/api/calculators/versions/:versionId', async (req, res) => {
  try {
    const { versionId } = req.params;
    const version = await db.get('SELECT * FROM calculator_code_versions WHERE id = ?', [versionId]);
    if (!version) return res.status(404).json({ error: 'Version not found' });
    
    // Also fetch previous version code if exists for direct diff comparison
    let previousCode = '';
    if (version.previousVersionId) {
      const prev = await db.get('SELECT codeContent FROM calculator_code_versions WHERE id = ?', [version.previousVersionId]);
      if (prev) previousCode = prev.codeContent;
    }

    res.json({ ...version, previousCode });
  } catch (error) {
    console.error('Error fetching version details:', error);
    res.status(500).json({ error: 'Failed to fetch version details' });
  }
});

// POST /api/calculators/:id/versions - Paste & save full code version
app.post('/api/calculators/:id/versions', async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      versionTag, 
      codeContent, 
      reasonForChange, 
      changeSummary, 
      modifiedBy, 
      ticketNo, 
      environment = 'Production',
      previousVersionId
    } = req.body;

    if (!codeContent || !reasonForChange) {
      return res.status(400).json({ error: 'Code content and reason for change are required' });
    }

    // Determine previous version to diff against
    let parentId = previousVersionId;
    let prevCode = '';
    let latestForCalc = null;
    if (!parentId) {
      latestForCalc = await db.get(
        'SELECT id, versionTag, codeContent FROM calculator_code_versions WHERE calculatorId = ? ORDER BY createdAt DESC LIMIT 1',
        [id]
      );
      if (latestForCalc) {
        parentId = latestForCalc.id;
        prevCode = latestForCalc.codeContent;
      }
    } else {
      const parent = await db.get('SELECT id, versionTag, codeContent FROM calculator_code_versions WHERE id = ?', [parentId]);
      if (parent) {
        prevCode = parent.codeContent;
        latestForCalc = parent;
      }
    }

    // Automatically calculate version tag if not supplied or empty
    let tag = (versionTag || '').trim();
    if (!tag) {
      if (!latestForCalc) {
        latestForCalc = await db.get(
          'SELECT versionTag FROM calculator_code_versions WHERE calculatorId = ? ORDER BY createdAt DESC LIMIT 1',
          [id]
        );
      }
      if (latestForCalc && latestForCalc.versionTag) {
        const match = latestForCalc.versionTag.match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
        if (match) {
          const maj = parseInt(match[1] || '1', 10);
          const min = parseInt(match[2] || '0', 10);
          const pat = parseInt(match[3] || '0', 10);
          tag = `v${maj}.${min}.${pat + 1}`;
        } else {
          tag = `${latestForCalc.versionTag}.1`;
        }
      } else {
        tag = 'v1.0.0';
      }
    }

    const { added, removed } = computeLineDiffStats(prevCode, codeContent);
    const newId = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO calculator_code_versions (
         id, calculatorId, versionTag, codeContent, previousVersionId,
         reasonForChange, changeSummary, modifiedBy, ticketNo, environment,
         linesAdded, linesRemoved, checkerComments, checkerName, status, createdAt, updatedAt
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId,
        id,
        tag,
        codeContent,
        parentId || null,
        reasonForChange.trim(),
        (changeSummary || '').trim(),
        (modifiedBy || 'Anonymous').trim(),
        (ticketNo || '').trim(),
        environment || 'Production',
        added,
        removed,
        '',
        '',
        'Pending Review',
        now,
        now
      ]
    );

    // Update definition timestamp
    await db.run('UPDATE calculator_definitions SET updatedAt = ? WHERE id = ?', [now, id]);

    const created = await db.get('SELECT * FROM calculator_code_versions WHERE id = ?', [newId]);
    res.status(201).json(created);
  } catch (error) {
    console.error('Error saving calculator version:', error);
    res.status(500).json({ error: 'Failed to save calculator version' });
  }
});

// PUT /api/calculators/versions/:versionId/review - Checker adds review comments and sign-off
app.put('/api/calculators/versions/:versionId/review', async (req, res) => {
  try {
    const { versionId } = req.params;
    const { checkerComments, checkerName, status } = req.body;
    const now = new Date().toISOString();

    await db.run(
      `UPDATE calculator_code_versions 
       SET checkerComments = ?, checkerName = ?, status = ?, updatedAt = ? 
       WHERE id = ?`,
      [checkerComments || '', checkerName || '', status || 'Pending Review', now, versionId]
    );

    const updated = await db.get('SELECT * FROM calculator_code_versions WHERE id = ?', [versionId]);
    res.json(updated);
  } catch (error) {
    console.error('Error updating checker review:', error);
    res.status(500).json({ error: 'Failed to update review' });
  }
});

// DELETE /api/calculators/versions/:versionId - Delete a version
app.delete('/api/calculators/versions/:versionId', async (req, res) => {
  try {
    const { versionId } = req.params;
    await db.run('DELETE FROM calculator_code_versions WHERE id = ?', [versionId]);
    res.json({ success: true, versionId });
  } catch (error) {
    console.error('Error deleting version:', error);
    res.status(500).json({ error: 'Failed to delete version' });
  }
});

// ==================== MONITORED URLs (48 URLs LIVE CHECKER) ====================

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache'
};

async function checkSingleUrl(targetUrl) {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    let response = await fetch(targetUrl, {
      method: 'HEAD',
      headers: BROWSER_HEADERS,
      redirect: 'follow',
      signal: controller.signal
    });

    // Some servers/WAFs reject HEAD; retry with GET
    if (response.status === 403 || response.status === 405 || response.status === 400) {
      response = await fetch(targetUrl, {
        method: 'GET',
        headers: BROWSER_HEADERS,
        redirect: 'follow',
        signal: controller.signal
      });
    }

    const responseTimeMs = Date.now() - startedAt;
    const httpCode = response.status;
    const finalUrl = response.url || targetUrl;
    const contentType = response.headers.get('content-type') || '';

    let soft404 = false;
    if (httpCode >= 200 && httpCode < 300 && contentType.includes('text/html') && response.body) {
      try {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let htmlChunk = '';
        while (htmlChunk.length < 16384) {
          const { done, value } = await reader.read();
          if (done) break;
          htmlChunk += decoder.decode(value, { stream: true });
          if (htmlChunk.includes('</title>') || htmlChunk.includes('</head>')) break;
        }
        await reader.cancel().catch(() => {});
        const titleMatch = htmlChunk.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : '';
        if (/page\s*not\s*found|404\s*(error|not\s*found)/i.test(title)) {
          soft404 = true;
        }
      } catch {
        // Ignore body-read errors if status was already 2xx
      }
    } else if (response.body) {
      await response.body.cancel().catch(() => {});
    }

    let lastStatus = 'Not Live';
    let errorMessage = '';
    if (soft404) {
      lastStatus = 'Not Live';
      errorMessage = 'Soft 404 detected in page title';
    } else if (httpCode >= 200 && httpCode < 300) {
      lastStatus = 'Live';
    } else if (httpCode === 403) {
      lastStatus = 'Blocked (403)';
      errorMessage = 'Access blocked by WAF / Akamai (HTTP 403)';
    } else {
      lastStatus = 'Not Live';
      errorMessage = `HTTP ${httpCode}`;
    }

    return {
      lastStatus,
      httpCode,
      finalUrl,
      contentType: contentType.split(';')[0].trim(),
      responseTimeMs,
      errorMessage,
      lastCheckedAt: new Date().toISOString()
    };
  } catch (err) {
    const responseTimeMs = Date.now() - startedAt;
    const isTimeout = err.name === 'AbortError';
    return {
      lastStatus: 'Error',
      httpCode: null,
      finalUrl: targetUrl,
      contentType: '',
      responseTimeMs,
      errorMessage: isTimeout ? 'Request timed out (12s)' : (err.cause?.code || err.message || 'Network error'),
      lastCheckedAt: new Date().toISOString()
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function next() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

// GET /api/monitor-urls
app.get('/api/monitor-urls', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM monitored_urls ORDER BY rowid ASC');
    res.json(rows);
  } catch (error) {
    console.error('Error fetching monitored URLs:', error);
    res.status(500).json({ error: 'Failed to fetch monitored URLs' });
  }
});

// POST /api/monitor-urls
app.post('/api/monitor-urls', async (req, res) => {
  try {
    const { url, name, category } = req.body;
    if (!url || !url.trim()) {
      return res.status(400).json({ error: 'URL is required' });
    }
    const cleanUrl = url.trim();
    const parsed = parseMonitoredUrlMetadata(cleanUrl);
    const id = uuidv4();
    const now = new Date().toISOString();

    await db.run(
      `INSERT INTO monitored_urls (id, name, url, domain, category, lastStatus, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, 'Unchecked', ?, ?)`,
      [id, name?.trim() || parsed.name, cleanUrl, parsed.domain, category?.trim() || parsed.category, now, now]
    );

    const created = await db.get('SELECT * FROM monitored_urls WHERE id = ?', [id]);
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating monitored URL:', error);
    if (error.message?.includes('UNIQUE')) {
      return res.status(409).json({ error: 'This URL is already in the monitor list' });
    }
    res.status(500).json({ error: 'Failed to create monitored URL' });
  }
});

// POST /api/monitor-urls/batch
app.post('/api/monitor-urls/batch', async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items array is required' });
    }

    const now = new Date().toISOString();
    let inserted = 0;

    await db.run('BEGIN TRANSACTION');
    for (const item of items) {
      const rawUrl = (typeof item === 'string' ? item : item?.url || '').trim();
      if (!rawUrl) continue;
      const parsed = parseMonitoredUrlMetadata(rawUrl);
      const name = (typeof item === 'object' && item?.name?.trim()) || parsed.name;
      const category = (typeof item === 'object' && item?.category?.trim()) || parsed.category;

      const result = await db.run(
        `INSERT OR IGNORE INTO monitored_urls (id, name, url, domain, category, lastStatus, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, 'Unchecked', ?, ?)`,
        [uuidv4(), name, rawUrl, parsed.domain, category, now, now]
      );
      if (result.changes > 0) inserted++;
    }
    await db.run('COMMIT');

    const rows = await db.all('SELECT * FROM monitored_urls ORDER BY rowid ASC');
    res.json({ success: true, inserted, rows });
  } catch (error) {
    await db.run('ROLLBACK').catch(() => {});
    console.error('Error batch importing monitored URLs:', error);
    res.status(500).json({ error: 'Failed to batch import monitored URLs' });
  }
});

// PUT /api/monitor-urls/:id
app.put('/api/monitor-urls/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { url, name, category } = req.body;
    const existing = await db.get('SELECT * FROM monitored_urls WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Monitored URL not found' });
    }

    const cleanUrl = (url || existing.url).trim();
    const parsed = parseMonitoredUrlMetadata(cleanUrl);
    const now = new Date().toISOString();

    await db.run(
      `UPDATE monitored_urls SET name = ?, url = ?, domain = ?, category = ?, updatedAt = ? WHERE id = ?`,
      [name?.trim() || parsed.name, cleanUrl, parsed.domain, category?.trim() || parsed.category, now, id]
    );

    const updated = await db.get('SELECT * FROM monitored_urls WHERE id = ?', [id]);
    res.json(updated);
  } catch (error) {
    console.error('Error updating monitored URL:', error);
    res.status(500).json({ error: 'Failed to update monitored URL' });
  }
});

// DELETE /api/monitor-urls/:id
app.delete('/api/monitor-urls/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.run('DELETE FROM monitored_urls WHERE id = ?', [id]);
    res.json({ success: true, id });
  } catch (error) {
    console.error('Error deleting monitored URL:', error);
    res.status(500).json({ error: 'Failed to delete monitored URL' });
  }
});

let isMonitorCheckRunning = false;

async function runMonitorCheck(ids = null, triggerType = 'manual') {
  if (isMonitorCheckRunning) {
    throw new Error('A URL check is already in progress');
  }
  isMonitorCheckRunning = true;
  const startedAt = new Date().toISOString();

  try {
    let targets;
    if (Array.isArray(ids) && ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      targets = await db.all(`SELECT * FROM monitored_urls WHERE id IN (${placeholders})`, ids);
    } else {
      targets = await db.all('SELECT * FROM monitored_urls ORDER BY rowid ASC');
    }

    const checkedResults = await runWithConcurrency(targets, 6, async (row) => {
      const check = await checkSingleUrl(row.url);
      return { id: row.id, ...check };
    });

    const finishedAt = new Date().toISOString();
    await db.run('BEGIN TRANSACTION');
    for (const item of checkedResults) {
      await db.run(
        `UPDATE monitored_urls
         SET lastStatus = ?, httpCode = ?, finalUrl = ?, contentType = ?, responseTimeMs = ?, errorMessage = ?, lastCheckedAt = ?, updatedAt = ?
         WHERE id = ?`,
        [item.lastStatus, item.httpCode, item.finalUrl, item.contentType, item.responseTimeMs, item.errorMessage, item.lastCheckedAt, finishedAt, item.id]
      );
    }

    // Record run history when checking all URLs (or scheduled run)
    if (!ids || ids.length === 0 || triggerType === 'scheduled') {
      const counts = checkedResults.reduce(
        (acc, r) => {
          if (r.lastStatus === 'Live') acc.live++;
          else if (r.lastStatus === 'Not Live') acc.notLive++;
          else if (r.lastStatus === 'Blocked (403)') acc.blocked++;
          else acc.error++;
          return acc;
        },
        { live: 0, notLive: 0, blocked: 0, error: 0 }
      );

      await db.run(
        `INSERT INTO monitor_runs (id, triggerType, totalChecked, liveCount, notLiveCount, blockedCount, errorCount, startedAt, finishedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uuidv4(), triggerType, checkedResults.length, counts.live, counts.notLive, counts.blocked, counts.error, startedAt, finishedAt]
      );

      // Keep only the latest 30 run logs
      await db.run(
        `DELETE FROM monitor_runs WHERE id NOT IN (SELECT id FROM monitor_runs ORDER BY finishedAt DESC LIMIT 30)`
      );

      const settings = await db.get("SELECT * FROM monitor_settings WHERE id = 'default'");
      const runsPerDay = settings?.runsPerDay || 6;
      const intervalMs = (24 / runsPerDay) * 60 * 60 * 1000;
      const nextRunAt = new Date(Date.now() + intervalMs).toISOString();

      await db.run(
        `UPDATE monitor_settings SET lastRunAt = ?, nextRunAt = ?, updatedAt = ? WHERE id = 'default'`,
        [finishedAt, nextRunAt, finishedAt]
      );
    }

    await db.run('COMMIT');
    const rows = await db.all('SELECT * FROM monitored_urls ORDER BY rowid ASC');
    return { success: true, checkedCount: checkedResults.length, rows };
  } catch (err) {
    await db.run('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    isMonitorCheckRunning = false;
  }
}

function startMonitorScheduler() {
  // Check every 60 seconds if a scheduled run is due
  setInterval(async () => {
    try {
      if (!db || isMonitorCheckRunning) return;
      const settings = await db.get("SELECT * FROM monitor_settings WHERE id = 'default'");
      if (!settings || !settings.enabled) return;

      const nowMs = Date.now();
      const nextMs = settings.nextRunAt ? new Date(settings.nextRunAt).getTime() : 0;
      if (nowMs >= nextMs) {
        console.log(`[Monitor Scheduler] Running scheduled check (${settings.runsPerDay}x/day)...`);
        await runMonitorCheck(null, 'scheduled');
      }
    } catch (err) {
      console.error('[Monitor Scheduler] Error during scheduled check:', err);
    }
  }, 60 * 1000);
}

// POST /api/monitor-urls/check - Check all or selected monitored URLs
app.post('/api/monitor-urls/check', async (req, res) => {
  try {
    const { ids } = req.body || {};
    const result = await runMonitorCheck(ids, 'manual');
    res.json(result);
  } catch (error) {
    console.error('Error checking monitored URLs:', error);
    const status = error.message?.includes('already in progress') ? 409 : 500;
    res.status(status).json({ error: error.message || 'Failed to check monitored URLs' });
  }
});

// GET /api/monitor-urls/schedule - Get auto-check schedule & recent run history
app.get('/api/monitor-urls/schedule', async (req, res) => {
  try {
    const settings = await db.get("SELECT * FROM monitor_settings WHERE id = 'default'");
    const runs = await db.all('SELECT * FROM monitor_runs ORDER BY finishedAt DESC LIMIT 15');
    res.json({ settings, runs, isRunning: isMonitorCheckRunning });
  } catch (error) {
    console.error('Error fetching monitor schedule:', error);
    res.status(500).json({ error: 'Failed to fetch schedule' });
  }
});

// PUT /api/monitor-urls/schedule - Update auto-check enabled / runsPerDay
app.put('/api/monitor-urls/schedule', async (req, res) => {
  try {
    const { enabled, runsPerDay } = req.body;
    const existing = await db.get("SELECT * FROM monitor_settings WHERE id = 'default'");
    const newEnabled = enabled !== undefined ? (enabled ? 1 : 0) : (existing?.enabled ?? 1);
    const newRunsPerDay = runsPerDay ? Math.min(24, Math.max(1, Number(runsPerDay))) : (existing?.runsPerDay ?? 6);
    const intervalMs = (24 / newRunsPerDay) * 60 * 60 * 1000;
    const baseMs = existing?.lastRunAt ? new Date(existing.lastRunAt).getTime() : Date.now();
    const nextRunAt = new Date(Math.max(Date.now() + 60000, baseMs + intervalMs)).toISOString();
    const now = new Date().toISOString();

    await db.run(
      `UPDATE monitor_settings SET enabled = ?, runsPerDay = ?, nextRunAt = ?, updatedAt = ? WHERE id = 'default'`,
      [newEnabled, newRunsPerDay, nextRunAt, now]
    );

    const settings = await db.get("SELECT * FROM monitor_settings WHERE id = 'default'");
    const runs = await db.all('SELECT * FROM monitor_runs ORDER BY finishedAt DESC LIMIT 15');
    res.json({ settings, runs, isRunning: isMonitorCheckRunning });
  } catch (error) {
    console.error('Error updating monitor schedule:', error);
    res.status(500).json({ error: 'Failed to update schedule' });
  }
});




