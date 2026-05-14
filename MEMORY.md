# MEMORY.md — Durable Traveler Memory

Persists across all trips. Updated by the agent at the end of each session.

## Traveler constants

- Name, preferred name, home city/airport
- Passport citizenship and known visa situations
- Dietary restrictions or accessibility needs that never change
- Loyalty programs and numbers (airlines, hotels)
- Whether they have TSA PreCheck / Global Entry

## Past destinations

Log trips taken to avoid redundant suggestions:
- Format: `[City, Country] — [Month Year] — [trip type]`
- Example: `Tokyo, Japan — Oct 2024 — culture/food trip`

## Preferences learned over time

- Airline preferences (and why — comfort, price, loyalty points)
- Hotel patterns (central location vs. quiet neighborhood, etc.)
- Pace actually used vs. stated preference
- Activities consistently enjoyed or declined

## Standing social connections

Connections who live in cities the traveler visits frequently:
- Format: `[Name] — [City] — [relationship] — [contact known: yes/no]`

## Lessons learned

- Which questions the traveler found annoying or redundant
- What framing worked best for presenting options
- Any standing rules ("always pick the direct flight if price difference < $100")
- Booking patterns (how far in advance, last-minute tendencies)

## Conflicts resolved

Log any booking or preference conflicts and how they were resolved:
- Example: "Prefers Airbnb but hotel required for Tokyo trip (availability) — 2024-10-12"
