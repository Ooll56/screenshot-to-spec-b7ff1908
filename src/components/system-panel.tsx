import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { releaseOptions } from '@/lib/releases';
import type { NativeSnapshot } from '@/lib/native-api';
import { deviceSchema, registrySchema, behaviorsFor, behaviorLabels, type DeviceRule } from '@/lib/device-rules';
import { Link, useRouterState, useNavigate, useSearch } from '@tanstack/react-router';
import { Shield, ShieldCheck, ShieldOff, LayoutDashboard, Lightbulb, Monitor, History, FlaskConical, Settings2, Download, ChevronRight, ArrowUpRight, Radio, RotateCcw, LockKeyhole, CircleHelp, Bell, ChevronDown, Info, Wifi, Plus, Volume2, Clock3, Cable, AlertTriangle, CheckCheck, Menu, X } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { defaultSettings, devices, nextDemoStatus, readSaved, saveBrowserData, type DemoStatus, type DemoAction, type EventEntry, type Settings } from '@/lib/system-store';

export function pageHead(title: string, description: string) {
  return { meta: [{ title: `${title} · System Armed` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} · System Armed` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] };
}

type SystemContext = { registry: DeviceRule[]; saveDevices: (rows: DeviceRule[]) => Promise<boolean>; status: DemoStatus; settings: Settings; events: EventEntry[]; ready: boolean; notice: string; elapsed: number; native: NativeSnapshot | null; action: (a: DemoAction) => void; update: (s: Partial<Settings>) => void; notify: (message: string, category?: EventEntry['category']) => void; clear: () => void };
const Context = createContext<SystemContext | null>(null);
function useSystem() { const value = useContext(Context); if (!value) throw new Error('System context missing'); return value; }

export function SystemProvider({ children }: { children: ReactNode }) {
  const [registry, setRegistry] = useState<DeviceRule[]>(devices.map(d => ({ ...d })));
  const [status, setStatus] = useState<DemoStatus>('DISARMED');
  const [settings, setSettings] = useState(defaultSettings);
  const [events, setEvents] = useState<EventEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [native, setNative] = useState<NativeSnapshot | null>(null);

  useEffect(() => {
    const api = window.systemArmedApi;
    let unsubscribe: (() => void) | undefined;
    if (api) {
      let lastMessage = '';
      const accept = (snapshot: NativeSnapshot) => { setNative(snapshot); setRegistry(snapshot.registry ?? devices); setStatus(snapshot.status); setSettings(snapshot.settings); setNotice(snapshot.message); if (snapshot.message !== lastMessage) { lastMessage = snapshot.message; setEvents(prev => [{ id: crypto.randomUUID(), time: new Date().toISOString(), message: snapshot.message, category: 'System' as const }, ...prev].slice(0, 100)); } };
      void api.snapshot().then(accept).catch(() => setNotice('Desktop connection unavailable.'));
      unsubscribe = api.subscribe(accept);
    }
    const saved = readSaved();
    setSettings(saved.settings);
    setEvents(saved.events);
    setReady(true);
    const start = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => { window.clearInterval(timer); unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (ready && !saveBrowserData(settings, events)) setNotice('Browser storage is unavailable. Changes will not survive a reload.');
  }, [settings, events, ready]);

  function notify(message: string, category: EventEntry['category'] = 'Test') {
    setNotice(message);
    setEvents(prev => [{ id: crypto.randomUUID(), time: new Date().toISOString(), message, category }, ...prev].slice(0, 100));
  }

  function action(a: DemoAction) {
    if (window.systemArmedApi) {
      void window.systemArmedApi.action(a).then(snapshot => { setNative(snapshot); setStatus(snapshot.status); notify(snapshot.message, 'System'); }).catch(error => notify(error instanceof Error ? error.message : 'Desktop action failed.', 'System'));
      return;
    }
    const next = nextDemoStatus(status, a);
    if (next === status) { setNotice(a === 'motion' ? 'Motion ignored: the demo must be armed and not already triggered.' : 'No demo state change needed.'); return; }
    setStatus(next);
    notify(a === 'restore' ? 'Demo restored. System remains armed. No desktop or lighting was changed.' : a === 'motion' ? 'Demo privacy state activated. Your screen and Windows session are not protected.' : `Demo system ${next.toLowerCase()}. No hardware monitoring is active.`, 'System');
  }

  return <Context.Provider value={{ registry, saveDevices: async rows => {
    try {
      if (status !== 'DISARMED') throw new Error('Disarm before editing devices.');
      const parsed = registrySchema.parse(rows);
      if (window.systemArmedApi) {
        if (!window.systemArmedApi.devices) throw new Error('This installed app needs an updated Windows installer to support device editing.');
        await window.systemArmedApi.devices(parsed);
      }
      setRegistry(parsed);
      notify(window.systemArmedApi ? 'Device actions saved securely.' : 'Demo device actions saved for this session only. No real commands are sent.', 'Connection');
      return true;
    } catch (error) { notify(error instanceof Error ? error.message : 'Device changes failed.', 'Connection'); return false; }
  }, status, settings, events, ready, notice, elapsed, native, action, update: s => {
    const next = { ...settings, ...s };
    next.delay = Math.min(60, Math.max(1, Math.round(next.delay)));
    if (window.systemArmedApi) void window.systemArmedApi.settings(next).then(() => setSettings(next)).catch(error => notify(error instanceof Error ? error.message : 'Settings could not be saved.'));
    else setSettings(next);
  }, notify, clear: () => { setEvents([]); setNotice('Session event history cleared.'); } }}>{children}</Context.Provider>;
}

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/devices', label: 'Devices', icon: Lightbulb },
  { to: '/monitors', label: 'Monitors', icon: Monitor },
  { to: '/history', label: 'Event history', icon: History },
  { to: '/testing', label: 'Testing tools', icon: FlaskConical },
  { to: '/settings', label: 'Settings', icon: Settings2 }
] as const;

export function SystemShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: s => s.location.pathname });
  const { status, notice, ready, notify, native, registry } = useSystem();
  const [open, setOpen] = useState(false);
  const current = nav.find(n => n.to === pathname)?.label ?? 'Download';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? 'mobile-open' : ''}`}>
        <div className="brand">
          <span className="brand-icon"><ShieldCheck size={23} strokeWidth={1.7} /></span>
          <div>SYSTEM <b>ARMED</b><small>WORKSPACE SECURITY</small></div>
        </div>
        <div className="workspace">
          <span className="workspace-icon"><Monitor size={17} /></span>
          <div>My workspace<small>Personal environment</small></div>
          <ChevronDown size={14} />
        </div>
        <div className="nav-label">CONTROL CENTER</div>
        <nav aria-label="Main navigation">
          {nav.map(n => (
            <Link key={n.to} to={n.to} className={`nav-item ${pathname === n.to ? 'selected' : ''}`} onClick={() => setOpen(false)}>
              <n.icon size={18} strokeWidth={1.7} />
              {n.label}
              {n.to === '/devices' && <span className="nav-count">{registry.length}</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/download" className="desktop-promo">
            <div><Download size={18} /><span>Built for Windows</span><ArrowUpRight size={14} /></div>
            <p>Your security, beyond the browser.</p>
            <span className="mini-tag">{native ? 'WINDOWS DESKTOP' : 'DESKTOP APP · SOURCE READY'}</span>
          </Link>
          <button className="help-link" onClick={() => notify('Windows protection and Tuya require a native app and a real connection.')}>
            <CircleHelp size={17} />Help & documentation<ArrowUpRight size={13} />
          </button>
          <div className="sidebar-version"><span className="dot blue" />{native ? 'Windows desktop' : 'Frontend preview'}<span>v0.1.0</span></div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button aria-label="Toggle navigation" className="mobile-toggle" onClick={() => setOpen(!open)}>
              {open ? <X size={19} /> : <Menu size={19} />}
            </button>
            <span>Control center</span><ChevronRight size={13} /><b>{current}</b>
          </div>
          <div className="topbar-right">
            <span className="local-tag"><span className="dot blue" />{native ? 'WINDOWS DESKTOP' : 'LOCAL PREVIEW'}</span>
            <span className="top-divider" />
            <button aria-label="Show notifications" onClick={() => notify('No hardware is connected. All controls are frontend demonstrations.')}>
              <Bell size={18} /><i />
            </button>
            <span className="avatar">O</span>
          </div>
        </header>

        <main>{children}</main>

        <footer className="app-footer">
          <span><Shield size={13} /> Designed to protect. Built to restore.</span>
          <span><span className={`dot ${status === 'ARMED' ? 'amber' : 'green'}`} />{ready ? native ? 'Desktop ready' : 'Preview ready' : 'Initializing preview'}</span>
        </footer>
      </div>
      {notice && (
        <div className="notice" role="status">
          <Info size={18} /><span>{notice}</span>
        </div>
      )}
    </div>
  );
}

function PageTitle({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-title"><div><div className="eyebrow">YOUR WORKSPACE. UNDER CONTROL.</div><h1>{title}</h1><p>{description}</p></div><div>{children}</div></div>;
}

function PanelTitle({ icon: Icon, title, children }: { icon: typeof Shield; title: string; children?: ReactNode }) {
  return <div className="panel-title"><h2><Icon size={17} strokeWidth={1.7} />{title}</h2>{children}</div>;
}

function StatusBadge({ connected = false }: { connected?: boolean }) {
  return <span className={`status-badge ${connected ? 'ok' : ''}`}><span className={`dot ${connected ? 'green' : 'muted'}`} />{connected ? 'Connected' : 'Not connected'}</span>;
}

function DeviceList({ extended = false, edit }: { extended?: boolean; edit?: (device: DeviceRule) => void }) {
  const { notify, native, registry, status } = useSystem();
  return (
    <div className="device-table">
      <div className="device-table-header"><span>DEVICE</span><span>STATUS</span><span>STATE</span>{extended && <span>ACTION</span>}</div>
      {registry.map(d => (
        <div className={`device-row ${extended ? 'extended' : ''}`} key={d.id}>
          <div className="device-name">
            <span className={`device-icon ${d.kind === 'rgb' ? 'rgb' : ''}`}>{d.kind === 'sensor' ? <Radio size={19} /> : <Lightbulb size={19} />}</span>
            <div><b>{d.name}</b><small>{extended ? d.id : d.room}</small></div>
          </div>
          <StatusBadge connected={native?.devices.find(item => item.id === d.id)?.online ?? false} />
          <span className="state-value">{native?.devices.find(item => item.id === d.id)?.state ?? behaviorLabels[d.behavior]}</span>
          {extended && <button className="small-button" disabled={status !== 'DISARMED'} onClick={() => edit?.(d)} aria-label={`Edit ${d.name}`}>Edit action</button>}

        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  const { status, action, settings, elapsed, ready, native } = useSystem();
  const armed = status === 'ARMED';
  const privacy = status === 'PRIVACY MODE';

  return (
    <>
      <PageTitle title="Your workspace, protected." description="One command center. Complete peace of mind.">
        <span className="date-label"><Clock3 size={14} />Session uptime <b>{Math.floor(elapsed / 3600).toString().padStart(2, '0')}:{Math.floor(elapsed / 60 % 60).toString().padStart(2, '0')}:{(elapsed % 60).toString().padStart(2, '0')}</b></span>
      </PageTitle>
      <section className={`status-panel ${armed ? 'is-armed' : privacy ? 'is-privacy' : 'is-disarmed'}`}>
        <div className="status-visual">
          <div className="radar-ring ring-outer" /><div className="radar-ring ring-middle" /><div className="radar-ring ring-inner" />
          <div className="shield-core">{privacy ? <LockKeyhole size={51} strokeWidth={1.2} /> : <ShieldCheck size={58} strokeWidth={1.15} />}</div>
        </div>
        <div className="status-copy">
          <div className="system-status-label"><span className="dot" />SYSTEM STATUS <span className="demo-tag">{native ? 'NATIVE' : 'DEMO'}</span></div>
          <h2>{status}</h2>
          <p>{native ? native.message : armed ? 'Demo armed. Ready for motion event.' : privacy ? 'Demo privacy state. Windows is not protected.' : 'System on standby. No hardware monitoring is active.'}</p>
        </div>
        <div className="system-actions">
          <button className="arm-button" disabled={!ready || (!!native && !native.connected) || status !== 'DISARMED'} onClick={() => action('arm')}><ShieldCheck size={18} />ARM SYSTEM</button>
          <div className="secondary-actions">
            <button disabled={status === 'DISARMED'} onClick={() => action('disarm')}><ShieldOff size={15} />Disarm</button>
            <button disabled={!privacy} onClick={() => action('restore')}><RotateCcw size={15} />Restore</button>
          </div>
        </div>
      </section>
      <div className="summary-grid">
        <section className="summary-card">
          <span className="summary-title">Motion sensor</span>
          <h3>{native?.connected ? 'Connected' : 'No signal'} <span className="dot muted" /></h3>
        </section>
        <section className="summary-card">
          <span className="summary-title">Connected monitors</span>
          <h3>{native?.monitors.length ?? '—'} <small>displays detected</small></h3>
        </section>
        <section className="summary-card">
          <span className="summary-title">Rearming delay</span>
          <h3>{settings.delay} <small>seconds</small></h3>
        </section>
      </div>
      <section className="panel devices-panel">
        <PanelTitle icon={Lightbulb} title="Smart home devices" />
        <DeviceList />
      </section>
    </>
  );
}

export function DevicesPage() {
  const { registry, saveDevices, status, native, notify } = useSystem();
  const [draft, setDraft] = useState<DeviceRule | null>(null);
  const [originalId, setOriginalId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [capabilities, setCapabilities] = useState('');
  const [testConfirmed, setTestConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  function open(device?: DeviceRule) {
    setDraft(device ? { ...device } : { id: '', name: '', kind: 'light', room: 'Workspace', behavior: 'off', motionCode: '' });
    setOriginalId(device?.id ?? null); setCapabilities(''); setTestConfirmed(false); setDeleting(false);
  }
  async function inspect() {
    if (!draft) return;
    if (!native) { setCapabilities('Browser demo: actual capabilities can only be read in the connected Windows app.'); return; }
    setBusy(true);
    try {
      if (!window.systemArmedApi?.inspectDevice) throw new Error('Update the Windows app to read device capabilities.');
      const result = await window.systemArmedApi.inspectDevice(draft.id);
      setCapabilities(`Writable commands: ${result.functions.map(f => f.code).join(', ') || 'none'}. Status codes: ${result.status.map(f => f.code).join(', ') || 'none'}.`);
    } catch (error) { setCapabilities(error instanceof Error ? error.message : 'Could not read device capabilities.'); }
    finally { setBusy(false); }
  }
  return <>
    <PageTitle title="Every device. One place." description="Add devices and choose what each one does when motion triggers privacy.">
      <button className="arm-button" disabled={status !== 'DISARMED'} onClick={() => open()}><Plus size={16} />Add device</button>
    </PageTitle>
    {!native && <p className="device-help">Browser demo: changes last for this session only. Real device actions and encrypted saving require the updated Windows app.</p>}
    {status !== 'DISARMED' && <p className="device-help">Disarm the system before changing devices.</p>}
    <section className="panel">
      <PanelTitle icon={Lightbulb} title="Configured devices"><span className="mini-tag">{registry.length} DEVICES</span></PanelTitle>
      <DeviceList extended edit={open} />
      {!registry.length && <p className="device-help">No devices yet. Add a motion sensor and your lights.</p>}
    </section>
    {draft && <section className="panel connection-panel device-editor" aria-label="Device editor">
      <PanelTitle icon={Settings2} title={originalId ? 'Edit device' : 'New device'} />
      <form onSubmit={async event => {
        event.preventDefault(); setBusy(true);
        try {
          const parsed = deviceSchema.parse(draft);
          const rows = originalId ? registry.map(d => d.id === originalId ? parsed : d) : [...registry, parsed];
          if (await saveDevices(rows)) { setDraft(null); setCapabilities(''); }
        } catch (error) { notify(error instanceof Error ? error.message : 'Check device details.'); }
        finally { setBusy(false); }
      }}>
        <label>Device name<input required maxLength={100} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Device ID<input required maxLength={100} value={draft.id} onChange={e => setDraft({ ...draft, id: e.target.value })} /></label>
        <label>Device type<Select value={draft.kind} onValueChange={kind => { const value = kind as DeviceRule['kind']; setDraft({ ...draft, kind: value, behavior: behaviorsFor(value)[0]! }); }}><SelectTrigger aria-label="Device type"><SelectValue /></SelectTrigger><SelectContent>{(['sensor','light','rgb','switch'] as const).map(kind => <SelectItem key={kind} value={kind}>{({ sensor: 'Motion sensor', light: 'Light', rgb: 'RGB light', switch: 'Switch / socket' })[kind]}</SelectItem>)}</SelectContent></Select></label>
        <label>Action on motion<Select key={draft.kind} value={draft.behavior} onValueChange={value => { if (behaviorsFor(draft.kind).includes(value as DeviceRule['behavior'])) setDraft({ ...draft, behavior: value as DeviceRule['behavior'] }); }}><SelectTrigger aria-label="Action on motion"><SelectValue /></SelectTrigger><SelectContent>{behaviorsFor(draft.kind).map(behavior => <SelectItem key={behavior} value={behavior}>{behaviorLabels[behavior]}</SelectItem>)}</SelectContent></Select></label>
        {draft.kind === 'sensor' && <label>Motion status code<input value={draft.motionCode} onChange={e => setDraft({ ...draft, motionCode: e.target.value })} placeholder="Use connection default, or enter this sensor's code" /></label>}
        {draft.behavior === 'blink' && <p>Red blinking uses the actual power and colour commands. Cloud latency adds to the minimum 2-second step. It stops on disarm or restore.</p>}
        <p>Save first, then read supported commands or test the saved action. Tests change the real device temporarily and attempt to restore its previous state.</p>
        <div className="device-controls"><button className="arm-button" disabled={busy || status !== 'DISARMED'}>Save device</button><button type="button" className="small-button" onClick={() => setDraft(null)}>Cancel</button></div>
        {originalId && <>
          <button type="button" className="small-button" disabled={busy || draft.id !== originalId} onClick={inspect}>Read supported commands</button>
          {capabilities && <p role="status">{capabilities}</p>}
          {draft.kind !== 'sensor' && <>
            <label className="test-confirm"><input type="checkbox" checked={testConfirmed} onChange={e => setTestConfirmed(e.target.checked)} />I allow a temporary real-device test of the saved action</label>
            <button type="button" className="small-button" disabled={!native || !testConfirmed || busy || status !== 'DISARMED'} onClick={async () => { setBusy(true); try { if (!window.systemArmedApi?.testDevice) throw new Error('Update the Windows app to test devices.'); await window.systemArmedApi.testDevice(originalId); notify('Device test finished. Check the event history for device results.'); } catch (error) { notify(error instanceof Error ? error.message : 'Device test failed.'); } finally { setBusy(false); } }}>Test saved action</button>
          </>}
          {deleting ? <div className="device-controls"><span>Delete {registry.find(d => d.id === originalId)?.name}?</span><button type="button" className="small-button" disabled={busy} onClick={async () => { setBusy(true); if (await saveDevices(registry.filter(d => d.id !== originalId))) setDraft(null); setBusy(false); }}>Confirm delete</button><button type="button" className="small-button" onClick={() => setDeleting(false)}>Keep device</button></div> : <button type="button" className="small-button" disabled={busy || status !== 'DISARMED'} onClick={() => setDeleting(true)}>Delete device</button>}
        </>}
      </form>
    </section>}
  </>;
}

export function MonitorsPage() {
  const { native } = useSystem();
  return (
    <>
      <PageTitle title="Privacy on every display." description="A single protected workspace across all monitors." />
      <section className="panel monitor-empty">
        <Monitor size={40} strokeWidth={1.3} />
        <h2>{native ? `${native.monitors.length} connected displays` : 'Windows display access required'}</h2>
        <p>{native ? 'Privacy mode covers every connected display, including monitors added while active.' : 'A browser cannot cover every monitor or lock your Windows session.'}</p>
        {native?.monitors.map(m => <div className="monitor-item" key={m.id}>Display {m.id} · {m.width} × {m.height}{m.primary ? ' · Primary' : ''}</div>)}
      </section>
    </>
  );
}

export function HistoryPage() {
  const { events, clear } = useSystem();
  return (
    <>
      <PageTitle title="Event record." description="Timestamped events from this session." />
      <section className="panel">
        <PanelTitle icon={History} title="Event history"><span className="mini-tag">{events.length} EVENTS</span></PanelTitle>
        {events.length === 0 && <div className="empty-history"><History size={32} /><h3>A clean slate.</h3><p>Arm the demo or use Testing tools to record your first event.</p></div>}
        {events.map(e => (
          <div className="history-detail" key={e.id}>
            <span>{e.message}</span><time>{new Date(e.time).toLocaleTimeString()}</time>
          </div>
        ))}
        {events.length > 0 && <button className="small-button" onClick={clear}>Clear</button>}
      </section>
    </>
  );
}

export function SettingsPage() {
  const { settings, update, native } = useSystem();
  return (
    <>
      <PageTitle title="Settings" description="Workspace and Tuya preferences." />
      <section className="panel settings-panel">
        <PanelTitle icon={Settings2} title="Announcements & Grace Period" />
        <div className="setting-row">
          <div><h3>Rearming grace period</h3></div>
          <input type="number" min={1} max={60} value={settings.delay} onChange={e => update({ delay: Number(e.target.value) || 1 })} />
        </div>
        <div className="setting-row"><div><h3>Lighting sequence</h3><p>Apply your configured Tuya commands on motion.</p></div><Switch checked={settings.lighting} onCheckedChange={lighting => update({ lighting })} aria-label="Lighting sequence" /></div>
        <div className="setting-row"><div><h3>Pause media</h3><p>Send a pause command before locking Windows.</p></div><Switch checked={settings.media} onCheckedChange={media => update({ media })} aria-label="Pause media" /></div>
      </section>
      <ConnectionSettings native={!!native} />
    </>
  );
}

export function TestingPage() {
  const { action, status, native } = useSystem();
  return (
    <>
      <PageTitle title="Testing tools" description="Browser controls are demonstrations. Desktop controls affect real Windows protection." />
      <div className="feature-grid">
        <button className="outline-button" onClick={() => action('arm')}>Arm</button>
        <button className="outline-button" disabled={!!native} onClick={() => action('motion')}>Simulate Motion</button>
        <button className="outline-button" onClick={() => action('restore')}>Restore</button>
        <button className="outline-button" onClick={() => action('disarm')}>Disarm</button>
      </div>
    </>
  );
}

function ConnectionSettings({ native }: { native: boolean }) {
  const { settings, notify, native: snapshot } = useSystem();
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [region, setRegion] = useState(settings.region);
  const [motionCode, setMotionCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  return <section className="panel connection-panel"><PanelTitle icon={Cable} title="Tuya connection" />
    {!native ? <div className="connection-note"><LockKeyhole size={24}/><div><h3>Connect securely in the Windows app.</h3><p>Credentials stay encrypted on your computer, never in this browser preview. Motion monitoring needs a Tuya cloud project linked to your devices.</p></div></div> :
    snapshot?.configured || saved ? <div className="connection-note"><LockKeyhole size={24}/><div><h3>Tuya connection permanently saved</h3><p>Your connection details are encrypted on this computer and stay saved after restarting. They cannot be edited or deleted in this app. Device names and actions remain editable in Devices.</p></div></div> :
    <form onSubmit={async event => { event.preventDefault(); if (!confirmed || busy || saved || snapshot?.configured) return; setBusy(true); try { await window.systemArmedApi!.configure({ clientId, clientSecret, region, motionCode, lighting: [] }); setClientSecret(''); setClientId(''); setMotionCode(''); setSaved(true); notify('Connection details saved securely and permanently locked. Checking your connection.', 'Connection'); } catch(error) { notify(error instanceof Error ? error.message : 'Check your connection details.', 'Connection'); } finally { setBusy(false); } }}>
      <label>Tuya client ID<input required value={clientId} onChange={e => setClientId(e.target.value)} autoComplete="off" /></label>
      <label>Tuya client secret<input type="password" required value={clientSecret} onChange={e => setClientSecret(e.target.value)} autoComplete="off" /></label>
      <label>Data center<Select value={region} onValueChange={setRegion}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['eu','us','cn','in'].map(r => <SelectItem key={r} value={r}>{r.toUpperCase()}</SelectItem>)}</SelectContent></Select></label>
      <label>Motion status code<input required value={motionCode} onChange={e => setMotionCode(e.target.value)} placeholder="Copy the sensor status code from Tuya" /></label>
      <p>Configure lights in Devices: normal lights default to off, RGB lights default to blinking red. Each device's actual writable commands are read from Tuya before an action is sent.</p>
      <p>Check all four details carefully. Saving locks them even if Tuya later rejects the connection. This app has no edit or delete option for saved connection details.</p>
      <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I understand these connection details cannot be changed after saving.</label>
      <button className="arm-button" disabled={busy || !confirmed}>{busy ? 'Saving…' : 'Save permanently and connect'}</button>
    </form>}
  </section>;
}

export function DownloadPage() {
  const { data: release } = useSuspenseQuery(releaseOptions);
  return <>
    <PageTitle title="Your workspace. Fully protected." description="Bring System Armed beyond the browser with the Windows desktop app." />
    <section className="panel download-hero"><span className="download-mark"><ShieldCheck size={42} strokeWidth={1.3}/></span><span className="mini-tag">WINDOWS 10 / 11 · X64</span><h2>Security that stays<br/>with your workspace.</h2><p>Global keyboard controls. Privacy on every display.<br/>Real Tuya motion monitoring.</p>
      {release?.url ? <a className="arm-button" href={release.url}><Download size={18}/>Download {release.version}</a> : <button className="arm-button" disabled><Download size={18}/>Installer not available yet</button>}
      <small>{release?.message ?? 'Checking releases…'}</small>
    </section><div className="download-features"><div><Monitor size={22}/><h3>Every monitor covered.</h3><p>Native black fullscreen privacy windows.</p></div><div><LockKeyhole size={22}/><h3>Windows stays locked.</h3><p>Only Windows authentication unlocks your session.</p></div><div><Radio size={22}/><h3>Motion to action.</h3><p>Tuya detection activates privacy and lighting.</p></div></div>
  </>;
}
