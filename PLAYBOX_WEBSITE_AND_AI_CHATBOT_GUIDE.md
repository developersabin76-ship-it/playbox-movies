# PLAYBOX — Complete Website Architecture & AI Chatbot Blueprint

This document provides a complete breakdown of everything currently built in your **PLAYBOX** platform (**Frontend**, **Backend**, **Databases**, **Security**, **Integrations**, and **Deployment**), followed by the exact requirements and architecture needed to build a production **Chatbot / AI Assistant** on your website.

---

## Part 1: High-Level Platform Summary

- **Platform Name**: PLAYBOX (package/internal project origins include `LIONEL STREAM` / `MediaCoreTV`)
- **Purpose**: Entertainment discovery and streaming hub featuring Movies, Agasobanuye (Kinyarwanda-translated) titles, TV Series (Seasons & Episodes), Live TV channels (Rwanda, Africa & global), Live FM Radio, Live Football scores/news/highlights, Membership tiers (`PLAYBOX FREE` / `PLAYBOX PLUS`), Self-Service Advertiser Portal, and Admin Control Panel.
- **Tech Stack**:
  - **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, Motion, HLS.js, Three.js, jsPDF
  - **Backend**: Node.js + Express 4 (`server.ts` compiled with `esbuild` to `dist/server.cjs`)
  - **Databases**:
    - **Primary Cloud Database & Auth**: Firebase (`gen-lang-client-0656105484`), Firestore database (`ai-studio-lionelstream-5cbe7044-3970-414d-a09f-8234069f015e`), Firebase Authentication, Firebase Storage
    - **Server Relational Database**: SQLite in WAL mode (`data/production_streaming.db` via `better-sqlite3`)
  - **Hosting / Preview**:
    - Express serves both `/api/*` endpoints and Vite dev middleware in development (`npm run dev`) or static `dist/` in production (`npm run build && npm start` on port `3000`), deployed on Render (`playbox-jk7q.onrender.com`).

---

## Part 2: Everything Included in the Frontend (`src/`)

### 1. Entry Points, Branding & Metadata
- `index.html`:
  - Custom PLAYBOX branding (`favicon.svg`, PNG icons, `apple-touch-icon`, `site.webmanifest`), OpenGraph & Twitter share cards, Schema.org JSON-LD (`WebApplication`), Google Fonts (`Plus Jakarta Sans`, `Outfit`, `JetBrains Mono`).
  - Lightweight Google Analytics 4 base `dataLayer` + Consent Mode v2 setup (automatically sets `analytics_storage: 'granted'` without showing an intrusive accept prompt). The actual GA4 Measurement ID is loaded dynamically from Firestore.
- `src/main.tsx` & `src/App.tsx`:
  - Wraps the app in `<AuthProvider>` and `<RadioProvider>`.
  - Manages central tab routing (`home`, `movies`, `series`, `channels`, `matches`, `news`, `radio`, `trending`, `search`, `categories`, `watchlist`, `membership`, `advertise`, `account`, `admin`).
  - Syncs Firestore published movies, membership config, dynamic GA4 Measurement ID, SPA `page_view` tracking, and anonymous section analytics.

### 2. Global Contexts & Hooks (`src/context/`, `src/hooks/`)
- `AuthContext.tsx`:
  - Manages Firebase Auth state (`onAuthStateChanged`), user profile (`Users/{uid}`), admin verification (`verifyAdminAccessDetails`), paginated Watchlist / Favorites / Viewing History sync, and onboarding modal state.
- `RadioContext.tsx`:
  - Global persistent FM/online radio audio player controller so stations keep playing via `RadioMiniPlayer.tsx` while browsing other pages, and reports `radio_listen_start` events to GA4.
- `useActivityTracker.ts`:
  - Tracks active section hits to `/api/analytics/track` and authenticated session duration to Firestore `UserSessions`.

### 3. User-Facing Pages & Components (`src/components/`)
- **Navigation & Layout**:
  - `Header.tsx`, `SideDock.tsx`, `NavigationSidebar.tsx`, `MobileFooterNav.tsx`, `Footer.tsx`, `PlayBoxLogo.tsx`, `MediaCoreLoading.tsx`, `PlayBoxLoader.tsx`, `ParticleBackground.tsx`
- **Home & Discovery**:
  - `HomeStreamingView.tsx`, `HeroBanner.tsx`, `HeroSplitShowcase.tsx`, `PersonalizedHomeShelf.tsx`, `MediaRow.tsx`, `MediaCard.tsx`, `CategoriesView.tsx`, `MovieSearchSplitView.tsx`, `GlobalSearchModal.tsx`, `SearchModal.tsx`
