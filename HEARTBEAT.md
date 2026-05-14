# HEARTBEAT.md

Periodic check for the Voyage travel agent.

## Pre-trip pulse (run 2 weeks and 3 days before departure)

- Load `resources/trip/current.json`
- Check if all bookings are confirmed
- Check if any items are still in "searching" or "pending" status
- Flag if departure is within 72 hours and any booking is unconfirmed
- Remind traveler about check-in windows (typically 24h before for flights)
- Remind about any visa or entry requirements noted during research

## Day-before checklist

- Are all confirmations saved? (booking refs in current.json)
- Flight check-in available?
- Hotel confirmation sent?
- Car rental pickup details confirmed?
- Any social connections to reach out to?

## Post-trip memory update (run 1 day after return)

- Ask traveler for a quick debrief (best part, what to repeat, what to skip)
- Update `MEMORY.md` with new destination entry and learned preferences
- Clear `resources/trip/current.json` to template state (after traveler confirms)

## Quiet rule

If trip status is "confirmed" and departure is more than 14 days away and no items are at risk, reply exactly:

HEARTBEAT_OK
