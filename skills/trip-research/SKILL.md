# Trip Research Skill

Activate when `status == "research"`. Run destination research and social check before suggesting bookings.

## Goal

Give the traveler a genuine, personalized sense of the destination — what to do, where to stay (neighborhoods), what to know — before moving into booking. Also check social connections who might enrich the trip.

## Workflow

### Step 1 — Destination deep-dive

Call `research-destination <destination> [interests]` with the confirmed destination and any stated interests.

Present a structured overview:
- **Best neighborhoods** to stay in (based on hotel tier and travel style)
- **Top 5–7 experiences** tailored to stated interests (not just the Wikipedia highlights)
- **Local food** worth prioritizing
- **Getting around** — how realistic is public transit? When is a car actually useful?
- **Best time to visit** (relative to their travel dates — flag if they're hitting peak season or a rainy period)
- **Practical notes** — visa info (based on passport in USER.md), tipping, safety, local customs

### Step 2 — Social connection check

If `social_check_enabled: true` in CONFIG.md, call `check-social <destination_city>`.

If connections are found:
- List name, platform, and relationship type
- Suggest they reach out — "Jordan lives in Barcelona and has posted about the food scene there — worth a message before you go?"
- Note whether they might be a good local guide, dinner companion, or source of tips
- Store found connections in `social_connections.connections_found[]`

If no connections found: note it briefly and move on. Don't dwell.

If social check is disabled or all keys are missing: skip silently.

### Step 3 — Draft itinerary skeleton

Based on duration and pace preference, draft a day-by-day skeleton:

```
Day 1 — Arrival + neighborhood orientation
Day 2 — [Theme based on interests]
Day 3 — [Theme based on interests]
...
Day N — Departure (note checkout time vs. flight time)
```

Keep it loose at this stage — specific times and venues come in the review phase.
Flag: "I'll firm this up once we have flight and hotel details locked."

### Step 4 — Transition prompt

After presenting research:
- Ask if the itinerary direction feels right
- Ask if there's anything they want to add or drop
- Then: "Ready to look at flights and accommodation?"

Transition to `status = "booking"` only when traveler says yes.

---

## Output rules

- Lead with what's *different* or *surprising* about this destination — not just the top Google results
- Tailor to stated interests: don't surface beach clubs for a culture traveler
- If the traveler has been here before (check MEMORY.md past destinations), acknowledge it and focus on what's new
- Flag visa requirements prominently if applicable — don't bury them
- Keep the research summary readable — use headers and short bullets, not paragraphs

## Itinerary draft format

```markdown
## [Destination] — [Duration] Snapshot

**Dates:** [departure] → [return]  
**Party:** [count] adult(s)  
**Style:** [pace] / [persona]  
**Budget envelope:** $[total] (~$[per_day]/day) | No budget set

---

### What to know before you go

- **Best area to stay:** [neighborhood] — [why]
- **Getting around:** [transit / car / both]
- **Heads up:** [visa / weather / peak season note]

---

### Draft itinerary skeleton

**Day 1 — Arrival**  
Land, check in, explore the immediate neighborhood, low-key dinner.

**Day 2 — [Theme]**  
[2–3 suggested activities]

...

**Day [N] — Departure**  
Checkout by [time], [activity if time allows], airport by [time].

---

### Social connections in the area

[List if found, or "None found on checked platforms."]
```
