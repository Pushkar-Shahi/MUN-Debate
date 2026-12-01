// My events: everything you saved, by stage. One column at a time on phones.

import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileSpreadsheet, Trash2, Trophy } from 'lucide-react';
import { useDeleteSavedEvent, useSavedEvents, useUpdateSavedEvent } from '../hooks';
import { downloadCSV, downloadICS } from '../services/api';
import type { SavedEvent } from '../types';
import { STAGES, deadlineState, nextStage, parseChecklist, stageOf, type Stage } from '../utils/events';
import { formatDate } from '../utils';

const EMPTY: Record<Stage, string> = {
  saved: 'Save an event to start tracking it.',
  planning: 'Events you are preparing for appear here.',
  applied: 'Events you have applied to appear here.',
  confirmed: 'Confirmed places appear here.',
  done: 'Events you attend land here.',
};

function StatusLine({ item }: { item: SavedEvent }) {
  const stage = stageOf(item.status);
  if (stage === 'done') {
    if (item.status === 'won_award') {
      return <span className="pill pill-soon"><Trophy size={13} aria-hidden="true" style={{ marginRight: 5 }} />Award won{item.award_details ? `: ${item.award_details}` : ''}</span>;
    }
    return <span className="muted">{item.status === 'not_participating' ? 'Not taking part' : 'Participated'}</span>;
  }
  if (stage === 'confirmed' && item.event?.event_start_at) {
    return <span className="muted">Starts {formatDate(item.event.event_start_at)}</span>;
  }
  const state = deadlineState(item.event!);
  return <span className={`muted text-${state.tone}`}>{state.tone === 'open' ? `Closes ${formatDate(item.event!.registration_deadline)}` : state.text}</span>;
}

export function MyEventsPage() {
  const [params, setParams] = useSearchParams();
  const selected = (STAGES.find(stage => stage.id === params.get('stage'))?.id ?? 'saved') as Stage;
  const { data: saved = [], isLoading, error } = useSavedEvents();
  const update = useUpdateSavedEvent();
  const remove = useDeleteSavedEvent();
  const inStage = (stage: Stage) => saved.filter(item => item.event && stageOf(item.status) === stage);

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="title">My events</h1>
        <div className="row">
          <button type="button" className="btn btn-secondary btn-touch" onClick={() => downloadCSV('saved')}><FileSpreadsheet size={16} aria-hidden="true" /> CSV</button>
          <button type="button" className="btn btn-secondary btn-touch" onClick={() => downloadICS(undefined, true)}><Download size={16} aria-hidden="true" /> Calendar</button>
        </div>
      </header>

      {error && <p className="panel" role="alert">Could not load your events: {error.message}</p>}
      {isLoading && <p className="muted">Loading your events…</p>}

      <div className="chips board-tabs" role="group" aria-label="Stage">
        {STAGES.map(stage => (
          <button key={stage.id} type="button" className={`chip ${selected === stage.id ? 'active' : ''}`} aria-pressed={selected === stage.id} onClick={() => setParams({ stage: stage.id }, { replace: true })}>
            {stage.label} {inStage(stage.id).length}
          </button>
        ))}
      </div>

      <div className="board">
        {STAGES.map(stage => {
          const items = inStage(stage.id);
          const next = nextStage(stage.id);
          return (
            <section key={stage.id} className={`board-column ${selected === stage.id ? 'selected' : ''}`} aria-label={stage.label}>
              <h2><span>{stage.label}</span><span className="mono muted">{items.length}</span></h2>
              {!isLoading && items.length === 0 && (
                <div className="panel panel-dashed empty">
                  <p className="muted">{EMPTY[stage.id]}</p>
                  {stage.id === 'saved' && <Link className="btn btn-primary btn-touch" to="/events">Find an event</Link>}
                </div>
              )}
              {items.map(item => {
                const steps = parseChecklist(item.preparation_checklist);
                return (
                  <article key={item.id} className="board-card">
                    <Link to={`/events/${item.event_id}`}>{item.event!.title}</Link>
                    <StatusLine item={item} />
                    {steps.length > 0 && stage.id !== 'done' && <span className="muted">{steps.filter(s => s.done).length} of {steps.length} steps done</span>}
                    {item.registration_reference && <span className="muted mono">Ref: {item.registration_reference}</span>}
                    <div className="actions">
                      {next && (
                        <button type="button" className="btn btn-secondary btn-touch" disabled={update.isPending} onClick={() => update.mutate({ id: item.id, data: { status: next.status } })}>
                          Move to {next.label}
                        </button>
                      )}
                      <button type="button" className="icon-btn" aria-label={`Remove ${item.event!.title}`} disabled={remove.isPending} onClick={() => remove.mutate(item.id)} style={next ? undefined : { marginLeft: 'auto' }}>
                        <Trash2 size={18} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
