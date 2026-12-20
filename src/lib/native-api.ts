import type { DemoAction, DemoStatus, Settings } from './system-store';
import type { DeviceRule, DeviceFunction } from './device-rules';
export type NativeSnapshot = { registry: DeviceRule[]; status: DemoStatus; configured: boolean; connected: boolean; monitors: { id: number; width: number; height: number; primary: boolean }[]; devices: { id: string; online: boolean; state: string }[]; settings: Settings; message: string; shortcuts: boolean };
export type TuyaConfig = { clientId: string; clientSecret: string; region: string; motionCode: string; lighting: { deviceId: string; code: string; value: boolean | number | string }[] };
export type SystemArmedApi = {
  snapshot: () => Promise<NativeSnapshot>;
  action: (action: DemoAction) => Promise<NativeSnapshot>;
  configure: (config: TuyaConfig) => Promise<void>;
  settings: (settings: Settings) => Promise<void>;
  devices: (devices: DeviceRule[]) => Promise<void>;
  inspectDevice: (id: string) => Promise<{ functions: DeviceFunction[]; status: { code: string; value: unknown }[] }>;
  testDevice: (id: string) => Promise<void>;
  subscribe: (callback: (snapshot: NativeSnapshot) => void) => () => void;
};
declare global { interface Window { systemArmedApi?: SystemArmedApi } }
