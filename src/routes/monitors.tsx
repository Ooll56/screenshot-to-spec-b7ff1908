import { createFileRoute } from '@tanstack/react-router';
import { MonitorsPage, pageHead } from '@/components/system-panel';
export const Route = createFileRoute('/monitors')({
  head: () => pageHead('Monitors', 'Review desktop displays and multi-monitor privacy protection.'),
  component: MonitorsPage,
});
