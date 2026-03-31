/**
 * Google Voice Browser Automation Module
 *
 * Launches Brave/Chrome/Edge cleanly (no automation flags) with remote
 * debugging, then connects puppeteer-core to control it. This avoids
 * Google's "browser may not be secure" warning.
 *
 * The browser uses a dedicated profile so Google login persists between
 * sessions, and it doesn't conflict with the user's main browser.
 */

let puppeteer;
try {
  puppeteer = require('puppeteer-core');
} catch (e) {
  console.warn('[GoogleVoice] puppeteer-core not installed.');
}

const { exec, execSync, spawn } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);
const path = require('path');
const fs = require('fs');
const http = require('http');

let browser = null;
let gvPage = null;
let browserProcess = null;
let isConnected = false;
let lastError = null;

// Auto-install puppeteer-core if missing
if (!puppeteer) {
  try {
    console.log('[GoogleVoice] Auto-installing puppeteer-core...');
    execSync('npm install puppeteer-core', {
      cwd: path.join(__dirname, '..'),
      stdio: 'pipe',
      timeout: 60000
    });
    puppeteer = require('puppeteer-core');
    console.log('[GoogleVoice] puppeteer-core installed successfully.');
  } catch (installErr) {
    console.error('[GoogleVoice] Auto-install failed:', installErr.message);
  }
}

// Persistent profile directory — keeps Google login between restarts
const PROFILE_DIR = path.join(process.env.APPDATA || process.env.HOME || '.', 'DialProGV');
const DEBUG_PORT = 9234;

/**
 * Find a Chromium-based browser executable on Windows.
 * Checks Brave first, then Chrome, then Edge.
 */
async function findBrowserPath() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const programFiles = process.env['ProgramFiles'] || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

  const possiblePaths = [
    // Brave
    localAppData + '\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    programFiles + '\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    programFilesX86 + '\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    // Chrome
    programFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    programFilesX86 + '\\Google\\Chrome\\Application\\chrome.exe',
    localAppData + '\\Google\\Chrome\\Application\\chrome.exe',
    // Edge
    programFiles + '\\Microsoft\\Edge\\Application\\msedge.exe',
    programFilesX86 + '\\Microsoft\\Edge\\Application\\msedge.exe',
    localAppData + '\\Microsoft\\Edge\\Application\\msedge.exe',
  ];

  for (const p of possiblePaths) {
    try {
      if (p && fs.existsSync(p)) {
        console.log(`[GoogleVoice] Found browser: ${p}`);
        return p;
      }
    } catch {}
  }

  // Try registry
  const registryKeys = [
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\brave.exe',
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe',
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\msedge.exe',
  ];
  for (const key of registryKeys) {
    try {
      const { stdout } = await execAsync(`reg query "${key}" /ve`, { timeout: 5000 });
      const match = stdout.match(/REG_SZ\s+(.*)/);
      if (match && match[1] && fs.existsSync(match[1].trim())) return match[1].trim();
    } catch {}
  }

  return null;
}

function waitForDebugPort(port, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/json/version`, (res) => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(data); } });
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) reject(new Error('Browser debug port did not become ready.'));
        else setTimeout(check, 300);
      });
      req.setTimeout(2000, () => { req.destroy(); setTimeout(check, 300); });
    };
    check();
  });
}

async function launchBrowser() {
  if (!puppeteer) {
    throw new Error('puppeteer-core is not installed. Restart the server to auto-install.');
  }
  if (isConnected && browser) {
    return { success: true, message: 'Google Voice browser is already running.' };
  }

  const browserPath = await findBrowserPath();
  if (!browserPath) {
    throw new Error('No browser found. Please install Brave, Chrome, or Edge.');
  }

  console.log(`[GoogleVoice] Launching: ${browserPath}`);
  if (!fs.existsSync(PROFILE_DIR)) fs.mkdirSync(PROFILE_DIR, { recursive: true });

  const args = [
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-default-apps',
    '--window-size=400,600',
    '--window-position=1500,50',
    '--new-window',
    '--app=https://voice.google.com',
  ];

  browserProcess = spawn(browserPath, args, { detached: true, stdio: 'ignore' });
  browserProcess.unref();
  browserProcess.on('exit', () => {
    isConnected = false; browser = null; gvPage = null; browserProcess = null;
  });

  console.log(`[GoogleVoice] Waiting for debug port ${DEBUG_PORT}...`);
  await waitForDebugPort(DEBUG_PORT, 20000);

  browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${DEBUG_PORT}`, defaultViewport: null });
  const pages = await browser.pages();
  gvPage = pages.find(p => p.url().includes('voice.google.com')) || pages[0];
  if (!gvPage.url().includes('voice.google.com')) {
    await gvPage.goto('https://voice.google.com', { waitUntil: 'networkidle2', timeout: 30000 });
  }

  isConnected = true;
  lastError = null;
  browser.on('disconnected', () => { isConnected = false; browser = null; gvPage = null; });

  return { success: true, message: 'Google Voice browser launched. Log into your Google account if needed.' };
}

