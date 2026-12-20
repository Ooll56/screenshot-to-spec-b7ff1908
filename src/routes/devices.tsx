import { createFileRoute } from '@tanstack/react-router';
import { DevicesPage, pageHead } from '@/components/system-panel';
export const Route = createFileRoute('/devices')({
  head: () => pageHead('Devices', 'View the five configured Tuya devices and their real connection status.'),
  component: DevicesPage,
});
