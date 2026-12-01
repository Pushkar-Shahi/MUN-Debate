// Explore: the whole directory, with filters kept in the address bar.

import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileSpreadsheet, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEvents } from '../hooks';
import { EventCard } from '../components/events/parts';
import { downloadCSV, downloadICS } from '../services/api';
import { CATEGORY_LABELS, LOCATION_PRESETS } from '../types';
import type { EventCategory, EventFilters, EventMode } from '../types';

const CHIPS = [
  { label: 'All', value: '' },
  { label: 'Model UN', value: 'mun' },
  { label: 'Debate', value: 'parliamentary_debate,bp_debate,ap_debate,world_schools_debate,public_forum_debate,ld_debate,policy_debate,online_debate_tournament' },
  { label: 'Moot court', value: 'moot_court,legal_debate' },
  { label: 'Workshops', value: 'workshop,bootcamp' },
];

type Change = (changes: Record<string, string>) => void;

function Filters({ params, change }: { params: URLSearchParams; change: Change }) {
  const field = (name: string, label: string, options: [string, string][], fallback = '') => (
    <label>
      {label}
      <select className="form-select" value={params.get(name) ?? fallback} onChange={e => change({ [name]: e.target.value })}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
  const category = params.get('category') ?? '';

  return (
    <>
      {field('scope', 'Show', [['', 'Open now'], ['closing_soon', 'Closing this week'], ['archived', 'Past events']])}
      <label>
        Type
        <select className="form-select" value={category.includes(',') ? 'group' : category} onChange={e => change({ category: e.target.value })}>
          <option value="">All types</option>
          {category.includes(',') && <option value="group">{CHIPS.find(chip => chip.value === category)?.label ?? 'Several types'}</option>}
          {Object.entries(CATEGORY_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      {field('mode', 'How', [['', 'Any'], ['online', 'Online'], ['offline', 'In person'], ['hybrid', 'Hybrid']])}
      {field('city', 'City', [['', 'Anywhere'], ...LOCATION_PRESETS.map(p => [p.value, p.label] as [string, string])])}
      {field('within', 'Closing within', [['', 'Any time'], ['1', '24 hours'], ['3', '3 days'], ['7', '7 days'], ['14', '14 days'], ['30', '30 days']])}
      {field('sort', 'Sort by', [['', 'Deadline'], ['event_start_at', 'Event date'], ['title', 'Title'], ['created_at', 'Recently added']])}
      <label className="check">
        <input type="checkbox" checked={params.get('free') === '1'} onChange={e => change({ free: e.target.checked ? '1' : '' })} />
        Free to register
      </label>
      <div className="row">
        <button type="button" className="btn btn-secondary btn-sm btn-touch" onClick={() => downloadCSV('events')}><FileSpreadsheet size={15} aria-hidden="true" /> CSV</button>
        <button type="button" className="btn btn-secondary btn-sm btn-touch" onClick={() => downloadICS()}><Download size={15} aria-hidden="true" /> Calendar</button>
      </div>
    </>
  );
}

export function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get('search') ?? '');
  const [sheetOpen, setSheetOpen] = useState(false);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Every change except paging goes back to the first page
  const change: Change = changes => {
    setParams(current => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!('page' in changes)) next.delete('page');
      return next;
    }, { replace: true });
  };

  const list = (name: string) => params.get(name)?.split(',').filter(Boolean);
  const scope = (params.get('scope') || 'active') as NonNullable<EventFilters['scope']>;
  const filters: EventFilters = {
    search: params.get('search') || undefined,
    categories: list('category') as EventCategory[] | undefined,
    mode: list('mode') as EventMode[] | undefined,
    locations: list('city'),
    scope,
    feeStatus: params.get('free') === '1' ? ['free'] : undefined,
    closingWithin: Number(params.get('within')) || undefined,
    sortBy: params.get('sort') || 'registration_deadline',
    sortOrder: scope === 'archived' || params.get('sort') === 'created_at' ? 'desc' : 'asc',
    page: Number(params.get('page')) || 1,
    limit: 12,
  };
  const { data: response, isLoading, error } = useEvents(filters);
  const events = response?.data ?? [];
  const total = response?.total ?? 0;
  const page = filters.page!;
  const pages = response?.totalPages ?? 1;
  const applied = ['scope', 'mode', 'city', 'within', 'sort', 'free'].filter(key => params.get(key)).length;

  const reset = () => {
    setText('');
    setParams({}, { replace: true });
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="title">Explore</h1>
        <div className="row" style={{ flex: '1 1 280px', maxWidth: 520, flexWrap: 'nowrap' }}>
          <div className="search" style={{ flex: 1 }} role="search">
            <Search size={18} aria-hidden="true" />
            <label htmlFor="explore-search" className="visually-hidden">Search events</label>
            <input
              id="explore-search"
              type="search"
              placeholder="Search events or cities"
              value={text}
              onChange={e => {
                const value = e.target.value;
                setText(value);
                clearTimeout(typing.current);
                typing.current = setTimeout(() => change({ search: value.trim() }), 350);
              }}
            />
          </div>
          <button type="button" className={`icon-btn filters-button ${applied ? 'on' : ''}`} style={{ width: 48, height: 48 }} aria-label={applied ? `Filters, ${applied} applied` : 'Filters'} onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="chips" role="group" aria-label="Type of event">
        {CHIPS.map(chip => {
          const active = (params.get('category') ?? '') === chip.value;
          return (
            <button key={chip.label} type="button" className={`chip ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => change({ category: chip.value })}>
              {chip.label}
            </button>
          );
        })}
      </div>

      <div className="explore">
        <aside className="panel filters filters-side" aria-label="Filters">
          <Filters params={params} change={change} />
        </aside>

        <div className="section" style={{ gap: 14 }}>
          <span className="muted" aria-live="polite">
            {isLoading ? 'Loading events…' : `${total} ${total === 1 ? 'event' : 'events'}`}
          </span>
          {error && <p className="panel" role="alert">Could not load events: {error.message}</p>}
          {!isLoading && !error && events.length === 0 && (
            <div className="panel panel-dashed empty">
              <h2 className="heading">No events match</h2>
              <p className="muted">Try fewer filters or a different search.</p>
              <button type="button" className="btn btn-secondary btn-lg" onClick={reset}>Reset filters</button>
            </div>
          )}
          <div className="card-grid">
            {events.map(event => <EventCard key={event.id} event={event} />)}
          </div>
          {pages > 1 && (
            <nav className="pager" aria-label="Pages">
              <button type="button" className="btn btn-secondary btn-sm btn-touch" disabled={page <= 1} onClick={() => change({ page: String(page - 1) })}>Previous</button>
              <span className="muted">Page {page} of {pages}</span>
              <button type="button" className="btn btn-secondary btn-sm btn-touch" disabled={page >= pages} onClick={() => change({ page: String(page + 1) })}>Next</button>
            </nav>
          )}
        </div>
      </div>

      {sheetOpen && (
        <div className="sheet-backdrop" onClick={e => e.target === e.currentTarget && setSheetOpen(false)}>
          <div className="sheet filters" role="dialog" aria-modal="true" aria-label="Filters" onKeyDown={e => e.key === 'Escape' && setSheetOpen(false)}>
            <div className="section-head">
              <h2 className="heading">Filters</h2>
              <button type="button" className="icon-btn" aria-label="Close filters" autoFocus onClick={() => setSheetOpen(false)}><X size={20} aria-hidden="true" /></button>
            </div>
            <Filters params={params} change={change} />
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => setSheetOpen(false)}>Show {total} {total === 1 ? 'result' : 'results'}</button>
            {applied > 0 && <button type="button" className="btn btn-ghost btn-touch btn-block" onClick={reset}>Reset filters</button>}
          </div>
        </div>
      )}
    </div>
  );
}
