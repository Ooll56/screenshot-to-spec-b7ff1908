# System Armed desktop

The hosted app is a session-only browser demo. The separate Electron renderer shares the seven supplied pages and receives real status through a sandboxed preload API. A loopback HTTP server serves only bundled renderer files; IPC rejects any other window or frame. Node integration is disabled and navigation/popups are denied.

## Build and release

Run `bun install`, then `bun run desktop:build`. On Windows install the packaging tools with `cd electron && bun install`, then run `bunx electron-builder --win nsis --x64 --publish never`. No Tuya secrets are needed at build time. GitHub Actions does the same on `windows-latest`; a `v1.0.0`-style tag attaches an installer to a GitHub release, and manual runs create a downloadable workflow artifact. The workflow must be in a connected repository. Set `src/lib/release-config.ts` to the public owner/repository slug to enable latest-release downloads; never put a GitHub token in browser code. Private releases are not public downloads.

## Configure on Windows

Open Settings in the updated desktop app. Enter the Tuya Cloud project client ID/secret, the region matching the data center, and the motion status code. Obtain these from the Tuya Developer Platform project and API Explorer. Never paste credentials into chat.
Check these details carefully and confirm before saving: the first successful encrypted save permanently locks all four connection fields, even if Tuya subsequently rejects the connection. Existing saved connections are also locked. There is no in-app edit or delete operation; unreadable saved configuration is never overwritten. The lock persists across restarts but cannot prevent someone from manually deleting app files outside the app.

Use Devices to add or edit device IDs, names, types and motion actions, or delete devices. Sensor actions are monitoring or no action; lights/sockets support on/off; RGB supports solid red and blinking red. Normal lights default to off, RGB to blinking red. Save a device before reading its writable functions/status codes or testing the saved action. Device tests require explicit confirmation and temporarily change real hardware, then attempt restoration. Disarm and unlock before editing; arming/configuration changes are blocked during a test.

The desktop discovers each device's writable instruction set from Tuya before constructing commands. RGB sends power on, work_mode colour and red HSV using the advertised colour_data or colour_data_v2 scale. Unsupported codes and missing prior states produce a named device error, never silent success. Cloud blinking toggles power every two seconds after the previous request completes, so latency slows it; it is not a local hardware strobe. Disarming stops blinking immediately but restoration still waits for Windows unlock. Failures on one device do not block other lights.

Credentials, device registry and preferences are encrypted with Electron safeStorage in userData. Existing credentials remain compatible; a missing registry uses the original five devices with the new defaults. Legacy JSON lighting configuration is retained for file compatibility but replaced by device-specific actions. Browser edits remain session-only and never issue real commands.

This project cannot remotely patch an already installed Electron binary. These native/API changes require an updated Windows installer once; no source ZIP is needed. Changing devices later is done inside the updated app without rebuilding or downloading another ZIP. There is no automatic updater in the existing app.

Tuya signing follows https://developer.tuya.com/en/docs/iot/new-singnature?id=Kbw0q34cs2e5g . The main process polls once per second **after the prior poll finishes**, so cloud latency adds to detection time; this is not instant delivery. Network failures mark monitoring unavailable. Verify Tuya project permissions, sensor reporting, and each light's command codes on real hardware.

## Protection and restoration

The global `1 → 2 → 3 → Enter` sequence arms or disarms; successive keys must arrive within two seconds. Electron globalShortcut registers the individual keys, so these keys are intercepted system-wide while the app runs. A failed registration disables the whole sequence. This is a convenience trigger, not identity verification.

Motion after the configured grace period creates black, borderless topmost fullscreen windows on every display (including hot-plugged displays). Windows receives an explicit media pause command and LockWorkStation via PowerShell/user32. Windows owns the secure lock screen; the app never bypasses it. On Windows unlock-screen (after OS authentication), covers close, previous lighting states are restored where available, and the system stays armed after the grace period. Disarming does not unlock Windows; covers and lighting restoration wait for Windows authentication. Media is not resumed automatically, because not every player supports reliable state inspection. Voice announcements are not implemented.

## Verification still required

The sandbox cannot run Windows workstation APIs, Electron global shortcuts on the user's desktop, multi-monitor coverage, actual Tuya devices, or a Windows NSIS installer. Validate all of these on a Windows computer before relying on this app. Installers are unsigned and can trigger Windows SmartScreen warnings. This is not a hardened security boundary: killing the application removes its covers, while Windows' own lock remains the security boundary.
