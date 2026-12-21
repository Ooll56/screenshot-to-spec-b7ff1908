import { describe, expect, it, vi } from 'vitest';
import { saveConnection } from '../../electron/connection-lock';

const disarmed = { status: 'DISARMED', testing: false, unreadable: false };
describe('editable encrypted Tuya connection', () => {
  it('saves an initial connection and allows replacing it after restart', () => {
    const persist = vi.fn();
    let current = saveConnection({ region: 'eu' }, persist, disarmed);
    current = saveConnection({ region: 'us' }, persist, disarmed);
    expect(current).toEqual({ region: 'us' });
    expect(persist).toHaveBeenLastCalledWith({ region: 'us' });
  });
  it('keeps the existing connection if persistence fails', () => {
    let current = { region: 'eu' };
    expect(() => { current = saveConnection({ region: 'us' }, () => { throw new Error('Encryption unavailable'); }, disarmed); }).toThrow('Encryption unavailable');
    expect(current).toEqual({ region: 'eu' });
  });
  it.each(['ARMED', 'PRIVACY MODE'])('rejects edits in %s', status => {
    const persist = vi.fn();
    expect(() => saveConnection({}, persist, { ...disarmed, status })).toThrow('Disarm');
    expect(persist).not.toHaveBeenCalled();
  });
  it('rejects changes during device tests', () => {
    const persist = vi.fn();
    expect(() => saveConnection({}, persist, { ...disarmed, testing: true })).toThrow('finish device tests');
    expect(persist).not.toHaveBeenCalled();
  });
  it('never overwrites unreadable saved configuration', () => {
    const persist = vi.fn();
    expect(() => saveConnection({}, persist, { ...disarmed, unreadable: true })).toThrow('will not be overwritten');
    expect(persist).not.toHaveBeenCalled();
  });
});
