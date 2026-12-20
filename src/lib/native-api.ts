import type { DemoAction, DemoStatus, Settings } from './system-store';
export type NativeSnapshot = { status: DemoStatus; configured: boolean; connected: boolean; monitors: { id: number; width: number; height: number; primary: boolean }[]; devices: { id: string; online: boolean; state: string }[]; settings: Settings; message: string; shortcuts: boolean };
export type TuyaConfig = { clientId: string; clientSecret: string; region: string; motionCode: string; lighting: { deviceId: string; code: string; value: boolean | number | string }[] };
export type SystemArmedApi = {
  snapshot: () => Promise<NativeSnapshot>;
  action: (action: DemoAction) => Promise<NativeSnapshot>;
  configure: (config: TuyaConfig) => Promise<void>;
  settings: (settings: Settings) => Promise<void>;
  subscribe: (callback: (snapshot: NativeSnapshot) => void) => () => void;
};
declare global { interface Window { systemArmedApi?: SystemArmedApi } }
