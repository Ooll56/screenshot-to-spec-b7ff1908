import { describe, it, expect, vi } from 'vitest';
import { behaviorsFor, registrySchema, lightingCommands, type DeviceRule, type DeviceFunction, type DeviceCommand } from '../lib/device-rules';
import { LightingController } from '../../electron/lighting';
const light: DeviceRule = { id: 'custom-light', name: 'My light', room: 'Office', kind: 'light', behavior: 'off', motionCode: '' };
const functions: DeviceFunction[] = [{ code: 'switch_led', type: 'Boolean', values: '{}' }, { code: 'work_mode', type: 'Enum', values: '{"range":["white","colour"]}' }, { code: 'colour_data_v2', type: 'Json', values: '{}' }];
function fakeClient() {
  return { functions: vi.fn(async () => functions), status: vi.fn(async (): Promise<DeviceCommand[]> => [{ code: 'switch_led', value: true }, { code: 'work_mode', value: 'white' }, { code: 'colour_data_v2', value: { h: 120, s: 1000, v: 500 } }]), commands: vi.fn(async () => true) };
}
describe('Editable device actions', () => {
  it('accepts new IDs and names, edits actions, and deletes devices', () => {
    const added = registrySchema.parse([light]);
    expect(added[0]?.id).toBe('custom-light');
    expect(registrySchema.parse([{ ...light, name: 'Renamed', behavior: 'on' }])[0]?.name).toBe('Renamed');
    expect(registrySchema.parse(added.filter(d => d.id !== light.id))).toEqual([]);
  });
  it('rejects duplicate device IDs and invalid device-type actions', () => {
    expect(registrySchema.safeParse([light, light]).success).toBe(false);
    expect(registrySchema.safeParse([{ ...light, behavior: 'blink' }]).success).toBe(false);
    expect(behaviorsFor('sensor')).toEqual(['monitor', 'none']);
    expect(behaviorsFor('rgb')).toContain('blink');
  });
  it('turns regular lights off using their supported power code', () => {
    expect(lightingCommands(light, functions)).toEqual([{ code: 'switch_led', value: false }]);
    expect(lightingCommands({ ...light, kind: 'switch' }, [{ code: 'switch_1', type: 'Boolean', values: '{}' }])).toEqual([{ code: 'switch_1', value: false }]);
  });
  it('turns RGB on, selects colour mode, and sends red HSV at the v2 scale', () => {
    expect(lightingCommands({ ...light, kind: 'rgb', behavior: 'red' }, functions)).toEqual([{ code: 'switch_led', value: true }, { code: 'work_mode', value: 'colour' }, { code: 'colour_data_v2', value: { h: 0, s: 1000, v: 1000 } }]);
  });
  it('does not silently guess unsupported light codes', () => {
    expect(() => lightingCommands(light, [])).toThrow('power command');
    expect(() => lightingCommands({ ...light, kind: 'rgb', behavior: 'red' }, functions.slice(0, 1))).toThrow('colour mode');
  });
  it('blinks red and stops all further blink commands before restoring', async () => {
    vi.useFakeTimers();
    try {
      const client = fakeClient(); const controller = new LightingController(vi.fn());
      await controller.start(client, [{ ...light, kind: 'rgb', behavior: 'blink' }]);
      await vi.advanceTimersByTimeAsync(2000);
      expect(client.commands).toHaveBeenLastCalledWith(light.id, [{ code: 'switch_led', value: false }]);
      await vi.advanceTimersByTimeAsync(2000);
      expect(client.commands).toHaveBeenLastCalledWith(light.id, [{ code: 'switch_led', value: true }]);
      await controller.restore(client);
      expect(client.commands).toHaveBeenLastCalledWith(light.id, [{ code: 'colour_data_v2', value: { h: 120, s: 1000, v: 500 } }, { code: 'work_mode', value: 'white' }, { code: 'switch_led', value: true }]);
      const count = client.commands.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10000);
      expect(client.commands).toHaveBeenCalledTimes(count);
    } finally { vi.useRealTimers(); }
  });
  it('reports failures per device without preventing other lights turning off', async () => {
    const client = fakeClient(); client.functions.mockRejectedValueOnce(new Error('Offline'));
    const report = vi.fn(); const controller = new LightingController(report);
    await controller.start(client, [light, { ...light, id: 'second' }]);
    expect(report).toHaveBeenCalledWith('My light: Offline');
    expect(client.commands).toHaveBeenCalledWith('second', [{ code: 'switch_led', value: false }]);
    await controller.restore(client);
  });
  it('does not send commands when cancellation happens during capability lookup', async () => {
    const client = fakeClient(); let finish!: (rows: DeviceFunction[]) => void;
    client.functions.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const controller = new LightingController(vi.fn());
    const start = controller.start(client, [light]);
    await Promise.resolve(); await Promise.resolve();
    const stop = controller.stop(); finish(functions); await start; await stop;
    expect(client.commands).not.toHaveBeenCalled();
  });
});