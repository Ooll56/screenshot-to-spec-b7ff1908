import { createFileRoute } from '@tanstack/react-router';
import { DownloadPage, pageHead } from '@/components/system-panel';
import { releaseOptions } from '@/lib/releases';
export const Route = createFileRoute('/download')({
  head: () => pageHead('Download for Windows', 'Find the latest System Armed Windows installer release.'),
  loader: ({ context }) => context.queryClient.ensureQueryData(releaseOptions),
  component: DownloadPage,
});
