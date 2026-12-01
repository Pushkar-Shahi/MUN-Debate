// One event: its deadline and facts, your progress, and the way to register.

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, CalendarPlus, ExternalLink, Plus } from 'lucide-react';
import { useDeleteSavedEvent, useEvent, useSaveEvent, useUpdateSavedEvent } from '../hooks';
import { Pill } from '../components/events/parts';
import { downloadICS } from '../services/api';
import { CATEGORY_LABELS } from '../types';
import type { EventRecord, TrackingStatus } from '../types';
import { STAGES, deadlineState, eventLink, parseChecklist, placeOf, stageOf } from '../utils/events';
import { formatCurrency, formatDate } from '../utils';

const MODE = { online: 'Online', offline: 'In person', hybrid: 'Hybrid', unknown: null };

function facts(event: EventRecord): [string, string | null][] {
  const start = event.event_start_at && formatDate(event.event_start_at);
  const end = event.event_end_at && formatDate(event.event_end_at);
  const place = [placeOf(event), event.mode === 'online' ? null : MODE[event.mode]].filter(Boolean).join(', ');
  const fee = event.fee_status === 'free' ? 'Free'
    : event.fee_amount ? formatCurrency(event.fee_amount, event.fee_currency)
    : event.fee_status === 'paid' ? 'Paid'
    : event.fee_status === 'scholarship_available' ? 'Scholarship available' : null;
  const team = event.max_team_size ? `Up to ${event.max_team_size}`
    : event.participation_type === 'unknown' ? null
    : { individual: 'Individual', team: 'Team', both: 'Individual or team' }[event.participation_type];
  return [
    ['Event dates', start && end && end !== start ? `${start} – ${end}` : start],
    ['Where', place || null],
    ['Fee', fee],
    ['Team', team],
  ];
}

