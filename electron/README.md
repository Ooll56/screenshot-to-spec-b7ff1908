# System Armed desktop

The hosted app is a session-only browser demo. The separate Electron renderer shares the seven supplied pages and receives real status through a sandboxed preload API. A loopback HTTP server serves only bundled renderer files; IPC rejects any other window or frame. Node integration is disabled and navigation/popups are denied.

## Build and release

Run `bun install`, then `bun run desktop:build`. On Windows install the packaging tools with `cd electron && bun install`, then run `bunx electron-builder --win nsis --x64 --publish never`. No Tuya secrets are needed at build time. GitHub Actions does the same on `windows-latest`; a `v1.0.0`-style tag attaches an installer to a GitHub release, and manual runs create a downloadable workflow artifact. The workflow must be in a connected repository. Set `src/lib/release-config.ts` to the public owner/repository slug to enable latest-release downloads; never put a GitHub token in browser code. Private releases are not public downloads.

## Configure on Windows

Open Settings in the desktop app. Enter the Tuya Cloud project client ID/secret, the region matching the device data center, the motion sensor's actual status code, and JSON lighting commands. Obtain these from the Tuya Developer Platform project and API Explorer. Commands have `deviceId`, `code`, and `value`; only the four specified lights are accepted. No command codes or lighting values have been assumed. Credentials and preferences are encrypted with Electron safeStorage in the application userData directory. Configuration changes require disarming. Never paste credentials into the Lovable chat.

Tuya signing follows https://developer.tuya.com/en/docs/iot/new-singnature?id=Kbw0q34cs2e5g . The main process polls once per second **after the prior poll finishes**, so cloud latency adds to detection time; this is not instant delivery. Network failures mark monitoring unavailable. Verify Tuya project permissions, sensor reporting, and each light's command codes on real hardware.

## Protection and restoration

The global `1 → 2 → 3 → Enter` sequence arms or disarms; successive keys must arrive within two seconds. Electron globalShortcut registers the individual keys, so these keys are intercepted system-wide while the app runs. A failed registration disables the whole sequence. This is a convenience trigger, not identity verification.

Motion after the configured grace period creates black, borderless topmost fullscreen windows on every display (including hot-plugged displays). Windows receives an explicit media pause command and LockWorkStation via PowerShell/user32. Windows owns the secure lock screen; the app never bypasses it. On Windows unlock-screen (after OS authentication), covers close, previous lighting states are restored where available, and the system stays armed after the grace period. Disarming does not unlock Windows; covers and lighting restoration wait for Windows authentication. Media is not resumed automatically, because not every player supports reliable state inspection. Voice announcements are not implemented.

## Verification still required

The sandbox cannot run Windows workstation APIs, Electron global shortcuts on the user's desktop, multi-monitor coverage, actual Tuya devices, or a Windows NSIS installer. Validate all of these on a Windows computer before relying on this app. Installers are unsigned and can trigger Windows SmartScreen warnings. This is not a hardened security boundary: killing the application removes its covers, while Windows' own lock remains the security boundary.
