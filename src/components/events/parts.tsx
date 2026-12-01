// Small pieces shared by the event screens.

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { format, isToday } from 'date-fns';
import { Bookmark, ChevronRight } from 'lucide-react';
import type { EventRecord } from '../../types';
import { deadlineState, eventSubtitle, eventsOn, monthCells, type Tone } from '../../utils/events';
import { useDeleteSavedEvent, useSaveEvent } from '../../hooks';

export const Pill = ({ tone, children }: { tone: Tone | 'category'; children: ReactNode }) => (
  <span className={`pill pill-${tone}`}>{children}</span>
);

export function DateBlock({ date }: { date: string | null }) {
  const parsed = date ? new Date(date) : null;
  if (!parsed || isNaN(parsed.getTime())) {
    return <span className="date-block tba"><small>DATE</small><strong>TBA</strong></span>;
  }
  return (
    <span className="date-block">
      <small>{format(parsed, 'MMM').toUpperCase()}</small>
      <strong>{format(parsed, 'dd')}</strong>
    </span>
  );
}

/** One line in a list of events, with how long is left. */
export function EventRow({ event }: { event: EventRecord }) {
  const state = deadlineState(event);
  const modifier = state.tone === 'urgent' ? 'urgent' : state.tone === 'unknown' ? 'dashed' : '';
  return (
    <Link to={`/events/${event.id}`} className={`event-row ${modifier}`}>
      <DateBlock date={event.registration_deadline} />
      <span className="event-row-text">
        <span className="event-row-title">{event.title}</span>
        <span className="muted">{eventSubtitle(event)}</span>
      </span>
      <span className={`event-row-days text-${state.tone}`}>{state.short}</span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

/** A card in the directory, with a bookmark button. */
export function EventCard({ event }: { event: EventRecord }) {
  const save = useSaveEvent();
  const remove = useDeleteSavedEvent();
  const state = deadlineState(event);
  const saved = !!event.saved_id;

  return (
    <article className="ecard">
      <DateBlock date={event.registration_deadline} />
      <Link to={`/events/${event.id}`} className="ecard-body">
        <span className="ecard-title">{event.title}</span>
        <span className="muted">{eventSubtitle(event)}</span>
        <Pill tone={state.tone}>{state.text}{event.fee_status === 'free' ? ' · Free' : ''}</Pill>
      </Link>
      <button
        type="button"
        className={`icon-btn ${saved ? 'on' : ''}`}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${event.title} from My events` : `Save ${event.title}`}
        disabled={save.isPending || remove.isPending}
        onClick={() => (event.saved_id ? remove.mutate(event.saved_id) : save.mutate({ eventId: event.id }))}
      >
        <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    </article>
  );
}

/** A Monday-first month with a dot for deadlines and one for events. */
export function MonthGrid({ year, month, events, selected, onSelect }: {
  year: number;
  month: number;
  events: EventRecord[];
  selected?: Date;
  onSelect: (date: Date) => void;
}) {
  return (
    <div className="month-grid">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day}>{day}</span>)}
      {monthCells(year, month).map((date, index) => {
        if (!date) return <span key={`blank-${index}`} />;
        const { closing, running } = eventsOn(events, date);
        const isSelected = !!selected && format(selected, 'yyyy-MM-dd') === format(date, 'yyyy-MM-dd');
        const label = [
          format(date, 'd MMMM'),
          closing.length > 0 && `${closing.length} closing`,
          running.length > 0 && `${running.length} running`,
        ].filter(Boolean).join(', ');
        return (
          <button
            key={date.getDate()}
            type="button"
            className={`day ${isToday(date) ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
            aria-label={label}
            aria-pressed={isSelected}
            onClick={() => onSelect(date)}
          >
            {date.getDate()}
            <span className="dots">
              {closing.length > 0 && <i className="dot-deadline" />}
              {running.length > 0 && <i className="dot-event" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
