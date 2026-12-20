import { z } from 'zod';
type DeviceKind = 'sensor' | 'light' | 'rgb' | 'switch';
type DeviceBehavior = 'none' | 'monitor' | 'off' | 'on' | 'red' | 'blink';

export const deviceSchema = z.object({
  id: z.string().trim().regex(/^[a-zA-Z0-9_-]{1,100}$/, 'Use a valid Tuya device ID.'),
  name: z.string().trim().min(1).max(100),
  room: z.string().max(100).default('Workspace'),
  kind: z.enum(['sensor', 'light', 'rgb', 'switch']),
  behavior: z.enum(['none', 'monitor', 'off', 'on', 'red', 'blink']),
  motionCode: z.string().regex(/^[a-zA-Z0-9_]{0,100}$/).default(''),
}).refine(d => behaviorsFor(d.kind).includes(d.behavior), 'Action is not supported by this device type.');
export type DeviceRule = z.infer<typeof deviceSchema>;
export const registrySchema = z.array(deviceSchema).max(50).refine(rows => new Set(rows.map(d => d.id)).size === rows.length, 'Device IDs must be unique.');
export function behaviorsFor(kind: DeviceKind): DeviceBehavior[] {
  return kind === 'sensor' ? ['monitor', 'none'] : kind === 'rgb' ? ['blink', 'red', 'off', 'on', 'none'] : ['off', 'on', 'none'];
}
export const behaviorLabels: Record<DeviceRule['behavior'], string> = { none: 'No action', monitor: 'Trigger privacy on motion', off: 'Turn off', on: 'Turn on', red: 'Solid red', blink: 'Blink red' };
export type DeviceFunction = { code: string; type: string; values: string };
export type DeviceCommand = { code: string; value: unknown };

// Only use codes actually advertised by this device's writable instruction set.
export function lightingCommands(device: DeviceRule, functions: DeviceFunction[]): DeviceCommand[] {
  if (device.behavior === 'none' || device.behavior === 'monitor') return [];
  const power = functions.find(f => f.type.toLowerCase() === 'boolean' && /^(switch_led|switch|switch_1)$/.test(f.code));
  if (!power) throw new Error(`${device.name}: no supported power command found.`);
  if (device.behavior === 'off' || device.behavior === 'on') return [{ code: power.code, value: device.behavior === 'on' }];
  const color = functions.find(f => f.code === 'colour_data_v2') ?? functions.find(f => f.code === 'colour_data');
  const mode = functions.find(f => f.code === 'work_mode');
  let modes: string[] = [];
  try { modes = JSON.parse(mode?.values ?? '{}').range ?? []; } catch { /* Unsupported metadata is rejected below. */ }
  if (!color || !mode || !modes.includes('colour')) throw new Error(`${device.name}: this device does not advertise supported colour mode.`);
  const scale = color.code === 'colour_data_v2' ? 1000 : 255;
  return [{ code: power.code, value: true }, { code: mode.code, value: 'colour' }, { code: color.code, value: { h: 0, s: scale, v: scale } }];
}