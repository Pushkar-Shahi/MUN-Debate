// ============================================================
// Automated Discovery Engine & Crawler Pipeline
// ============================================================

export interface CrawledEvent {
  id: string;
  title: string;
  slug: string;
  organizer: string | null;
  primary_category: string;
  competition_format: string | null;
  description: string | null;
  registration_open_at: string | null;
  registration_deadline: string | null;
  event_start_at: string | null;
  event_end_at: string | null;
  event_timezone: string | null;
  location_name: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  mode: 'online' | 'offline' | 'hybrid' | 'unknown';
  eligibility_text: string | null;
  fee_amount: number | null;
  fee_currency: string | null;
  fee_status: 'free' | 'paid' | 'scholarship_available' | 'unknown';
  registration_status: string;
  registration_url: string | null;
  official_event_url: string | null;
  committees: string[];
  topics: string[];
  awards: string | null;
  certificates: boolean | null;
  beginner_friendly: boolean | null;
  participation_type: 'individual' | 'team' | 'both' | 'unknown';
  max_team_size: number | null;
  contact_info: string | null;
  is_manually_added: boolean;
  data_confidence: 'high' | 'medium' | 'low';
  needs_review: boolean;
  first_discovered_at: string;
  last_seen_at: string;
  last_verified_at: string | null;
}

export interface CrawlResult {
  sourceId: string;
  events: CrawledEvent[];
  errors: string[];
}

// Slug generator
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&#[0-9]+;|&[a-z]+;/gi, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 180);
}

// Heuristic Category Classifier
export function classifyEventCategory(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('model united nations') || lower.includes(' mun ') || lower.includes('mun 20') || lower.includes('model un')) {
    return 'mun';
  }
  if (lower.includes('british parliamentary') || lower.includes(' bp ') || lower.includes('bp debate')) {
    return 'bp_debate';
  }
  if (lower.includes('asian parliamentary') || lower.includes(' ap ') || lower.includes('ap debate')) {
    return 'ap_debate';
  }
  if (lower.includes('moot court') || lower.includes('mock trial') || lower.includes('appellate moot')) {
    return 'moot_court';
  }
  if (lower.includes('workshop') || lower.includes('masterclass') || lower.includes('training') || lower.includes('clinic')) {
    return 'workshop';
  }
  if (lower.includes('bootcamp') || lower.includes('crash course')) {
    return 'bootcamp';
  }
  if (lower.includes('case competition') || lower.includes('case challenge') || lower.includes('consulting case')) {
    return 'case_competition';
  }
  if (lower.includes('youth parliament') || lower.includes('parliamentary session')) {
    return 'youth_parliament';
  }
  if (lower.includes('hackathon') || lower.includes('policy challenge') || lower.includes('policy hack')) {
    return 'hackathon_policy';
  }
  if (lower.includes('quiz') || lower.includes('trivia')) {
    return 'quiz_competition';
  }
  if (lower.includes('public speaking') || lower.includes('orator') || lower.includes('speech competition')) {
    return 'public_speaking';
  }
  if (lower.includes('extempore') || lower.includes('impromptu')) {
    return 'extempore';
  }
  if (lower.includes('debate') || lower.includes('debating') || lower.includes('debsoc')) {
    return 'parliamentary_debate';
  }
  return 'other';
}

// Heuristic Mode Classifier
export function classifyEventMode(text: string): 'online' | 'offline' | 'hybrid' | 'unknown' {
  const lower = text.toLowerCase();
  if (lower.includes('hybrid')) return 'hybrid';
  if (lower.includes('virtual') || lower.includes('online') || lower.includes('zoom') || lower.includes('webinar')) return 'online';
  if (lower.includes('campus') || lower.includes('in-person') || lower.includes('offline') || lower.includes('auditorium') || lower.includes('hall')) return 'offline';
  return 'unknown';
}

// Heuristic City / Region Extractor
export function extractLocation(text: string): { city: string | null; country: string | null } {
  const lower = text.toLowerCase();
  if (lower.includes('delhi') || lower.includes('ncr') || lower.includes('new delhi')) return { city: 'Delhi', country: 'India' };
  if (lower.includes('mumbai') || lower.includes('bombay')) return { city: 'Mumbai', country: 'India' };
  if (lower.includes('bangalore') || lower.includes('bengaluru')) return { city: 'Bangalore', country: 'India' };
  if (lower.includes('chennai') || lower.includes('madras')) return { city: 'Chennai', country: 'India' };
  if (lower.includes('hyderabad')) return { city: 'Hyderabad', country: 'India' };
  if (lower.includes('kolkata') || lower.includes('calcutta')) return { city: 'Kolkata', country: 'India' };
  if (lower.includes('pune')) return { city: 'Pune', country: 'India' };
  if (lower.includes('jaipur')) return { city: 'Jaipur', country: 'India' };
  if (lower.includes('oxford')) return { city: 'Oxford', country: 'United Kingdom' };
  if (lower.includes('cambridge')) return { city: 'Cambridge', country: 'United Kingdom' };
  if (lower.includes('boston') || lower.includes('harvard')) return { city: 'Boston', country: 'United States' };
  if (lower.includes('virtual') || lower.includes('online')) return { city: 'Online', country: 'International' };
  return { city: null, country: null };
}

