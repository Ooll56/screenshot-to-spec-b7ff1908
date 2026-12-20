import { createFileRoute } from '@tanstack/react-router';
import { TestingPage, pageHead } from '@/components/system-panel';
export const Route = createFileRoute('/testing')({
  head: () => pageHead('Testing tools', 'Safely exercise System Armed demonstration states.'),
  component: TestingPage,
});
