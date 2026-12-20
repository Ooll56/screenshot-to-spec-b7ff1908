import { contextBridge, ipcRenderer } from 'electron';
import type { DemoAction, Settings } from '../src/lib/system-store';
import type { NativeSnapshot, TuyaConfig } from '../src/lib/native-api';
contextBridge.exposeInMainWorld('systemArmedApi', {
  snapshot: () => ipcRenderer.invoke('system:snapshot'),
  action: (action: DemoAction) => ipcRenderer.invoke('system:action', action),
  configure: (config: TuyaConfig) => ipcRenderer.invoke('system:configure', config),
  settings: (settings: Settings) => ipcRenderer.invoke('system:settings', settings),
  subscribe: (callback: (snapshot: NativeSnapshot) => void) => {
    const listener = (_event: unknown, snapshot: NativeSnapshot) => callback(snapshot);
    ipcRenderer.on('system:changed', listener);
    return () => ipcRenderer.removeListener('system:changed', listener);
  },
});