export function EventPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: event, isLoading, error } = useEvent(id);
  const save = useSaveEvent();
  const update = useUpdateSavedEvent();
  const remove = useDeleteSavedEvent();
  const [notes, setNotes] = useState<string | null>(null);
  const [newItem, setNewItem] = useState('');

  if (isLoading) return <div className="page event-page"><p className="muted">Loading event…</p></div>;
  if (!event) {
    return (
      <div className="page event-page">
        <div className="panel empty" role="alert">
          <h1 className="heading">Event not available</h1>
          <p className="muted">{error ? error.message : 'It may have been removed.'}</p>
          <Link className="btn btn-primary btn-lg" to="/events">Browse events</Link>
        </div>
      </div>
    );
  }

  const saved = event.savedDetails;
  const stage = saved ? stageOf(saved.status) : null;
  const state = deadlineState(event);
  const link = eventLink(event);
  const checklist = parseChecklist(saved?.preparation_checklist);

  const setStatus = (status: TrackingStatus) =>
    saved ? update.mutate({ id: saved.id, data: { status } }) : save.mutate({ eventId: event.id, status });
  const setChecklist = (list: typeof checklist) =>
    saved && update.mutate({ id: saved.id, data: { preparation_checklist: JSON.stringify(list) } });

  const details: [string, string | null | undefined][] = [
    ['Venue', event.location_name],
    ['Who can join', event.eligibility_text],
    ['Committees', event.committees?.join(', ')],
    ['Topics', event.topics?.join(', ')],
    ['Awards', event.awards],
    ['Contact', event.contact_info],
  ];

  return (
    <div className="page event-page">
      <div className="page-head">
        <button type="button" className="icon-btn" aria-label="Back" onClick={() => navigate(-1)}><ArrowLeft size={20} aria-hidden="true" /></button>
        <button
          type="button"
          className={`btn btn-touch ${saved ? 'btn-primary' : 'btn-secondary'}`}
          aria-pressed={!!saved}
          disabled={save.isPending || remove.isPending}
          onClick={() => (saved ? remove.mutate(saved.id) : save.mutate({ eventId: event.id }))}
        >
          <Bookmark size={18} aria-hidden="true" /> {saved ? 'Saved' : 'Save'}
        </button>
      </div>

      <header className="stack">
        <Pill tone="category">{CATEGORY_LABELS[event.primary_category] || event.primary_category}</Pill>
        <h1 className="title" style={{ overflowWrap: 'anywhere' }}>{event.title}</h1>
        {event.organizer && <span className="muted">Hosted by {event.organizer}</span>}
      </header>

      <section aria-label="Registration deadline" className={`panel deadline-box ${state.tone === 'urgent' || state.tone === 'soon' ? 'urgent' : ''}`}>
        <div className="stack" style={{ gap: 4 }}>
          <span className="muted">{state.tone === 'closed' ? 'Registration' : state.text}</span>
          <strong>{event.registration_deadline ? formatDate(event.registration_deadline) : 'Check the organiser’s page'}</strong>
        </div>
        <span className={`event-row-days text-${state.tone}`}>{state.short}</span>
      </section>

      <dl className="facts">
        {facts(event).map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd className={value ? '' : 'unknown'}>{value || 'Not stated'}</dd></div>
        ))}
      </dl>

      <section className="section">
        <h2 className="heading">Where are you?</h2>
        <div className="stages segmented" role="group" aria-label="Your progress" style={{ gridAutoFlow: 'row' }}>
          {STAGES.map(option => (
            <button key={option.id} type="button" className={stage === option.id ? 'active' : ''} aria-pressed={stage === option.id} onClick={() => setStatus(option.status)}>
              {option.label}
            </button>
          ))}
        </div>
        {saved && stage === 'done' && (
          <div className="checklist">
            <label>
              <input type="checkbox" checked={saved.status === 'won_award'} onChange={e => setStatus(e.target.checked ? 'won_award' : 'participated')} />
              <span>I won an award</span>
            </label>
          </div>
        )}
      </section>

      {saved && (
        <>
          <section className="panel checklist">
            <h2 className="heading">Before you apply</h2>
            {checklist.map((item, index) => (
              <label key={`${index}-${item.text}`} className={item.done ? 'done' : ''}>
                <input type="checkbox" checked={item.done} onChange={() => setChecklist(checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c)))} />
                <span>{item.text}</span>
              </label>
            ))}
            <form
              className="row"
              style={{ flexWrap: 'nowrap' }}
              onSubmit={e => {
                e.preventDefault();
                if (!newItem.trim()) return;
                setChecklist([...checklist, { text: newItem.trim(), done: false }]);
                setNewItem('');
              }}
            >
              <label htmlFor="new-step" className="visually-hidden">New step</label>
              <input id="new-step" className="form-input" style={{ flex: 1, minWidth: 0 }} placeholder="Add a step" value={newItem} onChange={e => setNewItem(e.target.value)} />
              <button type="submit" className="icon-btn" aria-label="Add step"><Plus size={20} aria-hidden="true" /></button>
            </form>
          </section>

          <section className="panel">
            <label htmlFor="notes" className="heading">Your notes</label>
            <textarea id="notes" className="form-textarea" rows={4} value={notes ?? saved.personal_notes ?? ''} onChange={e => setNotes(e.target.value)} />
            {notes !== null && notes !== (saved.personal_notes ?? '') && (
              <button
                type="button"
                className="btn btn-primary btn-touch"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => update.mutate({ id: saved.id, data: { personal_notes: notes } }, { onSuccess: () => setNotes(null) })}
              >
                Save notes
              </button>
            )}
          </section>
        </>
      )}

      {(event.description || details.some(([, value]) => value)) && (
        <section className="panel">
          <h2 className="heading">About</h2>
          {event.description && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{event.description}</p>}
          {details.filter(([, value]) => value).map(([label, value]) => (
            <p key={label} style={{ overflowWrap: 'anywhere' }}><span className="muted">{label}: </span>{value}</p>
          ))}
        </section>
      )}

      <p className="muted">Always confirm dates on the organiser’s page.</p>

      <div className="action-bar">
        {link ? (
          <a className="btn btn-primary btn-lg" href={link.url} target="_blank" rel="noopener noreferrer">{link.label} <ExternalLink size={17} aria-hidden="true" /></a>
        ) : (
          <button type="button" className="btn btn-secondary btn-lg" disabled>No organiser link</button>
        )}
        {(event.registration_deadline || event.event_start_at) && (
          <button type="button" className="btn btn-secondary btn-lg" onClick={() => downloadICS(event.id)}>
            <CalendarPlus size={17} aria-hidden="true" /> <span className="action-text">Add to calendar</span>
          </button>
        )}
      </div>
    </div>
  );
}
