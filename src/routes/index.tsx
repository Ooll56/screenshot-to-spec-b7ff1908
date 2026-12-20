import { createFileRoute } from '@tanstack/react-router';
import { Dashboard, pageHead } from '@/components/system-panel';
export const Route = createFileRoute('/')({
  head: () => pageHead('Dashboard', 'Monitor your System Armed workspace, security state, and configured devices.'),
  component: Dashboard,
});
