import { app, BrowserWindow, globalShortcut, ipcMain, powerMonitor, safeStorage, screen } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
let rendererOrigin = '';
let rendererServer: ReturnType<typeof createServer> | undefined;
import { z } from 'zod';
import { defaultSettings, devices, nextDemoStatus } from '../src/lib/system-store';
import type { DemoAction, DemoStatus, Settings } from '../src/lib/system-store';
import type { NativeSnapshot, TuyaConfig } from '../src/lib/native-api';
import { TuyaClient, motionDetected } from './tuya';
import { ArmingSequence } from './sequence';
import { protectWindows } from './windows';
import { canRestoreDesktop } from './restoration';
import { registrySchema, type DeviceRule } from '../src/lib/device-rules';
import { LightingController } from './lighting';
import { saveConnectionOnce } from './connection-lock';
let registry: DeviceRule[] = devices.map(d => ({ ...d }));
const lighting = new LightingController(text => publish(text));
let main: BrowserWindow;
let status: DemoStatus = 'DISARMED';
let settings: Settings = { ...defaultSettings };
let config: TuyaConfig | undefined;
let configurationUnreadable = false;
let client: TuyaClient | undefined;
let message = 'Desktop ready. Connect Tuya before arming.';
let connected = false;
let testingLight = false;
let lightTimer: ReturnType<typeof setTimeout> | undefined;
let shortcuts = false;
let locked = false;
let graceUntil = 0;
let shuttingDown = false;
let lightingTask = Promise.resolve();
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let deviceStates: NativeSnapshot['devices'] = [];
const covers = new Map<number, BrowserWindow>();

