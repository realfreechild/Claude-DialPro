const express = require('express');
const router = express.Router();
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);
const googleVoice = require('../googleVoice');

router.post('/call', async (req, res) => {
  try {
    const { phone_number, method } = req.body;
    if (!phone_number) return res.status(400).json({ error: 'phone_number required' });
    const cleanNumber = phone_number.replace(/[^\d+]/g, '');

    if (method === 'googlevoice') {
      try { return res.json(await googleVoice.makeCall(cleanNumber)); }
      catch (err) { return res.json({ success: false, method: 'googlevoice', error: err.message }); }
    }

    if (method === 'adb') {
      try {
        await execAsync(`adb shell am start -a android.intent.action.CALL -d tel:${cleanNumber}`);
        return res.json({ success: true, method: 'adb', number: cleanNumber });
      } catch (e) { return res.json({ success: false, method: 'adb', error: 'ADB not available.' }); }
    }

    if (method === 'tel' || method === 'phonelink') {
      try {
        const psScript = `$ErrorActionPreference='SilentlyContinue'; Start-Process "tel:${cleanNumber}"; Start-Sleep -Milliseconds 1500; try { Add-Type -AssemblyName UIAutomationClient; Add-Type -AssemblyName UIAutomationTypes; $r=[System.Windows.Automation.AutomationElement]::RootElement; $pl=$r.FindFirst([System.Windows.Automation.TreeScope]::Children,(New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty,'Phone Link'))); if(-not $pl){$pl=$r.FindFirst([System.Windows.Automation.TreeScope]::Children,(New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty,'Your Phone')))}; if($pl){$bs=$pl.FindAll([System.Windows.Automation.TreeScope]::Descendants,(New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button))); foreach($b in $bs){if($b.Current.Name -match 'Call|Dial'){$b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke();break}}} } catch{}; try{Start-Sleep -Milliseconds 500; Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')}catch{}`;
        await execAsync(`powershell -NoProfile -ExecutionPolicy Bypass -Command "${psScript}"`, { timeout: 10000 }).catch(() => {});
        return res.json({ success: true, method: 'tel', number: cleanNumber });
      } catch (err) { return res.json({ success: false, method: 'tel', error: err.message }); }
    }

    res.json({ success: false, error: `Unknown method: ${method}` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/google-voice/launch', async (req, res) => {
  try { res.json(await googleVoice.launchBrowser()); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/google-voice/close', async (req, res) => {
  try { await googleVoice.closeBrowser(); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/google-voice/minimize', async (req, res) => {
  try { await googleVoice.minimizeWindow(); res.json({ success: true }); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/google-voice/status', async (req, res) => {
  try { res.json(await googleVoice.checkStatus()); }
  catch (err) { res.json({ browserRunning: false, loggedIn: false, error: err.message }); }
});

router.get('/status', async (req, res) => {
  const status = { tel: true, adb: false, googlevoice: googleVoice.isReady(), adb_devices: [] };
  try {
    const { stdout } = await execAsync('adb devices');
    const devices = stdout.trim().split('\n').slice(1).filter(l => l.includes('device') && !l.includes('unauthorized'));
    status.adb = devices.length > 0;
    status.adb_devices = devices.map(l => l.split('\t')[0]);
  } catch {}
  try { status.googlevoice_details = await googleVoice.checkStatus(); } catch {}
  try {
    const { stdout } = await execAsync('powershell -NoProfile -Command "Get-AppxPackage -Name Microsoft.YourPhone -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name"', { timeout: 5000 });
    status.phonelink_installed = stdout.trim().length > 0;
  } catch { status.phonelink_installed = false; }
  res.json(status);
});

module.exports = router;
