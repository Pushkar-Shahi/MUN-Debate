// Deadlines: a list grouped by how soon, or a month to look through.

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addMonths, endOfMonth, format, isValid, parseISO, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useCalendarEvents, useEvents } from '../hooks';
import { EventRow, MonthGrid } from '../components/events/parts';
import { downloadICS } from '../services/api';
import { eventsOn, groupDeadlines } from '../utils/events';

export function DeadlinesPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'month' ? 'month' : 'list';
  const [selected, setSelected] = useState(() => {
    const asked = parseISO(params.get('date') ?? '');
    return isValid(asked) ? asked : new Date();
  });
  const list = useEvents({ scope: 'active', sortBy: 'registration_deadline', sortOrder: 'asc', limit: 100 });
  const calendar = useCalendarEvents(startOfMonth(selected).toISOString(), endOfMonth(selected).toISOString());
  const groups = groupDeadlines(list.data?.data ?? []);
  const day = eventsOn(calendar.data ?? [], selected);
  const error = view === 'list' ? list.error : calendar.error;

  const show = (next: 'list' | 'month') => setParams(next === 'month' ? { view: 'month' } : {}, { replace: true });

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="title">Deadlines</h1>
        <div className="row">
          <div className="segmented" role="group" aria-label="View">
            <button type="button" className={view === 'list' ? 'active' : ''} aria-pressed={view === 'list'} onClick={() => show('list')}>List</button>
            <button type="button" className={view === 'month' ? 'active' : ''} aria-pressed={view === 'month'} onClick={() => show('month')}>Month</button>
          </div>
          <button type="button" className="btn btn-secondary btn-touch" onClick={() => downloadICS()}>
            <Download size={16} aria-hidden="true" /> Add to calendar
          </button>
        </div>
      </header>

      {error && <p className="panel" role="alert">Could not load events: {error.message}</p>}

      {view === 'list' ? (
        <div className="deadline-groups">
          {list.isLoading && <p className="muted">Loading deadlines…</p>}
          {!list.isLoading && !list.error && groups.length === 0 && (
            <div className="panel panel-dashed empty"><h2 className="heading">Nothing coming up</h2><p className="muted">Open events will appear here.</p></div>
          )}
          {groups.map(group => (
            <section key={group.title} className="section">
              <h2 className={`heading ${group.title === 'This week' ? 'text-soon' : ''}`}>{group.title}</h2>
              {group.events.map(event => <EventRow key={event.id} event={event} />)}
            </section>
          ))}
        </div>
      ) : (
        <div className="stack month" style={{ gap: 16 }}>
          <section className="panel" aria-label={format(selected, 'MMMM yyyy')}>
            <div className="month-head">
              <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setSelected(addMonths(selected, -1))}><ChevronLeft size={20} aria-hidden="true" /></button>
              <h2 className="heading" aria-live="polite">{format(selected, 'MMMM yyyy')}</h2>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <button type="button" className="btn btn-ghost btn-touch" onClick={() => setSelected(new Date())}>Today</button>
                <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setSelected(addMonths(selected, 1))}><ChevronRight size={20} aria-hidden="true" /></button>
              </div>
            </div>
            <MonthGrid year={selected.getFullYear()} month={selected.getMonth()} events={calendar.data ?? []} selected={selected} onSelect={setSelected} />
            <p className="muted"><span className="text-soon">●</span> registration closes · <span style={{ color: 'var(--color-text-accent)' }}>●</span> event day</p>
          </section>

          <section className="section">
            <h2 className="heading">{format(selected, 'EEEE, d MMMM')}</h2>
            {day.closing.length === 0 && day.running.length === 0 && <p className="muted">Nothing on this day.</p>}
            {day.closing.length > 0 && <span className="muted">Registration closes</span>}
            {day.closing.map(event => <EventRow key={event.id} event={event} />)}
            {day.running.length > 0 && <span className="muted">Event day</span>}
            {day.running.map(event => <EventRow key={event.id} event={event} />)}
          </section>
        </div>
      )}
    </div>
  );
}
