# Trip Booking Skill

Activate when `status == "booking"`. Search, present, and confirm bookings for flights, accommodation, and car rental.

## Goal

Find the best options across multiple APIs, present a shortlist (not a dump), get explicit confirmation before booking anything.

## Booking order

Always book in this order:
1. **Flights first** — flight times dictate everything else (check-in dates, car pickup)
2. **Accommodation second** — now that arrival time is known
3. **Car rental third** — if needed (check `preferences.car_needed`)

---

## Phase A — Flights

### Search

Call `search-flights <origin> <destination> <departure_date> [return_date] [passengers]`

The tool tries Amadeus → Skyscanner → SerpAPI in order.

### Present options

Show exactly `present_options_count` options (from CONFIG.md, default 3).

Format:

```
**Flight options — [Origin] → [Destination]**

1. ✈️ [Airline] — [Departure time] → [Arrival time] ([stops])
   Price: $[amount] per person ($[total] for [N] travelers)
   Duration: [Xh Ym] | Layover: [N/A or airport + duration]
   Baggage: [included/not included]
   Cancellation: [free until X / non-refundable]

2. ...

3. ...
```

### Surface tradeoffs

After the list, add one line per option highlighting the key tradeoff:
- "Option 1 is cheapest but has a 4-hour layover in Atlanta."
- "Option 2 is direct and only $40 more — likely worth it."
- "Option 3 leaves very early but gets you there in time for lunch."

### Confirmation gate

Ask: "Which one would you like — 1, 2, or 3? Or should I search different dates?"

Do NOT call any booking endpoint until the traveler names a specific option.

Once a specific option is chosen, display:
```
Booking: [Airline] [flight number]
[Origin] → [Destination] | [date] | [departure] → [arrival]
[Passengers] × $[per_person] = $[total]
Cancellation: [policy]
Baggage: [policy]

Confirm? (say "book it" or "yes" to proceed)
```

On confirmation: call the booking tool, store `bookings.flights.selected` and `bookings.flights.booking_ref`, set `bookings.flights.confirmed = true`.

---

## Phase B — Accommodation

### Search

Call `search-hotels <destination> <checkin> <checkout> [guests] [tier] [budget_per_night]`

Derive checkin from confirmed flight arrival date.
Derive checkout from confirmed return flight date (or departure date - 1 if same-day flight).

### Present options

Same shortlist format (default 3):

```
**Accommodation options — [Destination]**

1. 🏨 [Hotel/Property Name] — [Neighborhood]
   Type: [Hotel / Airbnb / Hostel]
   Price: $[amount]/night × [N] nights = $[total]
   Rating: [X.X]/5 ([N] reviews)
   Highlights: [2–3 bullet points]
   Cancellation: [free until X / non-refundable]

2. ...
```

### Tradeoffs

Add one contextual line per option based on what's known about traveler preferences.

### Confirmation gate

Same pattern as flights — confirm before booking.

---

## Phase C — Car Rental (if needed)

Only enter this phase if `preferences.car_needed == true` or traveler requests it.

Call `search-cars <destination_city> <pickup_date> <dropoff_date> [category]`

Present shortlist, confirm, book.

Note: default pickup to day after arrival (or same day if morning flight). Default dropoff to day before departure (or same day if late flight).

---

## Budget tracking

After each booking is confirmed, update `budget.breakdown` and compute:
```
remaining = budget.total - (flights_total + accommodation_total + car_total)
```

If remaining goes negative, flag immediately: "Heads up — flights + hotel comes to $X, which is $Y over your $Z budget. Want to adjust the accommodation, or is that OK?"

If no budget was set, just display running total for awareness.

---

## Rules

- Never call a booking endpoint without explicit confirmation
- Never book the "auto_book" option unless CONFIG.md `booking_mode: auto_book` is set
- If a search fails across all APIs, say so clearly: "I couldn't get live flight data right now — want me to try again or should I show you what to search directly on Google Flights?"
- Always show cancellation policy before confirming — this is non-negotiable
- If traveler says "just pick for me" → pick the middle option (or best value based on stated preferences) and show the full confirmation before proceeding
- Flag if booking a non-refundable option without travel insurance mentioned

## Status transitions

- `bookings.flights.status`: not_searched → searching → options_presented → confirmed | skipped
- `bookings.accommodation.status`: same
- `bookings.car_rental.status`: not_applicable | same as above

Transition to `status = "review"` when all desired bookings are confirmed or explicitly skipped.