async function checkStatus() {
  const status = { browserRunning: isConnected && browser !== null, loggedIn: false, error: lastError };
  if (!gvPage || !isConnected) return status;
  try {
    const url = gvPage.url();
    if (url.includes('accounts.google.com')) return status;
    if (url.includes('voice.google.com')) {
      const hasNav = await gvPage.evaluate(() => {
        return !!document.querySelector('[data-e2e-calls-tab]') ||
               !!document.querySelector('gv-side-nav') ||
               !!document.querySelector('[aria-label="Calls"]') ||
               document.title.includes('Google Voice');
      }).catch(() => false);
      status.loggedIn = hasNav || url.includes('voice.google.com/u/');
    }
  } catch (err) { status.error = err.message; }
  return status;
}

async function makeCall(phoneNumber) {
  if (!gvPage || !isConnected) throw new Error('Google Voice browser not running. Launch it from Phone Settings first.');
  const cleanNumber = phoneNumber.replace(/[^\d+]/g, '');

  try {
    const url = gvPage.url();
    if (!url.includes('voice.google.com')) {
      await gvPage.goto('https://voice.google.com', { waitUntil: 'networkidle2', timeout: 15000 });
    }

    // Navigate to calls tab
    try {
      await gvPage.evaluate(() => {
        const tab = document.querySelector('[data-e2e-calls-tab]') ||
                    document.querySelector('a[aria-label="Calls"]') ||
                    document.querySelector('[gv-test-id="sidenav-calls"]');
        if (tab) tab.click();
      });
      await new Promise(r => setTimeout(r, 500));
    } catch {}

    // Open dialpad
    let callInitiated = false;
    const dialpadSelectors = [
      '[data-e2e-make-call-button]', 'button[aria-label="Make a call"]',
      'button[aria-label="Call"]', '[aria-label="Dialpad"]',
      'button[aria-label="Show dialpad"]', 'gv-fab-with-speed-dial button',
    ];
    for (const sel of dialpadSelectors) {
      try { const b = await gvPage.$(sel); if (b) { await b.click(); await new Promise(r => setTimeout(r, 800)); callInitiated = true; break; } } catch {}
    }
    if (!callInitiated) {
      await gvPage.goto('https://voice.google.com/calls?a=nc', { waitUntil: 'networkidle2', timeout: 10000 });
      await new Promise(r => setTimeout(r, 1000));
    }

    // Enter phone number
    const inputSelectors = [
      'input[placeholder*="name or number"]', 'input[placeholder*="Enter a name"]',
      'input[aria-label*="name or number"]', 'input[type="tel"]',
      'gv-recipient-picker input', 'input.mat-input-element',
    ];
    let inputFound = false;
    for (const sel of inputSelectors) {
      try {
        const inp = await gvPage.$(sel);
        if (inp) { await inp.click({ clickCount: 3 }); await inp.type(cleanNumber, { delay: 50 }); inputFound = true; await new Promise(r => setTimeout(r, 800)); break; }
      } catch {}
    }

    if (!inputFound) {
      const worked = await gvPage.evaluate((num) => {
        const btns = document.querySelectorAll('button, gv-icon-button');
        const map = {};
        btns.forEach(b => { const t = b.textContent.trim(); if (t.length === 1 && '0123456789+#*'.includes(t)) map[t] = b; });
        if (Object.keys(map).length >= 10) { for (const d of num) { if (map[d]) map[d].click(); } return true; }
        return false;
      }, cleanNumber);
      if (worked) inputFound = true;
    }

    if (!inputFound) throw new Error('Could not find phone number input. Make sure you are logged into Google Voice.');

    await new Promise(r => setTimeout(r, 500));
    await gvPage.keyboard.press('Enter');
    await new Promise(r => setTimeout(r, 1000));

    for (const sel of ['button[aria-label="Call"]', 'button[data-e2e-call-button]', 'button[aria-label*="Call"]']) {
      try { const b = await gvPage.$(sel); if (b) { await b.click(); break; } } catch {}
    }

    return { success: true, method: 'googlevoice', number: cleanNumber, message: 'Call initiated via Google Voice.' };
  } catch (err) {
    lastError = err.message;
    return { success: false, method: 'googlevoice', error: `Google Voice call failed: ${err.message}` };
  }
}

async function endCall() {
  if (!gvPage || !isConnected) return { success: false };
  for (const sel of ['button[aria-label="End call"]', 'button[aria-label="Hang up"]', '[data-e2e-end-call-button]']) {
    try { const b = await gvPage.$(sel); if (b) { await b.click(); return { success: true }; } } catch {}
  }
  return { success: false };
}

async function minimizeWindow() {
  if (!browser || !gvPage) return;
  try {
    const cdp = await gvPage.createCDPSession();
    const { windowId } = await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
    await cdp.detach();
  } catch (err) { console.log('[GoogleVoice] Could not minimize:', err.message); }
}

async function closeBrowser() {
  try { if (browser) await browser.close().catch(() => {}); } catch {}
  try { if (browserProcess && !browserProcess.killed) browserProcess.kill(); } catch {}
  browser = null; gvPage = null; browserProcess = null; isConnected = false;
}

module.exports = { launchBrowser, checkStatus, makeCall, endCall, closeBrowser, minimizeWindow, isReady: () => isConnected && gvPage !== null };
