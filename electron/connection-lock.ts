export function saveConnection<T>(next: T, persist: (value: T) => void, state: { status: string; testing: boolean; unreadable: boolean }): T {
  if (state.status !== 'DISARMED' || state.testing) throw new Error('Disarm and finish device tests before saving Tuya configuration.');
  if (state.unreadable) throw new Error('Saved configuration cannot be read; it will not be overwritten.');
  persist(next);
  return next;
}