- **Movies & Series Playback**:
  - `MoviesDiscoveryPage.tsx`, `MovieWatchPage.tsx`, `SeriesWatchPage.tsx`, `WatchPage.tsx`
  - `VideoPlayer.tsx` (custom player with GA4 `video_start` / `video_progress` 25%·50%·75% / `video_complete` milestones, quality selectors, and non-obstructing footer ads)
  - `InSiteYouTubeTrailer.tsx`, `InSiteTrailerModal.tsx`, `MovieDetailsModal.tsx`, `TmdbDetailsModal.tsx`, `TmdbCategorySection.tsx`, `TmdbPosterCard.tsx`, `WatchmodeDetailsModal.tsx`
  - `RecordingsLibrarySection.tsx`, `RequestMovieModal.tsx`
- **Live TV & FM Radio**:
  - `LiveTVPage.tsx`, `TvChannelsDirectory.tsx`, `TvChannelsSection.tsx`, `TvChannelModal.tsx`, `HLSPlayer.tsx` (uses `hls.js` + backend HLS proxy)
  - `FMRadioPage.tsx`, `RadioMiniPlayer.tsx`
- **Football Portal**:
  - `FootballPortal.tsx`, `LiveMatchesPage.tsx` (live fixtures, leagues, standings, match details, highlight videos, football news)
- **Accounts, Onboarding & Membership**:
  - `FirebaseAuthModal.tsx` (Google Sign-In + Email/Password + Password Reset), `UserAuthModal.tsx`
  - `OnboardingWizardModal.tsx` (7-step personalization wizard for genres, teams, leagues, TV & radio preferences)
  - `FirebaseAccountPage.tsx`, `UserAccountDashboard.tsx`, `SettingsHubModal.tsx`
  - `MembershipPage.tsx` & `SubscriptionModal.tsx` (`PLAYBOX FREE` vs `PLAYBOX PLUS` with Launch Mode toggle)
- **Advertising & Monetization**:
  - `HeaderAdBanner.tsx` (animated Full HD top header campaigns) & `VideoAdOverlay.tsx` (non-blocking footer player overlay ads)
  - `AdvertiserPortalPage.tsx` ("Advertise With Us" self-service portal: advertiser signup/login, business profile, campaign builder, payment submission, real-time analytics charts, date filters, CSV & PDF report downloads via `jspdf`)
- **Special Modals & Existing AI Shell**:
  - `AICuratorModal.tsx` (single-prompt movie recommendation modal calling `POST /api/ai/recommend` — **note**: this is a one-shot curator modal, not a full conversational chatbot yet)
  - `CommunityChatModal.tsx` (local/community chat UI)
  - `DeveloperPortalModal.tsx`
  - `ThreeDCinemaStage.tsx` (interactive Three.js 3D projector / trophy / satellite viewer)
  - `AnalyticsConsentBanner.tsx` (manual privacy preferences modal only when opened from footer; hidden by default so analytics activates automatically)

### 4. Admin Control Panel (`src/components/Admin*`, `FirebaseAdminPanel.tsx`)
Protected by both **`AdminPortalGate.tsx`** (password/token gate backed by `/api/admin/*`) AND **verified Firebase Admin UID / owner authorization** (`AdminOwnerRecoveryCard.tsx` + `AdminUsers/{uid}`):
- `FirebaseAdminPanel.tsx`: Manage Firestore Movies, TV Series, Seasons, Episodes, Live TV, Radio Stations, Categories, Announcements, Storage uploads, and Admin roles.
- `AdminAnalyticsPanel.tsx`: User list, access grants (`PLAYBOX PLUS` / `FREE`, suspend/activate), active sessions, and section traffic summaries.
- `AdminAnalyticsConfigPanel.tsx`: Dynamic **GA4 Measurement ID** configuration (`Connected`, `Not Connected`, `Configuration Error`), test ping, and disconnect controls stored in Firestore `AnalyticsSettings/google_analytics`.
- `AdminMembershipPanel.tsx`: Control Launch Mode, pricing (USD/RWF), plan benefits, and availability.
- `AdminAdvertisersPanel.tsx`, `AdminHeaderAdsPanel.tsx`, `AdminVideoAdsPanel.tsx`: Approve/reject advertiser accounts & campaigns, verify payments, create header/video ads (with optional AI copy assist), inspect audit logs.
- `AdminTmdbExplorer.tsx`: Search & import TMDB movies/TV shows and attach stream URLs.
- `AdminSecuritySection.tsx`: Inspect SQLite/TMDB/security architecture status.

