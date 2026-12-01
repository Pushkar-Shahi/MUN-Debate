# MUN & Debate Central

A personal centralized discovery, tracking, and management platform for Model United Nations (MUN) conferences, parliamentary debating tournaments, hands-on training workshops, masterclasses, moot court competitions, case challenges, and student orator championships.

---

## 🌟 Overview & Key Features

MUN & Debate Central eliminates the friction of manually visiting dozens of circuit websites, college portals, and social media flyers to discover upcoming opportunities, check eligibility, track registration deadlines, and register teams.

### 1. **Discovery & Exploration Engine**
- **Unified Directory**: Aggregates Model UN, British Parliamentary (BP), Asian Parliamentary (AP), World Schools (WSDC), Workshops & Masterclasses, Moot Courts, Case Competitions, Youth Parliament, and Public Speaking championships.
- **Deep Multi-Axis Filtering**:
  - **Category**: MUN, Parliamentary Debate, BP, AP, Workshops & Masterclasses, Bootcamps, Case Competitions, Moot Courts, Quizzes, Policy Hackathons, Youth Parliament, Legal Debate, Public Speaking, Extempore, etc.
  - **Participation Mode**: In-Person (Offline), Virtual (Online), or Hybrid.
  - **Geographic Circuits**: Delhi NCR, Mumbai, Bangalore, Jaipur, International, or Online.
  - **Registration Status & Fee**: Free / Paid / Scholarship available, Open, Closing Soon.
  - **Closing Window Filter**: Filter events closing within 24 hours, 3 days, 7 days, or 14 days.
- **Two View Modes**:
  - **Grid View**: Rich cards with countdown badges, host information, fee status, and direct action buttons.
  - **Compact List View**: Sleek rows optimized for scanning large circuits rapidly.

### 2. **High-Urgency Deadline Radar (`/closing-soon`)**
- Live countdown gauges with urgency styling:
  - 🔴 **Urgent (< 24 Hours / < 3 Days)**
  - 🟡 **Closing Soon (< 7 Days)**
  - 🔵 **Standard Window (< 14 Days)**
- Direct one-click access to official registration forms and portals.

### 3. **Interactive Calendar & iCal Export (`/calendar`)**
- Month schedule grid highlighting registration deadlines vs. conference days.
- Selected date agenda sidebar showing all events due or occurring on that day.
- **iCalendar (.ics) Export**: One-click export to Google Calendar, Apple Calendar, or Microsoft Outlook.

### 4. **Personal Application Tracker (`/saved` & `/applications`)**
- **Five Pipeline Stages**: Shortlisted → Planning to Apply → Applied / Submitted → Seat Confirmed → Active Preparation.
- **Interactive Kanban Board**: Move events between application stages.
- **Delegate Notes & Checklists**: Track custom preparation tasks (position paper drafts, resolution clauses, team contact details).
- **Portfolio & Trophy Cabinet (`/completed`)**: Events marked *Participated* or *Won Award* are collected here. There is no field yet for typing award details.

### 5. **Data Sources & Crawler Health (`/sources`)**
- Directory of 10+ discovery sources: MyMUN, MUN.Events, Delhi MUN Circuit, Behes, Unstop, ISDS, Lawctopus, LawLit, and more. The collector reads Lawctopus's RSS feed and Google News searches; it does not read the other sites directly.
- Health status monitors (Healthy, Delayed, Manual Only) and events discovered metrics.
- **On-Demand Sync** (administrators): Sync an individual source. A feed that cannot be read is recorded as failed.
- **Custom Source Registry** (administrators): Register new circuit sources, RSS feeds, or manual entry links.

### 6. **Manual Event Creation**
- Dedicated "Add Event" modal (administrators) for custom or invitation-only tournaments.

---

### 7. **Accounts & Permissions**
- **Server accounts (`/login`)**: Students sign up with name, email and password. The browser turns the password into a key (PBKDF2-SHA256, 600,000 rounds) and sends only that key; the server stores a salted hash of it. This keeps each request within the free Workers plan.
- **Sessions**: An HttpOnly cookie that lasts 30 days. Sign-in and sign-up attempts are rate limited.
- **Private data**: Saved events, notes, preferences and notifications belong to one account.
- **Administrators**: Only they can add or edit events and sources.
- **Not built yet**: email verification and password reset.

