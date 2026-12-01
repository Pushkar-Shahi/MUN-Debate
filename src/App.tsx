// ============================================================
// MUN & Debate Central — Root Application Component
// ============================================================

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MutationCache, QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { EventPage } from './pages/EventPage';
import { DeadlinesPage } from './pages/DeadlinesPage';
import { MyEventsPage } from './pages/MyEventsPage';
import { SourcesPage } from './pages/SourcesPage';
import { SettingsPage } from './pages/SettingsPage';
import { useEffect, useRef } from 'react';

// Configure QueryClient
const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    // shortcut: a browser alert for failed saves; use a toast once the app has one.
    onError: (error, _variables, _context, mutation) => {
      if (!mutation.meta?.handlesError) window.alert(error.message);
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// Protected route wrapper
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-bg-primary)',
      }}>
        <div className="login-spinner" style={{ width: 32, height: 32 }} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

// Clear react-query cache when user logs out so stale data isn't shown
function AuthCacheClearer() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const prevUserId = useRef<string | null>(null);

  useEffect(() => {
    const currentId = user?.id ?? null;
    // If user changed (including from a user to null = logout, or from one user to another)
    if (prevUserId.current !== null && prevUserId.current !== currentId) {
      qc.clear(); // clear all cached queries so new user gets fresh data
    }
    prevUserId.current = currentId;
  }, [user?.id, qc]);

  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthCacheClearer />
            <Routes>
              {/* Public Route */}
              <Route path="/login" element={<LoginPage />} />

              {/* Protected Routes */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<HomePage />} />
                <Route path="/events" element={<ExplorePage />} />
                <Route path="/events/:id" element={<EventPage />} />
                <Route path="/deadlines" element={<DeadlinesPage />} />
                <Route path="/my-events" element={<MyEventsPage />} />
                {/* Addresses from before the redesign, still in bookmarks and home-screen shortcuts */}
                <Route path="/closing-soon" element={<Navigate to="/deadlines" replace />} />
                <Route path="/calendar" element={<Navigate to="/deadlines?view=month" replace />} />
                <Route path="/saved" element={<Navigate to="/my-events" replace />} />
                <Route path="/applications" element={<Navigate to="/my-events" replace />} />
                <Route path="/completed" element={<Navigate to="/my-events?stage=done" replace />} />
                <Route path="/sources" element={<SourcesPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