// Clean HTML / CDATA entities
export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&#8216;|&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '—')
    .replace(/&#038;|&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

// A deadline only when the post states one. The year comes from the post's publish date.
function extractDeadline(text: string, published: Date | null): string | null {
  const match = text.match(/register by\s+([a-z]+ \d{1,2})/i) || text.match(/deadline[:\s]+([a-z]+ \d{1,2})/i);
  if (!match) return null;
  const base = published ?? new Date();
  const inYear = (year: number) => new Date(`${match[1]} ${year} 23:59:59`);
  let date = inYear(base.getFullYear());
  if (isNaN(date.getTime())) return null;
  // "Register by Jan 5" in a December post means the following January.
  if (base.getTime() - date.getTime() > 183 * 24 * 60 * 60 * 1000) date = inYear(base.getFullYear() + 1);
  return date.toISOString();
}

async function fetchText(url: string, headers?: Record<string, string>): Promise<string> {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Feed answered with status ${res.status}`);
  return res.text();
}

// ------------------------------------------------------------
// Adapter 1: RSS Feed Parser (Lawctopus, News Feeds, Blog feeds)
// Throws if the feed cannot be read. Never fills in details the post does not give.
// ------------------------------------------------------------
export async function crawlRssFeed(feedUrl: string): Promise<CrawledEvent[]> {
  const events: CrawledEvent[] = [];
  const isBrowser = typeof window !== 'undefined';
  const headers: Record<string, string> = {
    'Accept': 'application/xml, text/xml, */*',
  };
  if (!isBrowser) {
    headers['User-Agent'] = 'Mozilla/5.0 (compatible; MUNDebateCentralBot/1.0; +https://muncentral.io)';
  }

  let xml: string;
  try {
    xml = await fetchText(feedUrl, headers);
  } catch (err) {
    if (!isBrowser) throw err;
    // The browser demo is blocked by CORS: try a public proxy
    xml = await fetchText(`https://api.allorigins.win/raw?url=${encodeURIComponent(feedUrl)}`);
  }

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

  for (const item of items) {
    const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/);
    const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);
    const pubDateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);

    if (!titleMatch) continue;

    const rawTitle = decodeHtmlEntities(titleMatch[1]);
    const link = linkMatch ? linkMatch[1].trim() : null;
    const rawDesc = descMatch ? decodeHtmlEntities(descMatch[1]).replace(/<[^>]+>/g, ' ').slice(0, 400).trim() : '';
    const pubDate = pubDateMatch ? new Date(pubDateMatch[1]) : null;
    const published = pubDate && !isNaN(pubDate.getTime()) ? pubDate : null;

    // Filter out non-event posts (like generic job postings or interview tips)
    const combined = `${rawTitle} ${rawDesc}`.toLowerCase();
    const isOpportunity =
      combined.includes('debate') ||
      combined.includes('mun') ||
      combined.includes('moot') ||
      combined.includes('parliament') ||
      combined.includes('workshop') ||
      combined.includes('masterclass') ||
      combined.includes('bootcamp') ||
      combined.includes('orator') ||
      combined.includes('public speaking') ||
      combined.includes('competition');

    if (!isOpportunity) continue;

    const category = classifyEventCategory(combined);
    const mode = classifyEventMode(combined);
    const { city, country } = extractLocation(combined);
    const deadline = extractDeadline(combined, published);
    const isFree = /\bfree\b/.test(combined);
    const now = new Date().toISOString();

    events.push({
      id: `ev_crawled_${Math.random().toString(36).substring(2, 10)}`,
      title: rawTitle,
      slug: slugify(rawTitle),
      organizer: null,
      primary_category: category,
      competition_format: null,
      description: rawDesc || null,
      registration_open_at: null,
      registration_deadline: deadline,
      event_start_at: null,
      event_end_at: null,
      event_timezone: null,
      location_name: null,
      city,
      region: null,
      country,
      mode,
      eligibility_text: null,
      fee_amount: isFree ? 0 : null,
      fee_currency: null,
      fee_status: isFree ? 'free' : 'unknown',
      registration_status: !deadline ? 'upcoming_unverified' : deadline < now ? 'closed' : 'open',
      registration_url: link,
      official_event_url: link,
      committees: [],
      topics: [],
      awards: null,
      certificates: null,
      beginner_friendly: null,
      participation_type: 'unknown',
      max_team_size: null,
      contact_info: null,
      is_manually_added: false,
      data_confidence: 'low',
      needs_review: true,
      first_discovered_at: now,
      last_seen_at: now,
      last_verified_at: null,
    });
  }

  return events;
}

// ------------------------------------------------------------
// Adapter 2: Unified Source Crawler Orchestrator
// ------------------------------------------------------------
function feedUrlFor(sourceId: string): string {
  if (sourceId === 'src_lawctopus') return 'https://www.lawctopus.com/feed/';

  let query: string;
  if (sourceId === 'src_isds' || sourceId === 'src_isds_workshops') {
    query = '("Indian Schools Debating Society" OR "WSDC" OR "ISDS")';
  } else {
    // General intelligence crawl for the category
    query = sourceId.includes('mun')
      ? '"Model United Nations" conference 2026'
      : sourceId.includes('workshop')
        ? '("Debate" OR "MUN") workshop 2026'
        : sourceId.includes('moot')
          ? '"Moot Court" competition 2026'
          : '"Debating Tournament" 2026';
  }
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

export async function executeSourceCrawl(sourceId: string): Promise<CrawlResult> {
  try {
    return { sourceId, events: await crawlRssFeed(feedUrlFor(sourceId)), errors: [] };
  } catch (err) {
    return { sourceId, events: [], errors: [err instanceof Error ? err.message : String(err)] };
  }
}