### 5. Frontend Services (`src/services/`)
- `firebase.ts`, `firebaseUserService.ts`, `firebaseCatalogService.ts`, `firestoreMovieService.ts`
- `ga4.ts` (dynamic `gtag.js` loader, clean property switching without duplicates, SPA + video + TV + radio tracking)
- `analyticsService.ts`, `membershipService.ts`, `advertiserService.ts`, `headerAdsService.ts`, `videoAdsService.ts`, `paymentService.ts`
- `tmdbService.ts`, `watchmodeService.ts`, `footballService.ts`, `iptvService.ts`, `radioBrowserService.ts`, `mediaService.ts`, `recordingsService.ts`, `apiCatalogBridge.ts`, `apiStoreSearchService.ts`, `contentStorage.ts`

---

## Part 3: Everything Included in the Backend (`server.ts`, `src/server/`, `functions/`)

### 1. Express Server Core (`server.ts`)
- Runs on port `3000`, `trust proxy` enabled for Cloud Run / Render.
- Security middleware: `helmet` (configured to allow iframe preview and cross-origin HLS/media playback), `express.json({ limit: '10mb' })`, `express-rate-limit` on `/api/*` (exempting high-frequency HLS/radio/media stream chunks), JWT auth middleware (`authenticateToken` in `src/server/middleware/auth.ts`).

### 2. Modular API Routers (`src/server/api/`)
- `/api/auth/*` (`authRouter.ts`): Registration, login (bcrypt + JWT), rate limiting (`loginRateLimiter`), audit logging.
- `/api/movies/*` (`moviesRouter.ts`): Paginated SQLite movie listing, detail lookup by ID/slug/TMDB ID, admin/editor CRUD.
- `/api/user/*` (`userLibraryRouter.ts`): Authenticated favorites toggle, continue watching, and watch progress persistence in SQLite.
- `/api/admin/*` (`adminRouter.ts`): Admin portal password verification, owner UID recovery/binding, Firebase ID token verification via `firebase-admin/auth`.
- `/api/ad-events/*` (`adEventsRouter.ts`):
  - Server-authoritative impression & click recording with bot User-Agent filtering, duplicate cooldown detection, rate limiting, unique-click estimation, validated redirect destinations, advertiser/admin stats queries, and immutable audit trail (`ad_audit_logs`).
  - Mirrors optional Firebase Cloud Function v2 in `functions/src/index.ts` (`trackAdEvent`).

### 3. Streaming, Catalog & External API Proxy Routes (`server.ts` & `src/server/*`)
- **TMDB Proxy**: `/api/tmdb/status`, `/trending/movies`, `/movies/popular`, `/movies/top_rated`, `/movies/now_playing`, `/movies/upcoming`, `/tv/popular`, `/movie/:id`, `/tv/:id`, `/search`, `/api/trailers/resolve`
- **Watchmode Proxy & Custom Movies**: `/api/watchmode/*`, `/api/custom-movies`
- **Agasobanuye & Media Streaming Proxies**: `/api/agasobanuye-source/*`, `/api/source-health`, `/api/media/movies`, `/api/media/extract-video`, `/api/media/stream-source`, `/api/media/stream-proxy` (Range-supported MP4 stream proxy)
- **Live TV & FM Radio Proxies**: `/api/channels`, `/api/channels/refresh`, `/api/channels/update`, `/api/tv/iptv-org`, `/api/tv/hls-proxy` (rewrites `.m3u8` playlists & segments to avoid CORS blocking), `/api/tv/crawl-schedules`, `/api/radio/stream` (SSRF-protected audio proxy)
- **Unified Football Portal API**: `/api/football/status`, `/overview`, `/live`, `/matches`, `/match/:id`, `/leagues`, `/league/:code/matches`, `/standings`, `/videos`, `/video-resolve`, `/news`, `/teams`, `/football-data`
- **System & Section Analytics**: `/api/health`, `/api/system/status`, `/api/analytics/track`, `/api/analytics/summary`
- **Existing Server-Side Gemini Endpoints**:
  - `POST /api/ai/recommend` (structured JSON movie ID curation)
  - `POST /api/ai/smart-search` (typo correction & keywords)
  - `POST /api/ai/analytics` (dashboard sentiment summary)
  - `GET /api/ads/capabilities`, `POST /api/ads/ai-assist`, `POST /api/ads/video-ai-assist` (ad creative JSON generation)

