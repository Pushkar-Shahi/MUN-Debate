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

// Every pattern matches whole words: "mun" must not match "community", nor "ncr" "increase".
// "\w*muns?" keeps conference names such as SIMUN or DUMUN.
const CATEGORY_PATTERNS: [string, RegExp][] = [
  ['mun', /\b(model united nations|model un|\w*muns?)\b/],
  ['bp_debate', /\b(british parliamentary|bp)\b/],
  ['ap_debate', /\b(asian parliamentary|ap)\b/],
  ['moot_court', /\b(moot courts?|mock trials?|appellate moots?)\b/],
  ['workshop', /\b(workshops?|masterclass(es)?|training|clinics?)\b/],
  ['bootcamp', /\b(bootcamps?|crash courses?)\b/],
  ['case_competition', /\b(case competitions?|case challenges?|consulting cases?)\b/],
  ['youth_parliament', /\b(youth parliaments?|parliamentary sessions?)\b/],
  ['hackathon_policy', /\b(hackathons?|policy challenges?|policy hacks?)\b/],
  ['quiz_competition', /\b(quiz(zes)?|trivia)\b/],
  ['public_speaking', /\b(public speaking|orators?|oratory|oratorical|speech competitions?)\b/],
  ['extempore', /\b(extempore|impromptu)\b/],
  ['parliamentary_debate', /\b(debat\w*|debsoc)\b/],
];

const OPPORTUNITY = /\b(debat\w*|model united nations|model un|\w*muns?|moot\w*|parliament\w*|workshops?|masterclass(es)?|bootcamps?|orators?|oratory|oratorical|public speaking|competitions?)\b/;

// Heuristic Category Classifier
export function classifyEventCategory(text: string): string {
  const lower = text.toLowerCase();
  return CATEGORY_PATTERNS.find(([, pattern]) => pattern.test(lower))?.[0] ?? 'other';
}

// Heuristic Mode Classifier
export function classifyEventMode(text: string): 'online' | 'offline' | 'hybrid' | 'unknown' {
  const lower = text.toLowerCase();
  if (/\bhybrid\b/.test(lower)) return 'hybrid';
  if (/\b(virtual|online|zoom|webinars?)\b/.test(lower)) return 'online';
  if (/\b(campus|in-person|offline|auditorium|hall)\b/.test(lower)) return 'offline';
  return 'unknown';
}

const PLACES: [RegExp, string, string][] = [
  [/\b(delhi|ncr)\b/, 'Delhi', 'India'],
  [/\b(mumbai|bombay)\b/, 'Mumbai', 'India'],
  [/\b(bangalore|bengaluru)\b/, 'Bangalore', 'India'],
  [/\b(chennai|madras)\b/, 'Chennai', 'India'],
  [/\bhyderabad\b/, 'Hyderabad', 'India'],
  [/\b(kolkata|calcutta)\b/, 'Kolkata', 'India'],
  [/\bpune\b/, 'Pune', 'India'],
  [/\bjaipur\b/, 'Jaipur', 'India'],
  [/\boxford\b/, 'Oxford', 'United Kingdom'],
  [/\bcambridge\b/, 'Cambridge', 'United Kingdom'],
  [/\b(boston|harvard)\b/, 'Boston', 'United States'],
  [/\b(virtual|online)\b/, 'Online', 'International'],
];

// Heuristic City / Region Extractor
export function extractLocation(text: string): { city: string | null; country: string | null } {
  const lower = text.toLowerCase();
  const place = PLACES.find(([pattern]) => pattern.test(lower));
  return place ? { city: place[1], country: place[2] } : { city: null, country: null };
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
  const isBrowser = 'window' in globalThis;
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
    if (!OPPORTUNITY.test(combined)) continue;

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
