// ============================================================
// Main Application Layout Component
// ============================================================

import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppNav } from './AppNav';
import { TopBar } from './TopBar';
import { AddEventModal } from '../events/AddEventModal';
import { PwaInstallPrompt } from '../common/PwaInstallPrompt';

export function AppLayout() {
  const [addModalOpen, setAddModalOpen] = useState(false);

  return (
    <div className="shell">
      <AppNav />

      <div className="shell-main">
        <TopBar onAddEvent={() => setAddModalOpen(true)} />
        <main>
          <Outlet />
        </main>
      </div>

      {/* Add Event Modal */}
      <AddEventModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
      />

      {/* PWA Install Promotion & Offline Radar */}
      <PwaInstallPrompt />
    </div>
  );
}