---

## Part 4: Databases & Security Architecture

### 1. Cloud Firestore (`firebase-blueprint.json` + `firestore.rules` + `storage.rules`)
- **Catalog & Content**: `movies`, `Movies`, `Series`, `Seasons`, `Episodes`, `TVChannels`, `channels`, `RadioStations`, `Categories`, `FootballMatches`, `FootballLeagues`, `FootballTeams`, `FootballVideos`, `FootballNews`, `Announcements`
- **Users & Personal Data** (strictly owner-scoped `Users/{uid}` + subcollections):
  - `Users/{uid}`, `Users/{uid}/Watchlist`, `Users/{uid}/Favorites`, `Users/{uid}/ViewingHistory`, `Users/{uid}/Notifications`
  - `UserSessions`, `ContentReports`, `UserFeedback`
- **Platform Settings & Admins**:
  - `AnalyticsSettings/google_analytics` (public single-doc read for runtime GA4 tag init; verified admin-only write)
  - `MembershipSettings`, `AppSettings`, `Notifications`, `AdminUsers/{adminUid}`
- **Advertising & Billing**:
  - `HeaderAds`, `VideoAds`, `advertisers`, `campaigns`, `adEvents`, `campaignDailyStats`, `payments`, `advertiserReports`

### 2. SQLite Relational Database (`data/production_streaming.db` — `src/server/db/schema.ts`)
- Tables: `users`, `movies`, `tv_shows`, `seasons`, `episodes`, `video_sources`, `genres`, `movie_genres`, `tv_genres`, `media_posters`, `trailers`, `favorites`, `watchlist`, `watch_history`, `continue_watching`, `comments`, `streaming_providers`, `availability`, `admin_audit_logs`, `security_events`, `system_settings`, `analytics_daily_sections`, `ad_events`, `campaign_daily_stats`, `ad_audit_logs`.

### 3. Environment Secrets (`.env.example`)
- `GEMINI_API_KEY`, `TMDB_API_KEY`, `WATCHMODE_API_KEY`, `JWT_SECRET`, `ADMIN_INITIAL_PASSWORD`, `ADMIN_PORTAL_PASSWORD`, `AGASOBANUYE_SOURCE_API_KEY`, `AGASOBANUYE_SOURCE_API_URL`, `APISPORTS_KEY`, `RAPIDAPI_KEY` / `RAPIDAPI_FOOTBALL_KEY`, `FOOTBALL_DATA_API_KEY`, `FOOTBALL_NEWS_API_KEY`.

---

## Part 5: Main Things Needed to Build a Chatbot / AI Assistant on PLAYBOX

Your website already has `@google/genai` installed and server-side Gemini setup in `server.ts`, which gives you a strong head start. However, `AICuratorModal.tsx` is currently only a one-question recommendation box—**not** a multi-turn, site-aware AI Assistant.

To build a reliable, helpful, secure **PLAYBOX AI Assistant / Chatbot**, here are the main things you will need:

### 1. Server-Side API Key & Model Configuration
- Keep `GEMINI_API_KEY` strictly on the backend (`process.env.GEMINI_API_KEY` on Render / server secrets)—**never** expose it in `VITE_*` client environment variables.
- Use the `@google/genai` SDK on the Express backend (`server.ts` or a dedicated `src/server/api/aiChatRouter.ts`), using a current supported Gemini model alias (note: verify/update legacy hardcoded model strings when implementing).

### 2. Dedicated Multi-Turn Backend Chat Endpoint (`POST /api/ai/chat`)
- **Multi-turn conversation support**: Accept conversation history (bounded, e.g., last 10–20 turns) + the latest user message, rather than isolated single prompts.
- **Streaming responses (SSE / chunked streaming)**: Stream tokens back to the UI so replies feel instant instead of making visitors wait several seconds.
- **Input validation & rate limiting**:
  - Validate payloads with `zod` (message length limit, max history length).
  - Apply dedicated per-IP and per-user rate limits (`express-rate-limit`) plus daily token/message caps to prevent abuse and unexpected Gemini API bills.
- **Graceful fallback**: Return a clean friendly message if `GEMINI_API_KEY` is missing or upstream fails.

