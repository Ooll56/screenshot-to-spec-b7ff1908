import { execFile } from 'node:child_process';
const definition = `using System; using System.Runtime.InteropServices; public class NativeSecurity { [DllImport("user32.dll", SetLastError=true)] public static extern bool LockWorkStation(); [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); }`;
export function protectWindows(pauseMedia: boolean) {
  if (process.platform !== 'win32') return Promise.reject(new Error('Windows is required for workstation protection.'));
  const script = `Add-Type -TypeDefinition '${definition}'; ${pauseMedia ? '[NativeSecurity]::SendMessage([NativeSecurity]::GetForegroundWindow(), 0x319, [IntPtr]::Zero, [IntPtr](47 -shl 16)) | Out-Null;' : ''} if (-not [NativeSecurity]::LockWorkStation()) { exit 1 }`;
  return new Promise<void>((resolve, reject) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 15000 }, error => error ? reject(new Error('Windows workstation lock failed. Privacy covers remain active.')) : resolve()));
}
