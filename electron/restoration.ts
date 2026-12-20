// Windows authentication, not the shortcut, authorizes post-lock restoration.
export function canRestoreDesktop(windowsLocked: boolean) { return !windowsLocked; }
