# Voyage — Personal AI Travel Agent

Voyage is an agentic travel planning assistant. It handles the full trip lifecycle: intake → research → booking → review, with multi-API flight/hotel/car search and social connection checking.

## Quick start

```bash
cd voyage-main
pip install -r requirements.txt

# Set your API keys (minimum: just AI_API_KEY to run in stub mode)
export AI_API_KEY=...

# Start a trip
python3 run.py

# Or with an opening line
python3 run.py "I want to go to Tokyo for 10 days in October"
```

## Commands

| Command | What it does |
|---------|-------------|
| `python3 run.py` | Start interactive trip planning |
| `python3 run.py 'message'` | Start with an opening message |
| `python3 run.py status` | Show current trip status |
| `python3 run.py export` | Export itinerary as markdown |
| `python3 run.py export pdf` | Export as PDF (requires weasyprint) |
| `python3 run.py reset` | Reset trip to blank state |
| `python3 run.py config` | Show current configuration |
| `python3 run.py heartbeat` | Run periodic trip check |

## API keys

The agent works in **stub mode** without API keys — it returns illustrative data so you can see the full conversation flow. Set keys to enable live search:

```bash
# Flight search (try them in order — agent uses first available)
export AMADEUS_CLIENT_ID=...
export AMADEUS_CLIENT_SECRET=...
export RAPIDAPI_KEY=...          # covers Skyscanner, Booking.com, Airbnb, RentalCars, TripAdvisor
export SERPAPI_KEY=...           # Google Flights fallback

# Destination research
export GOOGLE_PLACES_API_KEY=...
export YELP_API_KEY=...

# Social connection check
export TWITTER_BEARER_TOKEN=...
export LINKEDIN_ACCESS_TOKEN=...
```

Where to get keys:
- **Amadeus:** [developers.amadeus.com](https://developers.amadeus.com) — free test API
- **RapidAPI:** [rapidapi.com](https://rapidapi.com) — one key covers Skyscanner, Booking.com, Airbnb, TripAdvisor, RentalCars
- **SerpAPI:** [serpapi.com](https://serpapi.com) — Google Flights
- **Google Places:** [console.cloud.google.com](https://console.cloud.google.com)
- **Yelp:** [fusion.yelp.com](https://fusion.yelp.com)
- **Twitter:** [developer.twitter.com](https://developer.twitter.com) — v2 Bearer Token

## Configuration

Edit `CONFIG.md` to adjust agent behavior:
- Budget mode (optional / required / none)
- Booking mode (research only / book on approval / auto-book)
- Default travel style, hotel tier, car preference
- Social check enable/disable
- API priority order

Edit `SOUL.md` to change the agent's personality and communication style.
Edit `USER.md` to pre-load your travel preferences.
Edit `MEMORY.md` to seed the agent with your travel history.

## Architecture

```
voyage-main/
├── agent.py               — agentic loop (LLM API + tool execution)
├── run.py                 — CLI entry point
├── SOUL.md                — agent personality (editable)
├── IDENTITY.md            — agent name/role (editable)
├── CONFIG.md              — system-level settings (editable)
├── USER.md                — traveler profile (editable)
├── AGENTS.md              — phase rules and API fallback chain
├── MEMORY.md              — durable memory template
├── HEARTBEAT.md           — periodic check protocol
├── TOOLS.md               — tool catalog
├── skills/
│   ├── trip-intake/       — intake phase skill
│   ├── trip-research/     — research + social check skill
│   ├── trip-booking/      — flight/hotel/car booking skill
│   └── trip-review/       — itinerary review and export skill
├── tools/
│   ├── load-trip          — read current trip state
│   ├── save-trip          — write trip state
│   ├── search-flights     — Amadeus → Skyscanner → SerpAPI
│   ├── search-hotels      — Booking.com → Hotels.com → Airbnb
│   ├── search-cars        — RentalCars → Hertz → Enterprise
│   ├── check-social       — Twitter → LinkedIn connection check
│   ├── research-destination — Google Places → TripAdvisor → Yelp
│   └── export-itinerary   — markdown / PDF export
├── resources/
│   ├── trip/current.json  — live trip state (source of truth)
│   ├── trip/history.md    — append-only booking log
│   ├── traveler/profile.md — traveler profile
│   └── templates/trip.json — blank trip template
├── memory/                — daily session notes (YYYY-MM-DD.md)
└── output/                — run artifacts (itinerary files)
```

## Phases

1. **Intake** — destination, dates, party size, budget (optional), preferences, car need
2. **Research** — destination highlights, itinerary skeleton, social connection check
3. **Booking** — flights → accommodation → car (each: search → present options → confirm)
4. **Review** — full itinerary, natural-language edits, approval, export

Bookings always require explicit confirmation before any charge is made.
