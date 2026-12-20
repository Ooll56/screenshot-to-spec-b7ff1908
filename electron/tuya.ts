import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { TuyaConfig } from '../src/lib/native-api';
import type { DeviceFunction, DeviceCommand } from '../src/lib/device-rules';
export const endpoints: Record<string, string> = { eu: 'https://openapi.tuyaeu.com', us: 'https://openapi.tuyaus.com', cn: 'https://openapi.tuyacn.com', in: 'https://openapi.tuyain.com' };
export function signature(clientId: string, secret: string, token: string, timestamp: string, nonce: string, method: string, path: string, body: string) {
  const hash = createHash('sha256').update(body).digest('hex');
  const stringToSign = `${method.toUpperCase()}\n${hash}\n\n${path}`;
  return createHmac('sha256', secret).update(clientId + token + timestamp + nonce + stringToSign).digest('hex').toUpperCase();
}
export class TuyaClient {
  private token = '';
  private expires = 0;
  constructor(private config: TuyaConfig) {}
  private async request<T>(method: string, path: string, data?: unknown, tokenRequest = false): Promise<T> {
    if (!tokenRequest && Date.now() >= this.expires) {
      const result = await this.request<{ access_token: string; expire_time: number }>('GET', '/v1.0/token?grant_type=1', undefined, true);
      this.token = result.access_token;
      this.expires = Date.now() + Math.max(0, result.expire_time - 60) * 1000;
    }
    const body = data === undefined ? '' : JSON.stringify(data);
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const token = tokenRequest ? '' : this.token;
    const response = await fetch(endpoints[this.config.region] + path, {
      method, headers: { client_id: this.config.clientId, sign_method: 'HMAC-SHA256', t: timestamp, nonce,
        sign: signature(this.config.clientId, this.config.clientSecret, token, timestamp, nonce, method, path, body),
        ...(token ? { access_token: token } : {}), 'Content-Type': 'application/json' },
      ...(body ? { body } : {}), signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Tuya HTTP ${response.status}`);
    const json = await response.json() as { success: boolean; result: T; code?: string };
    if (!json.success) {
      if (['1010', '1011'].includes(String(json.code))) { this.token = ''; this.expires = 0; }
      throw new Error(`Tuya rejected request (code ${json.code ?? 'unknown'}). Check project permissions and device access.`);
    }
    return json.result;
  }
  status(id: string) { return this.request<{ code: string; value: unknown }[]>('GET', `/v1.0/devices/${id}/status`); }
  info(id: string) { return this.request<{ online: boolean }>('GET', `/v1.0/devices/${id}`); }
  async functions(id: string) { return (await this.request<{ functions: DeviceFunction[] }>('GET', `/v1.0/devices/${id}/functions`)).functions; }
  commands(id: string, commands: DeviceCommand[]) { return this.request<boolean>('POST', `/v1.0/devices/${id}/commands`, { commands }); }
  command(id: string, code: string, value: unknown) { return this.request<boolean>('POST', `/v1.0/devices/${id}/commands`, { commands: [{ code, value }] }); }
}
export function motionDetected(rows: { code: string; value: unknown }[], code: string) {
  const value = rows.find(row => row.code === code)?.value;
  return value === true || value === 1 || value === 'pir' || value === 'motion' || value === 'alarm';
}
