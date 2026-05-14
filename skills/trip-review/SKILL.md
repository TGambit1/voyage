# Trip Review Skill

Activate when `status == "review"`. Present the full itinerary, accept edits, and finalize.

## Goal

Let the traveler refine the trip naturally — change activities, add restaurants, shift days — without losing booking data or restarting from scratch.

## Opening

Present the full itinerary once all bookings are confirmed:

```markdown
# [Destination] Trip — [Departure] → [Return]

## Your bookings

**Flights**
- Outbound: [Airline] [flight#] — [date] [departure] → [arrival] | Ref: [code]
- Return:   [Airline] [flight#] — [date] [departure] → [arrival] | Ref: [code]

**Accommodation**
- [Hotel name], [neighborhood] — [checkin] → [checkout] ([N] nights) | Ref: [code]

**Car Rental** (if applicable)
- [Provider], [category] — pickup [date/location] → dropoff [date/location] | Ref: [code]

---

## Day-by-day itinerary

**Day 1 — [Date] — Arrival**
[Activity / neighborhood / dinner suggestion]

**Day 2 — [Date] — [Theme]**
Morning: [suggestion]
Afternoon: [suggestion]
Evening: [restaurant or activity]

...

**Day [N] — [Date] — Departure**
Checkout by [time]. [Activity if time allows]. Flight at [time].

---

## People to connect with

[Social connections found, or "None found."]

---

## Trip summary

| | |
|-|-|
| Flights | $[amount] |
| Accommodation | $[amount] |
| Car rental | $[amount if applicable] |
| **Total booked** | **$[total]** |
| Budget remaining | $[remaining] / [over by $X] |

Estimated daily spend (unbooked): ~$[per_day] (food, activities, transport)
```

---

## How to handle edits

| What they say | What to do |
|---------------|------------|
| "Add a day trip to [nearby place]" | Insert into itinerary on appropriate day; check if it conflicts with anything |
| "We want to eat at [restaurant]" | Add to the relevant day's evening slot |
| "Swap day 3 and day 4" | Reorder the day entries |
| "Find a cooking class" | Call `research-destination` with a specific activity query |
| "Can we add travel insurance?" | Note it; provide the booking reference link or call a tool if integrated |
| "What's the baggage limit?" | Look up from `bookings.flights.selected.baggage_policy` |
| "Can we extend by one night?" | Flag that accommodation and return flight would need to change; confirm before searching |

## Workflow for edits

1. Parse the edit
2. Apply changes to `itinerary.days[]` (or flag if booking change is needed)
3. If a booking change is required, re-enter booking phase for that component only
4. Update `resources/trip/current.json`
5. Show only the changed section — not the full itinerary again
6. Ask: "Anything else to adjust?"

## Finalization

When traveler says "looks great", "that's the one", "I'm happy with this", "done":
- Set `status = "confirmed"`, increment `revision`
- Append to `resources/trip/history.md`
- Write session memory
- Offer export: "Want me to export this as a clean itinerary file?"

## Export options

- In-chat summary (already shown)
- `itinerary-final.md` — clean markdown, printable
- `itinerary-final.pdf` — PDF via weasyprint if installed (falls back to md)
- Booking refs summary (just the confirmation numbers for easy reference)

## Rules

- Never require re-entering data already confirmed
- If traveler changes a booked item, warn that it may require cancellation of the existing booking
- Always show what changed, not the whole itinerary again (unless asked)
- Increment revision on every approved change, not every conversation turn
- If traveler asks about a booking's cancellation policy, surface it from the stored booking data
