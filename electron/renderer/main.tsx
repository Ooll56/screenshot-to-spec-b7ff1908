import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, RouterProvider, Outlet } from '@tanstack/react-router';
import { SystemProvider, SystemShell, Dashboard, DevicesPage, MonitorsPage, HistoryPage, SettingsPage, TestingPage, DownloadPage } from '../../src/components/system-panel';
import '../../src/styles.css';
import { releaseOptions } from '../../src/lib/releases';
const queryClient = new QueryClient();
const rootRoute = createRootRoute({ component: () => <QueryClientProvider client={queryClient}><SystemProvider><SystemShell><Outlet /></SystemShell></SystemProvider></QueryClientProvider> });
const routes = [
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: Dashboard }),
  createRoute({ getParentRoute: () => rootRoute, path: '/devices', component: DevicesPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/monitors', component: MonitorsPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/history', component: HistoryPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: SettingsPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/testing', component: TestingPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/download', loader: () => queryClient.ensureQueryData(releaseOptions), component: DownloadPage }),
];
const router = createRouter({ routeTree: rootRoute.addChildren(routes) });
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
