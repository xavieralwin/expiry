import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function getDb() {
  let dbPath = process.env.DB_PATH;
  if (!dbPath) {
    if (process.platform === 'win32' || !fs.existsSync('/app/data')) {
      dbPath = path.join(__dirname, '../data/database.sqlite');
    } else {
      dbPath = '/app/data/database.sqlite';
    }
  }

  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = await open({
    filename: dbPath,
    driver: sqlite3.Database
  });
  await db.run("PRAGMA busy_timeout = 5000");
  await db.run("PRAGMA journal_mode = WAL");
  return db;
}

export async function initDb() {
  const db = await getDb();
  await db.exec(`
    CREATE TABLE IF NOT EXISTS urls (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      ownerName TEXT,
      ownerSoeid TEXT,
      ownerEmail TEXT,
      pageType TEXT,
      status TEXT,
      expiryDate TEXT,
      createdAt TEXT,
      updatedAt TEXT,
      environment TEXT
    )
  `);

  const tableInfo = await db.all("PRAGMA table_info(urls)");
  const hasEnvironment = tableInfo.some(col => col.name === 'environment');
  if (!hasEnvironment) {
    await db.exec("ALTER TABLE urls ADD COLUMN environment TEXT DEFAULT 'ICMS'");
  }

  const hasLandingUrl = tableInfo.some(col => col.name === 'landingUrl');
  if (!hasLandingUrl) {
    await db.exec("ALTER TABLE urls ADD COLUMN landingUrl TEXT");
  }

  const hasJiraNo = tableInfo.some(col => col.name === 'jiraNo');
  if (!hasJiraNo) {
    await db.exec("ALTER TABLE urls ADD COLUMN jiraNo TEXT");
  }

  const hasChgNo = tableInfo.some(col => col.name === 'chgNo');
  if (!hasChgNo) {
    await db.exec("ALTER TABLE urls ADD COLUMN chgNo TEXT");
  }

  const hasReleaseDate = tableInfo.some(col => col.name === 'releaseDate');
  if (!hasReleaseDate) {
    await db.exec("ALTER TABLE urls ADD COLUMN releaseDate TEXT");
  }

  const hasWmrNo = tableInfo.some(col => col.name === 'wmrNo');
  if (!hasWmrNo) {
    await db.exec("ALTER TABLE urls ADD COLUMN wmrNo TEXT");
  }

  // MA Leaves Table Creation
  await db.exec(`
    CREATE TABLE IF NOT EXISTS ma_leaves (
      id TEXT PRIMARY KEY,
      seoId TEXT NOT NULL,
      idName TEXT NOT NULL,
      mappingIds TEXT,
      fromDate TEXT,
      toDate TEXT,
      applied TEXT DEFAULT 'Done',
      maStatus TEXT DEFAULT 'Not started',
      createdAt TEXT,
      updatedAt TEXT
    )
  `);

  // Seed default MA leaves if empty
  const countObj = await db.get("SELECT COUNT(*) as count FROM ma_leaves");
  if (countObj && countObj.count === 0) {
    const seedData = [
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

    const now = new Date().toISOString();
    for (const item of seedData) {
      await db.run(
        `INSERT INTO ma_leaves (id, seoId, idName, mappingIds, fromDate, toDate, applied, maStatus, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [item.id, item.seoId, item.idName, item.mappingIds, item.fromDate, item.toDate, item.applied, item.maStatus, now, now]
      );
    }
    console.log('Seeded initial MA leaves');
  }

  // SOE Access Table Creation
  await db.exec(`
    CREATE TABLE IF NOT EXISTS soe_access (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      soeId TEXT NOT NULL,
      email TEXT,
      accessFlags TEXT,
      createdAt TEXT,
      updatedAt TEXT
    )
  `);

  const soeCount = await db.get("SELECT COUNT(*) as count FROM soe_access");
  if (soeCount && soeCount.count === 0) {
    const seedSoe = [
      { id: 'soe-1', name: 'Alwin', soeId: 'AJ26015', email: 'alwin.johnpackiam@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, drupal_cloud_sg: true, drupal_cloud_ipb: true, drupal_cloud_uat2_sg: true, drupal_cloud_uat2_ipb: true, moengage_sg: true, aem_sg: true, aem_uat2_sg: true, akamai_sg: true, intralinks: true }) },
      { id: 'soe-2', name: 'Ankit', soeId: 'KA10005', email: 'kushagra.ankit.amitverma@citi.com', accessFlags: JSON.stringify({}) },
      { id: 'soe-3', name: 'Asaithambi', soeId: 'AM28856', email: 'asaithambi@citi.com', accessFlags: JSON.stringify({}) },
      { id: 'soe-4', name: 'Arun', soeId: 'AV90366', email: 'arunkumar.venu@citi.com', accessFlags: JSON.stringify({}) },
      { id: 'soe-5', name: 'Dhanya', soeId: 'DJ26014', email: 'dhanya.jamesgodwin@citi.com', accessFlags: JSON.stringify({}) },
      { id: 'soe-6', name: 'Naveen', soeId: 'NC70471', email: 'naveen.c@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, drupal_cloud_sg: true, moengage_sg: true, moengage_ipb: true, aem_sg: true, akamai_sg: true, intralinks: true }) },
      { id: 'soe-7', name: 'Premkumar', soeId: 'PG52851', email: 'premkumar.govindaannan@citi.com', accessFlags: JSON.stringify({}) },
      { id: 'soe-8', name: 'Sunil', soeId: 'PS09955', email: 'sunil.pratick@citi.com', accessFlags: JSON.stringify({}) },
      { id: 'soe-9', name: 'Santhosh', soeId: 'SM39849', email: 'santhosh.kumar.murugesan@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, drupal_cloud_sg: true, moengage_sg: true, moengage_ipb: true, aem_sg: true }) },
      { id: 'soe-10', name: 'Deepika', soeId: 'SV52825', email: 'deepikasanglilimuthu@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_ipb: true, aem_sg: true }) },
      { id: 'soe-11', name: 'Vasanth', soeId: 'VB55549', email: 'vasanthakumar.baskaran@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_ipb: true, aem_sg: true }) },
      { id: 'soe-12', name: 'Mahadevi', soeId: 'MM33844', email: 'mahadevi.marichamy@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_ipb: true, aem_sg: true }) },
      { id: 'soe-13', name: 'Tamillarasi', soeId: 'TR71869', email: 'tamilarasi.rathinavelu@citi.com', accessFlags: JSON.stringify({ drupal_sg: true, drupal_ipb: true, drupal_uat2_sg: true, drupal_uat2_ipb: true, moengage_sg: true }) }
    ];

    const now = new Date().toISOString();
    for (const item of seedSoe) {
      await db.run(
        `INSERT INTO soe_access (id, name, soeId, email, accessFlags, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [item.id, item.name, item.soeId, item.email, item.accessFlags, now, now]
      );
    }
    console.log('Seeded initial SOE access list');
  }

  // Calculator / Page Definitions Table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS calculator_definitions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      category TEXT DEFAULT 'AEM Page',
      updatedAt TEXT
    )
  `);

  // Seed 4 default pages if empty
  const calcDefCount = await db.get("SELECT COUNT(*) as count FROM calculator_definitions");
  if (calcDefCount && calcDefCount.count === 0) {
    const seedCalculators = [
      { id: 'calc-1', name: 'Page 1', description: 'AEM Page Component 1', category: 'AEM Page' },
      { id: 'calc-2', name: 'Page 2', description: 'AEM Page Component 2', category: 'AEM Page' },
      { id: 'calc-3', name: 'Page 3', description: 'AEM Page Component 3', category: 'AEM Page' },
      { id: 'calc-4', name: 'Page 4', description: 'AEM Page Component 4', category: 'AEM Page' }
    ];
    const now = new Date().toISOString();
    for (const c of seedCalculators) {
      await db.run(
        `INSERT INTO calculator_definitions (id, name, description, category, updatedAt) VALUES (?, ?, ?, ?, ?)`,
        [c.id, c.name, c.description, c.category, now]
      );
    }
    console.log('Seeded 4 default pages');
  } else {
    // Migration: Update existing 'Calculator' names to 'Page'
    await db.run(
      `UPDATE calculator_definitions 
       SET name = REPLACE(name, 'Calculator', 'Page'), 
           description = REPLACE(description, 'Calculator', 'Page'), 
           category = 'AEM Page' 
       WHERE name LIKE 'Calculator%'`
    );
  }

  // Calculator Code Versions Table (Diff, Reason & Checker Comments)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS calculator_code_versions (
      id TEXT PRIMARY KEY,
      calculatorId TEXT NOT NULL,
      versionTag TEXT NOT NULL,
      codeContent TEXT NOT NULL,
      previousVersionId TEXT,
      reasonForChange TEXT NOT NULL,
      changeSummary TEXT,
      modifiedBy TEXT,
      ticketNo TEXT,
      environment TEXT DEFAULT 'Production',
      linesAdded INTEGER DEFAULT 0,
      linesRemoved INTEGER DEFAULT 0,
      checkerComments TEXT,
      checkerName TEXT,
      status TEXT DEFAULT 'Pending Review',
      createdAt TEXT,
      updatedAt TEXT
    )
  `);

  // Monitored URLs Table (48 URLs Live File Checker)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS monitored_urls (
      id TEXT PRIMARY KEY,
      name TEXT,
      url TEXT NOT NULL UNIQUE,
      domain TEXT,
      category TEXT DEFAULT 'General',
      lastStatus TEXT DEFAULT 'Unchecked',
      httpCode INTEGER,
      finalUrl TEXT,
      contentType TEXT,
      responseTimeMs INTEGER,
      errorMessage TEXT,
      lastCheckedAt TEXT,
      createdAt TEXT,
      updatedAt TEXT
    )
  `);

  const monitorCount = await db.get("SELECT COUNT(*) as count FROM monitored_urls");
  if (monitorCount && monitorCount.count === 0) {
    const seedUrls = [
      'https://www.citibank.com.sg/',
      'https://www.citibank.com.sg/credit-cards',
      'https://www.citibank.com.sg/credit-cards/landing-page/referral-program/referrer.html',
      'https://www.citibank.com.sg/credit-cards/other-services/payall',
      'https://www.citibank.com.sg/credit-cards/privileges-programs/credit-card-rewards-redemption/',
      'https://www.citibank.com.sg/en',
      'https://www.citibank.com.sg/en/citigold',
      'https://www.citibank.com.sg/en/citigold-private-client',
      'https://www.citibank.com.sg/gcb/citibank-global-wallet',
      'https://www.citibank.com.sg/insurance/expertsolution',
      'https://www.citibank.com.sg/insurance/health-insurance/personal-accident-insurance',
      'https://www.citibank.com.sg/insurance/insurance-products',
      'https://www.citibank.com.sg/insurance/travel-insurance',
      'https://www.citibank.com.sg/international/apply-citigold-international-account',
      'https://www.citibank.com.sg/international/apply-citigold-international-account-cn',
      'https://www.citibank.com.sg/international/apply-citigold-international-account-zn',
      'https://www.citibank.com.sg/investments/investment-funds',
      'https://www.citibank.com.sg/investments/investment-products',
      'https://www.citibank.com.sg/investments/investment-products/brokerage',
      'https://www.citibank.com.sg/investments/investment-products/foreign-exchange',
      'https://www.citibank.com.sg/loans/',
      'https://www.citibank.com.sg/loans/ready-credit/',
      'https://www.citibank.com.sg/manage-app.htm',
      'https://www.citibank.com.sg/personal-banking/debit-card',
      'https://www.citibank.com.sg/personal-banking/deposits/citi-wealth-first-saving-account',
      'https://www.citibank.com.sg/personal-banking/deposits/fixed-deposit-account',
      'https://www.citibank.com.sg/personal-banking/deposits/savings-account',
      'https://www.citibank.com.sg/personal-banking/online-services/mobile-banking/citi-mobile-app',
      'https://www.citibank.com.sg/personal-banking/online-services/online-payments',
      'https://www.citibank.com.sg/static/all-promo',
      'https://www.citibank.com.sg/wealth-management/accredited-investor',
      'https://www.citibank.com.sg/wealth-management/citigold',
      'https://www.citibank.com.sg/wealth-management/citigold-private-client',
      'https://www.citibank.com.sg/wealth-management/citigold-wealth-journey',
      'https://www.citibank.com.sg/wealth-management/elevate-your-relationship',
      'https://www.citibank.com.sg/wealth-management/wealth-insights',
      'https://www1.citibank.com.sg/credit-cards/manage-your-card',
      'https://www1.citibank.com.sg/credit-cards/other-services/overseas-usage',
      'https://www1.citibank.com.sg/loans/flexibuy',
      'https://www1.citibank.com.sg/loans/mortgage',
      'https://www1.citibank.com.sg/loans/mortgage/application-status',
      'https://www1.citibank.com.sg/loans/mortgage/mortgage-resources',
      'https://www1.citibank.com.sg/loans/mortgage/request-callback',
      'https://www1.citibank.com.sg/loans/paylite',
      'https://www1.citibank.com.sg/loans/quick-cash-loan',
      'https://www1.citibank.com.sg/wealth-management/citi-plus',
      'https://www1.citibank.com.sg/wealth-management/investments/portfolio-finance',
      'https://www1.citibank.com.sg/wealth-management/wealth-done-well'
    ];

    const now = new Date().toISOString();
    for (let i = 0; i < seedUrls.length; i++) {
      const rawUrl = seedUrls[i];
      const parsed = parseMonitoredUrlMetadata(rawUrl);
      await db.run(
        `INSERT INTO monitored_urls (id, name, url, domain, category, lastStatus, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, 'Unchecked', ?, ?)`,
        [`mon-${i + 1}`, parsed.name, rawUrl, parsed.domain, parsed.category, now, now]
      );
    }
    console.log(`Seeded ${seedUrls.length} monitored URLs`);
  }

  // Monitor Schedule Settings Table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS monitor_settings (
      id TEXT PRIMARY KEY,
      enabled INTEGER DEFAULT 1,
      runsPerDay INTEGER DEFAULT 6,
      lastRunAt TEXT,
      nextRunAt TEXT,
      updatedAt TEXT
    )
  `);

  const settingsRow = await db.get("SELECT * FROM monitor_settings WHERE id = 'default'");
  if (!settingsRow) {
    const now = new Date();
    const intervalMs = (24 / 6) * 60 * 60 * 1000;
    const nextRun = new Date(now.getTime() + intervalMs).toISOString();
    await db.run(
      `INSERT INTO monitor_settings (id, enabled, runsPerDay, lastRunAt, nextRunAt, updatedAt)
       VALUES ('default', 1, 6, NULL, ?, ?)`,
      [nextRun, now.toISOString()]
    );
  }

  // Monitor Run History Table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS monitor_runs (
      id TEXT PRIMARY KEY,
      triggerType TEXT,
      totalChecked INTEGER DEFAULT 0,
      liveCount INTEGER DEFAULT 0,
      notLiveCount INTEGER DEFAULT 0,
      blockedCount INTEGER DEFAULT 0,
      errorCount INTEGER DEFAULT 0,
      startedAt TEXT,
      finishedAt TEXT
    )
  `);

  console.log('Database initialized');
  return db;
}

export function parseMonitoredUrlMetadata(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const domain = u.hostname;
    const segments = u.pathname.split('/').filter(Boolean);

    const categoryMap = {
      'credit-cards': 'Credit Cards',
      'insurance': 'Insurance',
      'investments': 'Investments',
      'loans': 'Loans',
      'personal-banking': 'Personal Banking',
      'wealth-management': 'Wealth Management',
      'international': 'International',
      'gcb': 'Global Banking',
      'en': 'Citigold / EN',
      'static': 'Promotions'
    };

    const firstSeg = segments[0] || '';
    const category = categoryMap[firstSeg] || 'General';
    const lastSeg = segments[segments.length - 1] || 'Home';
    const name = lastSeg
      .replace(/\.(html?|pdf)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());

    return { domain, category, name: name || 'Home' };
  } catch {
    return { domain: '', category: 'General', name: rawUrl };
  }
}

