import { queryOptions } from '@tanstack/react-query';
import { releaseRepository } from './release-config';
export const releaseOptions = queryOptions({
  queryKey: ['github-release', releaseRepository], staleTime: 300000,
  queryFn: async (): Promise<{ url?: string; version?: string; message: string }> => {
    if (!/^[\w.-]+\/[\w.-]+$/.test(releaseRepository)) return { message: 'Release repository is not configured. No installer has been verified.' };
    try {
      const response = await fetch(`https://api.github.com/repos/${releaseRepository}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) return { message: 'No accessible release found. Private repositories require GitHub access.' };
      const release = await response.json() as { tag_name: string; assets: { name: string; browser_download_url: string }[] };
      const asset = release.assets.find(a => a.name.endsWith('.exe') && a.browser_download_url.startsWith(`https://github.com/${releaseRepository}/releases/download/`));
      return asset ? { url: asset.browser_download_url, version: release.tag_name, message: 'Latest published GitHub release. Unsigned installers may show a Windows publisher warning.' } : { message: 'Latest release does not contain a Windows installer.' };
    } catch { return { message: 'Could not check releases. Try again later.' }; }
  },
});
