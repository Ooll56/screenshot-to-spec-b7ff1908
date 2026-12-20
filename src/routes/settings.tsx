import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage, pageHead } from '@/components/system-panel';
export const Route = createFileRoute('/settings')({
  head: () => pageHead('Settings', 'Configure System Armed preferences and secure desktop Tuya credentials.'),
  component: SettingsPage,
});
