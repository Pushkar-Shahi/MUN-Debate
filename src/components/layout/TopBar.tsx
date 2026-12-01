// ============================================================
// TopBar Component
// ============================================================

import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, Plus, Sun, Moon, LogOut, User, ChevronDown, Database,
} from 'lucide-react';
import { useNotifications, useMarkNotificationRead } from '../../hooks';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { formatRelative, initials } from '../../utils';

interface TopBarProps {
  onAddEvent: () => void;
}

export function TopBar({ onAddEvent }: TopBarProps) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const { data: notifData } = useNotifications();
  const markRead = useMarkNotificationRead();
  const notifRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const unreadCount = notifData?.unreadCount ?? 0;
  const notifications = notifData?.data ?? [];

  const handleLogout = () => {
    setShowUserMenu(false);
    logout();
    navigate('/login');
  };

  return (
    <header className="topbar">
      <div className="topbar-actions">
        <button
          className="btn btn-ghost btn-icon"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          id="theme-toggle-btn"
          aria-label="Toggle theme mode"
        >
          {theme === 'dark' ? <Sun size={19} color="#f59e0b" /> : <Moon size={19} color="#6366f1" />}
        </button>

        {user?.role === 'admin' && (
          <button className="btn btn-primary btn-sm topbar-add-btn" onClick={onAddEvent} id="add-event-btn">
            <Plus size={16} /> <span className="topbar-add-label">Add Event</span>
          </button>
        )}

        <div ref={notifRef} style={{ position: 'relative' }}>
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => setShowNotifications(!showNotifications)}
            style={{ position: 'relative' }}
            id="notifications-btn"
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            aria-expanded={showNotifications}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
            )}
          </button>

          {showNotifications && (
            <div className="topbar-dropdown topbar-notifications-dropdown">
              <div className="topbar-dropdown-header">
                <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Notifications</span>
                {unreadCount > 0 && (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => markRead.mutate('all')}
                    style={{ fontSize: '0.75rem' }}
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                {notifications.length === 0 ? (
                  <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--color-text-tertiary)', fontSize: '0.85rem' }}>
                    No notifications yet
                  </div>
                ) : (
                  notifications.slice(0, 20).map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '12px 18px',
                        borderBottom: '1px solid var(--color-border-primary)',
                        cursor: 'pointer',
                        background: n.is_read ? 'transparent' : 'var(--color-accent-soft)',
                      }}
                      onClick={() => {
                        if (!n.is_read) markRead.mutate(n.id);
                        if (n.event_id) navigate(`/events/${n.event_id}`);
                        setShowNotifications(false);
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.8rem', marginBottom: '4px', color: 'var(--color-text-primary)' }}>
                        {n.title}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                        {n.message}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--color-text-tertiary)', marginTop: '4px' }}>
                        {formatRelative(n.created_at)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar & Menu */}
        <div ref={userMenuRef} style={{ position: 'relative' }}>
          <button
            className="topbar-user-btn"
            onClick={() => setShowUserMenu(!showUserMenu)}
            id="user-menu-btn"
            aria-label="Your account"
            aria-expanded={showUserMenu}
          >
            <div className="topbar-user-avatar">{initials(user?.name)}</div>
            <ChevronDown size={14} className="topbar-user-chevron" />
          </button>

          {showUserMenu && (
            <div className="topbar-dropdown topbar-user-dropdown">
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border-primary)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--color-text-primary)' }}>
                  {user?.name || 'User'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)', marginTop: '2px' }}>
                  {user?.email || ''}
                </div>
              </div>
              <div style={{ padding: '6px' }}>
                <button
                  className="topbar-menu-item"
                  onClick={() => { setShowUserMenu(false); navigate('/settings'); }}
                >
                  <User size={15} /> Profile & Settings
                </button>
                {user?.role === 'admin' && (
                  <button
                    className="topbar-menu-item"
                    onClick={() => { setShowUserMenu(false); navigate('/sources'); }}
                  >
                    <Database size={15} /> Sources
                  </button>
                )}
                <button
                  className="topbar-menu-item topbar-menu-item-danger"
                  onClick={handleLogout}
                >
                  <LogOut size={15} /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
