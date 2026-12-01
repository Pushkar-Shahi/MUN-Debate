// Home: what closes next, what is coming up, and where your applications stand.

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Search } from 'lucide-react';
import { useEvents, useSavedEvents } from '../hooks';
import { EventRow, MonthGrid } from '../components/events/parts';
import { STAGES, deadlineState, eventLink, eventSubtitle, stageOf } from '../utils/events';
import type { EventRecord } from '../types';

const hasUpcomingDeadline = (event: EventRecord) =>
  ['urgent', 'soon', 'open', 'upcoming'].includes(deadlineState(event).tone);
const soonest = (a: EventRecord, b: EventRecord) => a.registration_deadline!.localeCompare(b.registration_deadline!);

export function HomePage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const { data: response, isLoading, error } = useEvents({
    scope: 'active', sortBy: 'registration_deadline', sortOrder: 'asc', limit: 100,
  });
  const { data: saved = [] } = useSavedEvents();
  const [today] = useState(() => new Date());

  const events = response?.data ?? [];
  const dated = events.filter(hasUpcomingDeadline).sort(soonest);
  // Your own unapplied events come first; otherwise whatever closes soonest
  const mine = saved
    .filter(item => ['saved', 'planning'].includes(stageOf(item.status)))
    .flatMap(item => (item.event && hasUpcomingDeadline(item.event) ? [item.event] : []))
    .sort(soonest);
  const next = mine[0] ?? dated[0];
  const upcoming = dated.filter(event => event.id !== next?.id).slice(0, 5);
  const undated = events.filter(event => deadlineState(event).tone === 'unknown').slice(0, 5);
  const link = next && eventLink(next);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{format(today, 'EEEE, d MMMM')}</span>
          <h1 className="title">Your deadlines</h1>
        </div>
        <form
          className="search"
          style={{ flex: '0 1 420px' }}
          role="search"
          onSubmit={e => {
            e.preventDefault();
            navigate(`/events?search=${encodeURIComponent(query.trim())}`);
          }}
        >
          <Search size={18} aria-hidden="true" />
          <label htmlFor="home-search" className="visually-hidden">Search events</label>
          <input id="home-search" type="search" placeholder="Search events or cities" value={query} onChange={e => setQuery(e.target.value)} />
        </form>
      </header>

      {error && <p className="panel" role="alert">Could not load events: {error.message}</p>}

      <div className="home-columns">
        <div className="stack" style={{ gap: 24 }}>
          {next ? (
            <section className="panel hero">
              <div className="hero-text">
                <span className="text-soon" style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                  {next.id === mine[0]?.id ? 'Your next deadline' : 'Closes soonest'} · {format(new Date(next.registration_deadline!), 'EEE, d MMM')}
                </span>
                <h2 className="hero-title">{next.title}</h2>
                <span className="muted">{eventSubtitle(next)}</span>
                <div className="row">
                  {link && <a className="btn btn-primary btn-lg" href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>}
                  <Link className="btn btn-secondary btn-lg" to={`/events/${next.id}`}>View details</Link>
                </div>
              </div>
              <span className="hero-count">{deadlineState(next).short}</span>
            </section>
          ) : (
            <section className="panel empty">
              <h2 className="heading">{isLoading ? 'Loading deadlines…' : 'No confirmed deadlines yet'}</h2>
              {!isLoading && <p className="muted">Events with a known closing date will show up here.</p>}
              <Link className="btn btn-primary btn-lg" to="/events">Browse events</Link>
            </section>
          )}

          {upcoming.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="heading">Coming up</h2><Link to="/deadlines">All deadlines</Link></div>
              {upcoming.map(event => <EventRow key={event.id} event={event} />)}
            </section>
          )}

          {upcoming.length === 0 && undated.length > 0 && (
            <section className="section">
              <div className="section-head"><h2 className="heading">Date not announced</h2><Link to="/events">All events</Link></div>
              {undated.map(event => <EventRow key={event.id} event={event} />)}
            </section>
          )}
        </div>

        <div className="stack" style={{ gap: 24 }}>
          <section className="section">
            <div className="section-head"><h2 className="heading">Your applications</h2><Link to="/my-events">Open</Link></div>
            <div className="stat-grid">
              {STAGES.slice(0, 4).map(stage => (
                <Link key={stage.id} to={`/my-events?stage=${stage.id}`} className="stat">
                  <strong>{saved.filter(item => stageOf(item.status) === stage.id).length}</strong>
                  {stage.label}
                </Link>
              ))}
            </div>
          </section>

          <section className="panel" aria-label={format(today, 'MMMM yyyy')}>
            <h2 className="heading">{format(today, 'MMMM')}</h2>
            <MonthGrid
              year={today.getFullYear()}
              month={today.getMonth()}
              events={events}
              onSelect={date => navigate(`/deadlines?view=month&date=${format(date, 'yyyy-MM-dd')}`)}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
