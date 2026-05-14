# CONFIG.md — Voyage System Configuration

Edit this file to adjust agent behavior for every session. Changes take effect immediately on next run.

---

## Budget behavior

```
budget_mode: optional
# optional  — ask if they have a budget; proceed without one if they decline
# required  — always collect a budget before researching
# none      — never ask; always book the best reasonable option
```

```
default_currency: USD
```

```
budget_flexibility: soft
# soft  — treat budget as guidance; flag when options exceed it
# hard  — never surface options above budget limit
```

---

## Booking behavior

```
booking_mode: book_on_approval
# research_only   — search and present options but never book
# book_on_approval — book only after explicit traveler confirmation (default, recommended)
# auto_book       — book the top-ranked option automatically (use with caution)
```

```
require_explicit_confirmation: true
# true  — require clear affirmative ("book it", "yes", "confirm") before charging
# false — treat any positive response as confirmation (not recommended)
```

```
present_options_count: 3
# How many flight/hotel/car options to surface per category (1-5)
```

---

## Travel style defaults

```
default_pace: moderate
# slow     — 2-3 activities per day, lots of free time
# moderate — 4-5 activities per day, balanced
# fast     — 6+ activities per day, maximize sightseeing
```

```
default_persona: balanced
# adventure    — hiking, extreme sports, off-the-beaten-path
# culture      — museums, history, local food, arts
# relaxation   — beaches, spas, slow mornings
# business     — efficiency-first, proximity to venues, reliable WiFi
# balanced     — mix based on destination and traveler cues
```

```
default_hotel_tier: any
# budget    — hostels, 2-star, under $80/night
# midrange  — 3-star, $80-$200/night
# luxury    — 4-5 star, $200+/night
# any       — search all tiers, surface best value
```

---

## Car rental defaults

```
default_to_car: ask
# ask      — always ask the traveler if they need a car
# yes      — always include car rental in research
# no       — skip car rental unless traveler asks
```

```
default_car_category: economy
# economy | compact | midsize | fullsize | suv | luxury | van
```

---

## Social graph check

```
social_check_enabled: true
# true  — check if traveler has connections at destination (requires API keys)
# false — skip social check entirely
```

```
social_platforms: twitter,linkedin
# Comma-separated list: twitter, linkedin, instagram
# Platforms with API keys configured will be checked; others skipped silently
```

---

## API configuration

Set API keys as environment variables — never paste them into this file.

Required env vars (set whichever you have; agent falls back gracefully):

  AI_API_KEY                 — required
  AMADEUS_CLIENT_ID          — flight search (primary)
  AMADEUS_CLIENT_SECRET      — flight search (primary)
  RAPIDAPI_KEY               — flights (Skyscanner), hotels (Booking.com/Hotels.com/Airbnb), cars (RentalCars)
  SERPAPI_KEY                — Google Flights fallback
  GOOGLE_PLACES_API_KEY      — destination research (primary)
  YELP_API_KEY               — destination research (secondary)
  TWITTER_BEARER_TOKEN       — social graph check
  LINKEDIN_ACCESS_TOKEN      — social graph check
  HERTZ_API_KEY              — car rental (secondary)
  ENTERPRISE_API_KEY         — car rental (tertiary)

```
api_priority_flights: amadeus,skyscanner,serpapi
api_priority_hotels: booking_com,hotels_com,airbnb
api_priority_cars: rentalcars,hertz,enterprise
```

---

## Persona customization

Edit `SOUL.md` to change Voyage's personality, communication style, or core values.
Edit `IDENTITY.md` to change Voyage's name or role description.
Edit `USER.md` to set standing traveler preferences that persist across all trips.
Edit `MEMORY.md` to seed durable traveler context before the first session.
