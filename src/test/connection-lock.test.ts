import { describe, expect, it, vi } from 'vitest';
import { saveConnectionOnce } from '../../electron/connection-lock';

describe('permanent Tuya connection saving', () => {
  it('persists the first connection before accepting it', () => {
    const persist = vi.fn();
    const value = { region: 'eu', motionCode: 'pir' };
    expect(saveConnectionOnce(undefined, value, persist)).toBe(value);
    expect(persist).toHaveBeenCalledWith(value);
  });
  it('rejects changes to a saved connection, including one loaded after restart', () => {
    const persist = vi.fn();
    expect(() => saveConnectionOnce({ region: 'eu' }, { region: 'us' }, persist)).toThrow('cannot be changed');
    expect(persist).not.toHaveBeenCalled();
  });
  it('does not lock an unsuccessful first save', () => {
    const persist = vi.fn(() => { throw new Error('Encryption unavailable'); });
    expect(() => saveConnectionOnce(undefined, { region: 'eu' }, persist)).toThrow('Encryption unavailable');
    expect(saveConnectionOnce(undefined, { region: 'eu' }, vi.fn())).toEqual({ region: 'eu' });
  });
  it('never overwrites an unreadable saved connection', () => {
    const persist = vi.fn();
    expect(() => saveConnectionOnce(undefined, { region: 'eu' }, persist, true)).toThrow('cannot be changed');
    expect(persist).not.toHaveBeenCalled();
  });
});