const settingsSchema = z.object({ voice: z.boolean(), lighting: z.boolean(), media: z.boolean(), delay: z.number().int().min(1).max(60), volume: z.number().min(0).max(100), region: z.enum(['eu','us','cn','in']) });
const configSchema = z.object({ clientId: z.string().min(1).max(200), clientSecret: z.string().min(1).max(200), region: z.enum(['eu','us','cn','in']), motionCode: z.string().min(1).max(100), lighting: z.array(z.object({ deviceId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/), code: z.string().regex(/^[a-zA-Z0-9_]{1,100}$/), value: z.union([z.boolean(), z.number().finite(), z.string().max(500)]) })).max(20) });
function snapshot(): NativeSnapshot {
  return { registry, status, configured: !!config || configurationUnreadable, connected, settings, message, shortcuts, devices: deviceStates,
    monitors: screen.getAllDisplays().map(d => ({ id: d.id, width: d.size.width, height: d.size.height, primary: d.id === screen.getPrimaryDisplay().id })) };
}
function publish(text?: string) { if (text) message = text; if (main && !main.isDestroyed()) main.webContents.send('system:changed', snapshot()); }
function persist(nextConfig = config) {
  if (configurationUnreadable) throw new Error('Saved configuration cannot be read; it will not be overwritten.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure Windows encryption is unavailable; configuration was not saved.');
  writeFileSync(path.join(app.getPath('userData'), 'configuration.enc'), safeStorage.encryptString(JSON.stringify({ settings, config: nextConfig, registry })), { mode: 0o600 });
}
function validateSender(event: IpcMainInvokeEvent) {
  if (event.sender !== main.webContents || event.senderFrame !== main.webContents.mainFrame || new URL(event.senderFrame.url).origin !== rendererOrigin) throw new Error('IPC sender rejected');
}
function coverDisplays() {
  const displays = screen.getAllDisplays();
  for (const [id, win] of covers) if (!displays.some(d => d.id === id)) { win.destroy(); covers.delete(id); }
  for (const display of displays) {
    if (covers.has(display.id)) { covers.get(display.id)!.setBounds(display.bounds); continue; }
    const win = new BrowserWindow({ ...display.bounds, frame: false, backgroundColor: '#000000', alwaysOnTop: true, skipTaskbar: true, resizable: false, movable: false, focusable: false, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setFullScreen(true);
    win.setMenu(null);
    void win.loadURL('data:text/html,<html style="background:black"><head><meta http-equiv="Content-Security-Policy" content="default-src %27none%27; style-src %27unsafe-inline%27"></head><body></body></html>');
    win.on('close', event => { if ((status === 'PRIVACY MODE' || locked) && !shuttingDown) event.preventDefault(); });
    covers.set(display.id, win);
  }
}
function clearCovers() { for (const win of covers.values()) win.destroy(); covers.clear(); }
async function restoreLighting() { if (client) await lighting.restore(client); }
async function lightingSequence() {
  if (!client || !settings.lighting) return;
  await lighting.start(client, registry);
}
async function action(a: DemoAction) {
  if (a === 'arm' && testingLight) throw new Error('Wait for the device test to finish before arming.');
  if (a === 'arm' && (!connected || process.platform !== 'win32')) throw new Error('Connect Tuya on Windows before arming.');
  if (a === 'restore' && !canRestoreDesktop(locked)) throw new Error('Unlock Windows with your Windows credentials before restoring.');
  const next = nextDemoStatus(status, a);
  if (next === status) return snapshot();
  status = next;
  if (status === 'PRIVACY MODE') {
    locked = true; coverDisplays(); publish('Motion detected. Privacy covers active; locking Windows.');
    // Lock and privacy coverage do not wait for any cloud lighting requests.
    void protectWindows(settings.media).then(() => publish('Windows locked; privacy mode active.')).catch(error => { locked = false; publish(error.message); });
    lightingTask = lightingSequence();
  } else {
    if (canRestoreDesktop(locked)) clearCovers();
    graceUntil = Date.now() + settings.delay * 1000;
    publish(status === 'ARMED' ? 'System armed. Motion monitoring active after the grace period.' : 'System disarmed. Any Windows lock remains in force.');
    await lighting.stop();
    await lightingTask;
    if (canRestoreDesktop(locked)) await restoreLighting();
  }
  return snapshot();
}
async function poll() {
  if (shuttingDown) return;
  try {
    if (client && config) {
      const currentClient = client;
      const sensors = registry.filter(d => d.kind === 'sensor' && d.behavior === 'monitor');
      let allOnline = sensors.length > 0;
      let detected = false;
      for (const sensor of sensors) {
        const info = await currentClient.info(sensor.id);
        const rows = await currentClient.status(sensor.id);
        if (client !== currentClient) throw new Error('Tuya configuration changed. Retrying monitoring.');
        const code = sensor.motionCode || config.motionCode;
        if (!rows.some(row => row.code === code)) throw new Error(`${sensor.name}: motion code not found`);
        const motion = motionDetected(rows, code);
        allOnline = allOnline && info.online;
        detected = detected || (info.online && motion);
        deviceStates = [{ id: sensor.id, online: info.online, state: motion ? 'Motion detected' : 'Clear' }, ...deviceStates.filter(d => d.id !== sensor.id)];
      }
      connected = allOnline;
      if (!connected) message = 'Motion monitoring unavailable. Check sensor connection and configured status code.';
      if (detected && status === 'ARMED' && Date.now() >= graceUntil) await action('motion');
      publish();
    }
  } catch (error) { connected = false; publish(error instanceof Error ? error.message : 'Tuya connection lost. Motion protection cannot be guaranteed.'); }
  if (!shuttingDown) pollTimer = setTimeout(() => { void poll(); }, 1000);
}
async function pollLights() {
  const currentClient = client;
  if (currentClient) for (const device of registry.filter(d => d.kind !== 'sensor' || d.behavior !== 'monitor')) {
    try { const info = await currentClient.info(device.id); const rows = await currentClient.status(device.id); if (client !== currentClient) break; deviceStates = [...deviceStates.filter(d => d.id !== device.id), { id: device.id, online: info.online, state: info.online ? rows.map(row => `${row.code}: ${String(row.value)}`).join(', ').slice(0, 200) : 'Offline' }]; publish(); }
    catch { deviceStates = [...deviceStates.filter(d => d.id !== device.id), { id: device.id, online: false, state: 'Unavailable' }]; publish(); }
  }
  if (!shuttingDown) lightTimer = setTimeout(() => { void pollLights(); }, 30000);
}
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { shuttingDown = true; void lighting.stop(); if (pollTimer) clearTimeout(pollTimer); if (lightTimer) clearTimeout(lightTimer); globalShortcut.unregisterAll(); clearCovers(); rendererServer?.close(); });
if (!app.requestSingleInstanceLock()) app.quit();
else void app.whenReady().then(async () => {
  const file = path.join(app.getPath('userData'), 'configuration.enc');
  if (existsSync(file) && safeStorage.isEncryptionAvailable()) {
    try { const saved = JSON.parse(safeStorage.decryptString(readFileSync(file))); settings = settingsSchema.parse(saved.settings); if (saved.registry) registry = registrySchema.parse(saved.registry); if (saved.config) { config = configSchema.parse(saved.config); client = new TuyaClient(config); } }
    catch { configurationUnreadable = true; message = 'Saved configuration could not be read. Existing connection details remain locked and will not be overwritten.'; }
  }
  if (existsSync(file) && !safeStorage.isEncryptionAvailable()) { configurationUnreadable = true; message = 'Windows encryption is unavailable. Existing connection details remain locked.'; }
  main = new BrowserWindow({ width: 1280, height: 860, minWidth: 780, minHeight: 600, title: 'System Armed', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true } });
  main.setMenu(null);
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  main.webContents.on('will-navigate', event => event.preventDefault());
  const sequence = new ArmingSequence();
  shortcuts = ['1','2','3','Enter'].map(key => globalShortcut.register(key, () => {
    if (sequence.press(key, Date.now())) void action(status === 'DISARMED' ? 'arm' : 'disarm').catch(error => publish(error.message));
  })).every(Boolean);
  if (!shortcuts) { globalShortcut.unregisterAll(); message = 'Global shortcut registration failed. Use the app controls.'; }
  ipcMain.handle('system:snapshot', event => { validateSender(event); return snapshot(); });
  ipcMain.handle('system:action', async (event, input) => { validateSender(event); const a = z.enum(['arm','disarm','motion','restore']).parse(input); if (a === 'motion') throw new Error('Simulation is restricted to the browser demo.'); return action(a); });
  ipcMain.handle('system:configure', (event, input) => { validateSender(event); if (status !== 'DISARMED' || testingLight) throw new Error('Disarm and finish device tests before saving Tuya configuration.'); const next = configSchema.parse(input); config = saveConnectionOnce(config, next, persist, configurationUnreadable); client = new TuyaClient(next); connected = false; publish('Tuya connection details saved securely and permanently locked. Checking connection.'); });
  ipcMain.handle('system:settings', (event, input) => { validateSender(event); if (status !== 'DISARMED' || testingLight) throw new Error('Disarm and finish device tests before changing settings.'); const previous = settings; settings = settingsSchema.parse(input); try { persist(); } catch(error) { settings = previous; throw error; } publish('Settings saved securely.'); });
  function selectedDevice(input: unknown) {
    const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).parse(input);
    const device = registry.find(d => d.id === id);
    if (!device || !client) throw new Error('Save this device and connect Tuya first.');
    if (status !== 'DISARMED' || locked) throw new Error('Disarm and unlock Windows before testing or editing devices.');
    return device;
  }
  ipcMain.handle('system:devices', (event, input) => {
    validateSender(event);
    if (status !== 'DISARMED' || locked || testingLight) throw new Error('Disarm, unlock and finish tests before editing devices.');
    const next = registrySchema.parse(input);
    const previous = registry; registry = next;
    try { persist(); } catch (error) { registry = previous; throw error; }
    deviceStates = deviceStates.filter(d => registry.some(item => item.id === d.id));
    connected = false; publish('Device actions saved securely. Checking sensors.');
  });
  ipcMain.handle('system:inspect-device', async (event, input) => {
    validateSender(event); const device = selectedDevice(input);
    const [functions, rows] = await Promise.all([client!.functions(device.id), client!.status(device.id)]);
    return { functions, status: rows };
  });
  ipcMain.handle('system:test-device', async (event, input) => {
    validateSender(event); const device = selectedDevice(input);
    if (testingLight) throw new Error('A device test is already running.');
    if (device.kind === 'sensor' || device.behavior === 'none') throw new Error('Choose an output action to test.');
    testingLight = true;
    const testClient = client!;
    const tester = new LightingController(text => publish(text));
    try {
      await tester.start(testClient, [device]);
      await new Promise(resolve => setTimeout(resolve, device.behavior === 'blink' ? 6500 : 3000));
    } finally { await tester.restore(testClient); testingLight = false; }
  });
  powerMonitor.on('lock-screen', () => { locked = true; });
  powerMonitor.on('unlock-screen', () => { locked = false; if (status === 'PRIVACY MODE') void action('restore').catch(error => publish(error.message)); else { clearCovers(); void lightingTask.then(() => restoreLighting()).catch(() => publish('Lighting restoration failed.')); } });
  for (const event of ['display-added','display-removed','display-metrics-changed'] as const) screen.on(event, () => { if (status === 'PRIVACY MODE' || covers.size) coverDisplays(); publish(); });
  app.on('second-instance', () => { if (main.isMinimized()) main.restore(); main.focus(); });
  const rendererPath = path.join(__dirname, 'renderer');
  rendererServer = createServer((req, res) => {
    if (req.headers.host !== new URL(rendererOrigin).host || !['GET','HEAD'].includes(req.method ?? '')) { res.writeHead(403).end(); return; }
    try {
      const url = new URL(req.url ?? '/', rendererOrigin);
      const decoded = decodeURIComponent(url.pathname);
      const file = path.resolve(rendererPath, '.' + decoded);
      if (!file.startsWith(rendererPath + path.sep) && file !== rendererPath) { res.writeHead(403).end(); return; }
      const asset = existsSync(file) && statSync(file).isFile() ? file : path.join(rendererPath, 'index.html');
      const types: Record<string,string> = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
      res.writeHead(200, { 'Content-Type': types[path.extname(asset)] ?? 'application/octet-stream', 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.github.com; img-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'", 'X-Content-Type-Options':'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : readFileSync(asset));
    } catch { res.writeHead(500).end(); }
  });
  await new Promise<void>((resolve, reject) => { rendererServer!.once('error', reject); rendererServer!.listen(0, '127.0.0.1', () => { const address = rendererServer!.address(); if (!address || typeof address === 'string') { reject(new Error('Renderer server failed')); return; } rendererOrigin = `http://127.0.0.1:${address.port}`; resolve(); }); });
  await main.loadURL(rendererOrigin);
  void poll(); void pollLights();
});
