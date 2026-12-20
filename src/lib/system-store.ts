export type DemoStatus = 'DISARMED' | 'ARMED' | 'PRIVACY MODE';
export type DemoAction = 'arm' | 'disarm' | 'motion' | 'restore';
export function nextDemoStatus(status: DemoStatus, action: DemoAction): DemoStatus {
  if (action === 'disarm') return 'DISARMED';
  if (action === 'arm' && status === 'DISARMED') return 'ARMED';
  if (action === 'motion' && status === 'ARMED') return 'PRIVACY MODE';
  if (action === 'restore' && status === 'PRIVACY MODE') return 'ARMED';
  return status;
}
export type Settings = { voice: boolean; lighting: boolean; media: boolean; delay: number; volume: number; region: string };
export const defaultSettings: Settings = { voice: true, lighting: true, media: true, delay: 10, volume: 70, region: 'eu' };
export type EventEntry = { id: string; time: string; message: string; category: 'System' | 'Test' | 'Connection' };
import type { DeviceRule } from './device-rules';
export const devices: DeviceRule[] = [
  { name: 'Motion sensor', id: 'bf9a2f5833e76cf80aqihe', kind: 'sensor', room: 'Workspace' },
  { name: 'Roof light', id: 'bfe7ef2038ffdfbf92usck', kind: 'light', room: 'Workspace' },
  { name: 'Additional light 1', id: 'bfae2426e8f0478da6ur18', kind: 'light', room: 'Workspace' },
  { name: 'Additional light 2', id: 'bffd58fb88e7fbbd092iny', kind: 'light', room: 'Workspace' },
  { name: 'RGB LED', id: 'bfe8982b88d1ff1a0ek3d9', kind: 'rgb', room: 'Workspace' },
].map(d => ({ ...d, kind: d.kind as DeviceRule['kind'], behavior: d.kind === 'sensor' ? 'monitor' : d.kind === 'rgb' ? 'blink' : 'off', motionCode: '' }));
export function readSaved(): { settings: Settings; events: EventEntry[] } {
  return { settings: { ...defaultSettings }, events: [] };
}
export function saveBrowserData(_settings: Settings, _events: EventEntry[]) { return true; }
