import { lightingCommands, type DeviceRule, type DeviceFunction, type DeviceCommand } from '../src/lib/device-rules';

type Client = { status: (id: string) => Promise<DeviceCommand[]>; functions: (id: string) => Promise<DeviceFunction[]>; commands: (id: string, commands: DeviceCommand[]) => Promise<boolean> };
export class LightingController {
  private generation = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private pending = new Set<Promise<void>>();
  private saved = new Map<string, DeviceCommand[]>();
  constructor(private report: (message: string) => void) {}
  private track(task: Promise<void>) { this.pending.add(task); void task.finally(() => this.pending.delete(task)); return task; }
  async start(client: Client, devices: DeviceRule[]) {
    const generation = this.generation + 1;
    await this.stop();
    if (generation !== this.generation) return;
    await Promise.all(devices.map(device => this.track(this.apply(client, device, generation))));
  }
  private async apply(client: Client, device: DeviceRule, generation: number) {
    if (device.kind === 'sensor' || device.behavior === 'none') return;
    try {
      const [functions, rows] = await Promise.all([client.functions(device.id), client.status(device.id)]);
      const commands = lightingCommands(device, functions);
      if (generation !== this.generation) return;
      const previous = commands.map(command => rows.find(row => row.code === command.code));
      if (previous.some(row => !row)) throw new Error('Previous state unavailable; cannot safely restore this action.');
      this.saved.set(device.id, previous.filter((row): row is DeviceCommand => !!row).reverse());
      if (!await client.commands(device.id, commands)) throw new Error('Command rejected by device.');
      if (generation !== this.generation) return;
      this.report(`${device.name}: ${device.behavior === 'blink' ? 'red blinking started (cloud-controlled, minimum 2 seconds per step)' : 'action accepted by Tuya'}.`);
      const power = commands[0];
      if (device.behavior === 'blink' && power) this.blink(client, device, power.code, false, generation);
    } catch (error) { this.report(`${device.name}: ${error instanceof Error ? error.message : 'Lighting failed.'}`); }
  }
  private blink(client: Client, device: DeviceRule, code: string, value: boolean, generation: number) {
    if (generation !== this.generation) return;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (generation !== this.generation) return;
      this.track((async () => {
        try {
          if (!await client.commands(device.id, [{ code, value }])) throw new Error('Blink command rejected.');
          if (generation === this.generation) this.blink(client, device, code, !value, generation);
        } catch (error) { this.report(`${device.name}: blinking stopped. ${error instanceof Error ? error.message : 'Connection failed.'}`); }
      })());
    }, 2000);
    this.timers.add(timer);
  }
  async stop() {
    this.generation++;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    await Promise.all([...this.pending]);
  }
  async restore(client: Client) {
    await this.stop();
    for (const [id, commands] of this.saved) {
      try { if (!await client.commands(id, commands)) throw new Error('Restore rejected.'); this.saved.delete(id); }
      catch { this.report(`${id}: previous lighting state could not be restored; retry after reconnecting.`); }
    }
  }
}