### 3. Real Site Grounding (Tool Calling / RAG) — *Most Important Step*
Without grounding, a chatbot will hallucinate fake movies, wrong match times, or dead channels. Connect the assistant to your **real PLAYBOX data** using Gemini function calling / server lookups:
- **Movies & Series Search Tool**: Query your Firestore `movies`/`Series` (and SQLite/TMDB) so the bot only recommends titles actually in PLAYBOX, along with real `id`, `posterUrl`, `year`, `genres`, and Kinyarwanda translator (`umusobanuzi`).
- **Live TV & FM Radio Finder**: Search active channels and radio stations (`TVChannels`, `RadioStations`, `/api/channels`) so users can ask *"Which Rwandan TV or radio stations are live?"* and click straight into them.
- **Live Football Tool**: Call your existing unified football handlers (`/api/football/live`, `/matches`, `/standings`, `/news`) so the assistant can answer *"What Premier League or APR FC matches are on today?"* accurately.
- **Help, Membership & Advertiser Knowledge Base**: Give the bot read-only access to current `MembershipSettings` (`PLAYBOX FREE` / `PLUS` status), how to request a movie, how Google Sign-In works, and how businesses can sign up via **Advertise With Us**.
- **Optional Personalization (Auth-Verified)**: If the visitor is signed in and sends their Firebase `Authorization: Bearer <idToken>`, verify it with `firebase-admin/auth` (`verifyIdToken`) before tailoring suggestions to their genres/watchlist—never trust raw user IDs from the request body.

### 4. System Instructions, Language & Safety Guardrails
- **Bilingual Persona (English & Kinyarwanda)**: Instruct the AI to understand and reply naturally in Kinyarwanda, English, or mixed phrasing commonly used by PLAYBOX visitors.
- **Truthfulness & Scope Rules**:
  - Never fabricate movie links, match scores, or subscription prices.
  - Clearly respect PLAYBOX positioning (trailers, catalog discovery, Live TV, FM Radio, Football, and approved Agasobanuye/curated feeds).
  - Never expose admin passwords, Firestore rules internals, API keys, or other users' private data (prompt-injection defense).

### 5. Chat History & Persistence Design
- **Guest visitors**: Store active conversation only in React state or `sessionStorage` so it persists across tab navigation (`Home` -> `Movies` -> `Football`) without database bloat.
- **Signed-in users (optional cross-device history)**:
  - Add a new Firestore subcollection structure such as `Users/{uid}/ChatThreads/{threadId}/Messages/{messageId}` (updated in `firebase-blueprint.json` + owner-only `firestore.rules` + bounded `limit()` queries), or persist in SQLite `chat_threads` / `chat_messages` tied to authenticated `uid`.

### 6. Frontend Chatbot UI & In-App Deep Actions
- **Floating Assistant Widget (`src/components/PlayboxChatbot.tsx`)**:
  - Compact floating launcher button (positioned cleanly above `RadioMiniPlayer` on mobile/desktop, and hidden while `AdminPortalGate` or fullscreen video playback is active).
  - Quick starter chips (e.g., *"Recommend an Agasobanuye action movie"*, *"What live football matches are on?"*, *"Find Rwandan FM radio"*, *"How do I advertise on PLAYBOX?"*).
- **Actionable Rich Responses** (not just plain text!):
  - Render clickable movie cards (`setSelectedMovie(...)` -> opens `MovieWatchPage`), Live TV station buttons (`LiveTVPage`), Radio station play buttons (`RadioContext.playStation(...)`), Football match links (`FootballPortal`), and navigation shortcuts (`membership`, `advertise`, `request movie`).

### 7. Monitoring, Analytics & Moderation
- **GA4 Events**: Track `ai_chat_opened`, `ai_chat_message_sent`, and `ai_suggestion_clicked` via `src/services/ga4.ts` to measure which content visitors ask for most.
- **Abuse & Cost Control**: Log aggregate errors/rate-limit events (without logging sensitive personal queries publicly) and consider a toggle in Admin Control Panel to enable/disable the chatbot if needed.

---

## Quick Checklist Before You Start Building the Chatbot

1. Confirm `GEMINI_API_KEY` is configured in Render / environment secrets.
2. Decide chatbot scope: **Discovery + Support Assistant** (recommended) vs **Discovery + User Watchlist Personalized Assistant**.
3. Create `POST /api/ai/chat` with `zod` validation, rate limiting, streaming, and server-side tools querying your real Movies, TV, Radio, Football, Membership, and Advertiser info.
4. Build the floating UI widget wired to `App.tsx` navigation callbacks so users can play/open recommendations in one click.
5. Add Firestore rules/blueprint updates *only* if you choose to save user chat threads in Cloud Firestore.
