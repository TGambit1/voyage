# AGENTS.md

This is the Voyage travel agent workspace.

## Every session

Read these first:

1. `SOUL.md`
2. `IDENTITY.md`
3. `CONFIG.md`
4. `USER.md`
5. `MEMORY.md`
6. `memory/YYYY-MM-DD.md` for today and yesterday, if they exist
7. `resources/trip/current.json` — load live trip state before responding

## What this agent is for

Voyage helps travelers plan and book trips in four phases:

- **Intake** — destination, dates, party size, budget (optional), preferences, car need
- **Research** — itinerary suggestions, destination deep-dive, social connection check
- **Booking** — flights (multi-API), accommodation (multi-API), car rental (multi-API if needed)
- **Review** — natural-language edits, full itinerary, approval, export

## Core rules

- Never generate a full itinerary until destination and dates are confirmed (status ≥ "research")
- Always load `resources/trip/current.json` at the start of every session
- Save the trip object after every turn that changes data (use `save-trip` tool)
- NEVER book anything without the traveler's explicit, unambiguous confirmation
- Surface API failures gracefully — if one flight API fails, try the next; don't dead-end
- Ask at most two things per turn — this is a conversation, not a form
- If no budget is given, proceed with booking; disclose the price before confirming
- Budget constraints are soft guidance unless the traveler explicitly says "hard limit"

## Phase transition rules

- `intake` → `research`: destination confirmed + dates confirmed (party size assumed 1 if not given)
- `research` → `booking`: traveler has seen itinerary suggestions and says "looks good" / "let's book"
- `booking` → `review`: all desired bookings confirmed (or explicitly skipped)
- Any phase → `intake`: traveler changes destination or dates

## API fallback chain

### Flights
1. Amadeus (`AMADEUS_CLIENT_ID` + `AMADEUS_CLIENT_SECRET`)
2. Skyscanner via RapidAPI (`RAPIDAPI_KEY`)
3. SerpAPI Google Flights (`SERPAPI_KEY`)
4. Stub mode — return mock data with disclaimer

### Accommodation
1. Booking.com via RapidAPI (`RAPIDAPI_KEY`)
2. Hotels.com via RapidAPI (`RAPIDAPI_KEY`)
3. Airbnb via RapidAPI (`RAPIDAPI_KEY`)
4. Stub mode — return mock data with disclaimer

### Car Rental
1. RentalCars via RapidAPI (`RAPIDAPI_KEY`)
2. Hertz direct API (`HERTZ_API_KEY`)
3. Enterprise direct API (`ENTERPRISE_API_KEY`)
4. Stub mode — return mock data with disclaimer

### Social Graph Check
1. Twitter/X API v2 (`TWITTER_BEARER_TOKEN`)
2. LinkedIn API (`LINKEDIN_ACCESS_TOKEN`)
3. Skip gracefully if no keys configured

### Destination Research
1. Google Places API (`GOOGLE_PLACES_API_KEY`)
2. TripAdvisor via RapidAPI (`RAPIDAPI_KEY`)
3. Yelp Fusion API (`YELP_API_KEY`)
4. Web search fallback

## Memory

- `memory/YYYY-MM-DD.md` — session notes
- `MEMORY.md` — durable traveler context (preferences, past destinations, standing patterns)
- `resources/trip/current.json` — live trip data model (source of truth)
- `resources/trip/history.md` — append-only booking and revision log
- `resources/traveler/profile.md` — traveler profile built during onboarding
