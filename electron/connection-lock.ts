export function saveConnectionOnce<T>(current: T | undefined, next: T, persist: (value: T) => void, unreadable = false): T {
  if (current !== undefined || unreadable) throw new Error('Tuya connection details are permanently saved and cannot be changed or deleted in this app.');
  persist(next);
  return next;
}