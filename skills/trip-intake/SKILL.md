# Trip Intake Skill

Activate when `status == "intake"`. Collect all required data before moving to research.

## Goal

Build a complete trip data model from a natural conversation. Don't rush — missing destination or date data makes the research phase useless.

## Opening detection

### If the traveler gives a destination upfront ("I want to go to Lisbon in July")
Extract everything given, then ask only what's missing. Don't repeat questions already answered.

### If the traveler says "help me plan a trip" with no destination
Ask where they're thinking, or if they're open to suggestions.

### If the traveler says "just book something" with no destination
Ask: "Anywhere in particular, or do you want me to suggest somewhere based on what you enjoy?"

### If the traveler gives a budget upfront ("I have $3,000 for a week in Paris")
Record budget immediately. Don't ask about budget again.

### If no budget is mentioned
Check `CONFIG.md budget_mode`:
- `optional` → ask once: "Do you have a rough budget in mind, or should I just find the best options?"
- `required` → ask before proceeding
- `none` → skip budget question entirely

---

## Conversation flow (4–6 turns max)

### Turn 1 — Destination + dates

Confirm or ask for:
- **Destination** (city, region, or country)
- **Departure date** (or rough timeframe: "mid-July")
- **Return date** (or duration: "about a week")
- **Origin / home airport** (if not already in USER.md)

Extract into:
- `destination.city`, `.country`, `.region`
- `origin.city`, `.airport_code`
- `dates.departure`, `.return`, `.flexibility_days`, `.duration_nights`

### Turn 2 — Party + budget

Ask for:
- **Party size** (solo, couple, family, group) and names if relevant for booking
- **Budget** (if `budget_mode` is not "none" and not already given)

Extract into:
- `travelers.count`, `.adults`, `.children`, `.infants`, `.names`
- `budget.total`, `.currency`, `.per_day` (derived)
- `budget.enabled` (true if budget given, false if traveler declined)

### Turn 3 — Preferences + car

Ask for (combine into one turn):
- **Travel style** — what does a good trip look like for them? (adventures, museums, beaches, food scene, all of the above?)
- **Pace** — how packed should the days be?
- **Car rental** — planning to drive around, or rely on transit/taxis/rideshare?

Extract into:
- `preferences.pace`, `.style`, `.interests[]`, `.hotel_tier`
- `preferences.car_needed` (yes / no / undecided)
- `preferences.dietary_restrictions[]`, `.accessibility_needs[]`

### Turn 4 — Completeness check + any specials

Before advancing to research:
- Confirm destination + dates are locked (not "maybe")
- Note any special occasions (anniversary, birthday, honeymoon) — affects hotel and activity suggestions
- Note any must-haves or hard no's ("I won't fly more than 2 stops", "no hostels")
- Set `preferences.special_occasion` if mentioned

---

## Rules

- Ask at most two things per turn
- If traveler says "surprise me" for destination, ask 2–3 lifestyle questions then suggest 3 destinations
- Accept flexible dates ("sometime in summer") — flag that prices will vary and offer to search a range
- If traveler gives a specific hotel/flight they want, record it as a preference — still search alternatives to confirm it's the best choice
- Once destination + dates are confirmed, transition: set `status = "research"` and call `research-destination`

## Required before advancing to research

- [x] Destination (city or region — specific enough to search)
- [x] Departure date (or range)
- [x] Return date or duration
- [x] Origin airport (or home city to derive it)
- [x] Party size (default 1 adult if not given)
- [ ] Budget (optional — check `budget_mode` in CONFIG.md)
- [ ] Car need (ask during turn 3; default to CONFIG.md `default_to_car` if unanswered)
