import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { queryClient } from '@/api/query-client';
import { IdentityProvider } from '@/auth/identity';
import { SessionProvider } from '@/auth/session';
import { Layout } from '@/components/Layout';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { ToastProvider } from '@/components/Toast';
import { EventDetailPage } from '@/pages/EventDetail';
import { EventEditPage, EventNewPage } from '@/pages/EventEdit';
import { ExplorePage } from '@/pages/Explore';
import { HomePage } from '@/pages/Home';
import { MoneyPage } from '@/pages/Money';
import { NotFoundPage } from '@/pages/NotFound';
import { ProfilePage } from '@/pages/Profile';
import { RosterPage } from '@/pages/Roster';
import { SettlePage } from '@/pages/Settle';
import { SharePage } from '@/pages/Share';
import { SignInPage } from '@/pages/SignIn';

/**
 * No route demands a login: the nickname is the identity (guest accounts), sign-in only attaches or
 * recovers an account. Pages that need a user call useEnsureIdentity() right before the action, and
 * host-only pages send non-hosts back to the session page.
 */
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <ToastProvider>
          <ConfirmProvider>
          <BrowserRouter>
            <IdentityProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<HomePage />} />
                  <Route path="sign-in" element={<SignInPage />} />
                  <Route path="explore" element={<ExplorePage />} />
                  <Route path="events/new" element={<EventNewPage />} />
                  <Route path="e/:id" element={<EventDetailPage />} />
                  <Route path="e/:id/edit" element={<EventEditPage />} />
                  <Route path="e/:id/roster" element={<RosterPage />} />
                  <Route path="e/:id/settle" element={<SettlePage />} />
                  <Route path="e/:id/share" element={<SharePage />} />
                  <Route path="money" element={<MoneyPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </IdentityProvider>
          </BrowserRouter>
          </ConfirmProvider>
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
