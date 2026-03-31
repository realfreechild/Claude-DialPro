================================
  DialPro - Auto-Dialer CRM
  For Insurance Agents
================================

REQUIREMENTS:
  - Node.js v18+ (download from https://nodejs.org)
  - Windows 10/11 (recommended)
  - A Chromium browser (Brave, Chrome, or Edge) for Google Voice

QUICK START:
  1. Install Node.js if you don't have it
  2. Double-click INSTALL.bat (one-time setup)
  3. Double-click START.bat to launch
  4. Open http://localhost:3001 in your browser

FEATURES:
  - Import leads from CSV or Excel files
  - Auto-dialer with double-dial (calls each lead twice)
  - Auto mode: 30-second ring timeout, auto-advances to next lead
  - Google Voice integration (free calling, no phone needed)
  - CRM pipeline tracking (New > Contacted > Quoted > Application > Closed)
  - Call disposition logging and notes
  - Callback scheduling
  - Dashboard with call stats

PHONE SETUP:
  Go to "Phone Setup" in the sidebar to configure Google Voice.
  Click "Launch Google Voice", sign into your Google account once,
  and it stays logged in between sessions.

TROUBLESHOOTING:
  - If INSTALL.bat fails: delete node_modules folders and retry
  - If the page is blank: make sure INSTALL.bat completed successfully
  - Google "browser not secure" warning: DialPro launches the browser
    without automation flags to avoid this. If it still appears, try
    using Brave browser instead of Chrome.