### 8. **Dual Theme Engine (Dark & Light Modes)**
- **Curated High-Contrast Palettes**: True dark mode (`#0f0f12`) and sleek modern light mode (`#f8fafc`) with zero visual contrast hiccups.
- **Instant Toggle**: Sun ☀️ / Moon 🌙 button in TopBar, plus interactive theme selector cards in Settings.
- **Theme Persistence & Auto Detection**: Remembers preference via `localStorage` and respects system `prefers-color-scheme`.

### 9. **All-Device Mobile Optimization**
- **Responsive Navigation**: Collapsible desktop sidebar with smooth transition to overlay mobile drawer with quick close.
- **Adaptive Breakpoints**: Refined views for 375px/390px mobile screens, 768px/1024px tablets, and wide monitors.
- **Mobile Action Header**: Compact global search, touch-friendly notification drawer, and mobile menu toggles.

---

## 🛠 Tech Stack & Architecture

- **Frontend**:
  - React 19 + TypeScript
  - Vite 8
  - `@tanstack/react-query` for asynchronous state management & cache invalidation
  - `react-router-dom` for client-side routing and protected routes
  - `lucide-react` for modern iconography
  - `date-fns` for countdown calculations and calendar interval helpers
  - Dynamic Dual Theme CSS system (Dark & Light mode variables)
- **Backend & Database**:
  - **Cloudflare Workers with Static Assets (`[assets]`)**: Edge API routes and SPA routing handler (`worker/index.ts`)
  - **Cloudflare D1**: Serverless relational SQLite database (`migrations/`)
  - **Scheduled Triggers (Cron)**: Background deadline scanning and notification generation
- **Demo Mode** (`npm run dev:demo`): Runs without a server, using sample data kept in the browser. Other builds always use the server.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 22.18+
- npm or pnpm

### Installation

```bash
# Clone the repository and install dependencies
npm install
```

### Running Locally

Start the API (local Worker and local database) in one terminal:

```bash
npm run dev:api
```

Start the web app in a second terminal and open [http://localhost:5173](http://localhost:5173):

```bash
npm run dev
```

To try the interface with sample data and no server:

```bash
npm run dev:demo
```

### Tests

```bash
npm test
```

```bash
npm run lint
```

Pull requests run lint, tests and the build. A push to `main` runs the tests and build before it updates the database and deploys.

### Building for Production

```bash
npm run build
```

The production output will be generated in `dist/`.

---

## ☁️ Deploying to Cloudflare

The project deploys as one **Cloudflare Worker with Static Assets**.

### Unified Cloudflare Worker + Static Assets

1. **Login to Cloudflare**:
   ```bash
   npx wrangler login
   ```

2. **Create the D1 Database**:
   ```bash
   npx wrangler d1 create mun-debate-central-db
   ```
   Copy the `database_id` output and update it in `wrangler.toml`.

3. **Apply Database Migrations** before deploying from your own computer. A push to `main` runs them automatically, so the GitHub token needs permission to edit D1 as well as Workers:
   ```bash
   npm run d1:migrate
   ```
   Migration `0003` permanently deletes events the old crawler generated. Migration `0004` keeps the old ownerless saved list in `saved_events_legacy`.

4. **Deploy Frontend & Worker Together**:
   ```bash
   npm run deploy
   ```
   This builds the Vite frontend and deploys both the edge worker and the SPA static assets to Cloudflare in a single step!

5. **Make yourself an administrator**. Sign up on the site, then run this with your email:
   ```bash
   npx wrangler d1 execute DB --remote --command "UPDATE users SET role = 'admin' WHERE email = 'you@example.com'"
   ```

The web app and the API must be served from the same address, because sign-in uses a same-site cookie.

---

## 🤖 Automated Discovery

- **Every 6 hours** (Cloudflare Cron, set in `wrangler.toml`) the server checks five active sources, longest unchecked first, and creates deadline alerts.
- **On demand**, administrators can sync one source or all of them from **Sources** (`/sources`).
- Words are matched whole when guessing an event's type, city and format. A detail that a post does not state, such as a deadline or event date, is left unknown.

---

## 📄 License

MIT License. Designed for student delegates, parliamentary debaters, and circuit organizers.

