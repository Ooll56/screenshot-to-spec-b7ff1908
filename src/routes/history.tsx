import { createFileRoute } from '@tanstack/react-router';
import { HistoryPage, pageHead } from '@/components/system-panel';
export const Route = createFileRoute('/history')({
  head: () => pageHead('Event history', 'Review System Armed security and testing events.'),
  component: HistoryPage,
});
