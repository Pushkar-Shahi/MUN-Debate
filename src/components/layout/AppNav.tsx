// One navigation for every screen size: sidebar, side rail or bottom bar (see app.css).

import { Link, NavLink } from 'react-router-dom';
import { Bookmark, Calendar, Home, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { initials } from '../../utils';

const LINKS = [
  { to: '/', icon: Home, label: 'Home' },
  { to: '/events', icon: Search, label: 'Explore' },
  { to: '/deadlines', icon: Calendar, label: 'Deadlines' },
  { to: '/my-events', icon: Bookmark, label: 'My events' },
];

export function AppNav() {
  const { user } = useAuth();

  return (
    <nav className="nav" aria-label="Main">
      <Link to="/" className="nav-brand">
        <span className="nav-logo" aria-hidden="true">MD</span>
        <span className="nav-brand-name">MUN &amp; Debate</span>
      </Link>
      <div className="nav-links">
        {LINKS.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === '/'} className="nav-link">
            <Icon size={21} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </div>
      {user && (
        <Link to="/settings" className="nav-me">
          <span className="topbar-user-avatar" aria-hidden="true">{initials(user.name)}</span>
          <span className="nav-me-text">
            {user.name}
            <span>{user.role === 'admin' ? 'Administrator' : 'Student'}</span>
          </span>
        </Link>
      )}
    </nav>
  );
}
