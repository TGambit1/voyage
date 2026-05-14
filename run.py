#!/usr/bin/env python3
"""
run.py — entry point for Voyage, the personal travel agent.

Usage:
    python3 run.py                                   # Start a new trip session (interactive)
    python3 run.py 'I want to go to Lisbon in July'  # Start with an opening message
    python3 run.py --model <model-id>                # Use a specific model
    python3 run.py --no-interactive 'Plan a trip...' # Single-turn mode (no REPL)
    python3 run.py export [md|pdf]                   # Export the current itinerary
    python3 run.py reset                             # Reset trip state to blank template
    python3 run.py status                            # Show current trip status
    python3 run.py config                            # Show current configuration
    python3 run.py heartbeat                         # Run the pre-trip / periodic check

Environment variables for API keys:
    AI_API_KEY                 (required)
    AMADEUS_CLIENT_ID / AMADEUS_CLIENT_SECRET
    RAPIDAPI_KEY               (Skyscanner, Booking.com, Hotels.com, Airbnb, RentalCars, TripAdvisor)
    SERPAPI_KEY                (Google Flights fallback)
    GOOGLE_PLACES_API_KEY
    YELP_API_KEY
    TWITTER_BEARER_TOKEN
    LINKEDIN_ACCESS_TOKEN
    VOYAGE_MODEL               (override default model)
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from agent import run, DEFAULT_MODEL

_ROOT  = Path(__file__).parent
_TOOLS = _ROOT / "tools"


def check_api_keys() -> None:
    """Warn about missing API keys without blocking startup."""
    missing = []
    if not os.environ.get("AI_API_KEY"):
        print("ERROR: AI_API_KEY is required. Set it and try again.")
        sys.exit(1)

    optional_groups = [
        (["AMADEUS_CLIENT_ID", "AMADEUS_CLIENT_SECRET"], "flight search (Amadeus)"),
        (["RAPIDAPI_KEY"], "flights/hotels/cars (Skyscanner, Booking.com, Airbnb, RentalCars)"),
        (["SERPAPI_KEY"], "Google Flights fallback"),
        (["GOOGLE_PLACES_API_KEY"], "destination research"),
        (["YELP_API_KEY"], "restaurant/activity search"),
        (["TWITTER_BEARER_TOKEN"], "social connection check (Twitter)"),
    ]
    for keys, purpose in optional_groups:
        if not any(os.environ.get(k) for k in keys):
            missing.append(f"  - {purpose}: {' or '.join(keys)}")

    if missing:
        print(f"[voyage] Running in partial mode — some features will use stub data.")
        print(f"[voyage] To enable live data, set these env vars:")
        for m in missing:
            print(m)
        print()


def print_status() -> None:
    path = _ROOT / "resources" / "trip" / "current.json"
    if not path.exists():
        print("No trip found. Run `python3 run.py` to start.")
        return

    trip = json.loads(path.read_text())
    dest = trip.get("destination", {})
    dates = trip.get("dates", {})
    bookings = trip.get("bookings", {})
    budget = trip.get("budget", {})

    city = dest.get("city") or "Not set"
    country = dest.get("country") or ""
    destination = f"{city}, {country}".strip(", ")

    print(f"Status:       {trip.get('status')}")
    print(f"Destination:  {destination}")
    print(f"Departure:    {dates.get('departure') or 'Not set'}")
    print(f"Return:       {dates.get('return') or 'Not set'}")
    print(f"Travelers:    {trip.get('travelers', {}).get('count', 1)}")
    print(f"Budget:       {'$' + str(trip['budget']['total']) if budget.get('total') else 'Not set'}")
    print()

    for component, label in [("flights", "Flights"), ("accommodation", "Accommodation"), ("car_rental", "Car rental")]:
        b = bookings.get(component, {})
        status = b.get("status", "unknown")
        ref = b.get("booking_ref")
        print(f"{label:15} {status}" + (f"  [ref: {ref}]" if ref else ""))

    print(f"\nRevision:     {trip.get('revision', 0)}")
    print(f"Last updated: {trip.get('last_updated') or 'never'}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Voyage — personal AI travel agent",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    sub = parser.add_subparsers(dest="command")

    run_p = sub.add_parser("run", help="Start or continue a trip planning session")
    run_p.add_argument("request", nargs="?", default="Let's plan a trip.", help="Opening message")
    run_p.add_argument("--model", default=DEFAULT_MODEL)
    run_p.add_argument("--no-interactive", "-n", action="store_true", help="Single-turn mode (no REPL)")

    export_p = sub.add_parser("export", help="Export current itinerary")
    export_p.add_argument("format", nargs="?", default="md", choices=["md", "pdf"])

    sub.add_parser("reset",     help="Reset trip state to empty template")
    sub.add_parser("status",    help="Show current trip status")
    sub.add_parser("config",    help="Show current configuration")
    sub.add_parser("heartbeat", help="Run the periodic trip health check")

    # Bare CLI → run
    if len(sys.argv) > 1 and sys.argv[1] not in ("run", "export", "reset", "status", "config", "heartbeat", "-h", "--help"):
        sys.argv.insert(1, "run")
    elif len(sys.argv) == 1:
        sys.argv.insert(1, "run")

    args = parser.parse_args()

    if args.command == "export":
        subprocess.run([sys.executable, str(_TOOLS / "export-itinerary"), args.format])
        return

    if args.command == "reset":
        template = _ROOT / "resources" / "templates" / "trip.json"
        target   = _ROOT / "resources" / "trip" / "current.json"
        if not template.exists():
            print("Error: template not found.")
            sys.exit(1)
        shutil.copy(template, target)
        print("Trip state reset to empty template.")
        return

    if args.command == "status":
        print_status()
        return

    if args.command == "config":
        config_path = _ROOT / "CONFIG.md"
        if config_path.exists():
            print(config_path.read_text())
        else:
            print("CONFIG.md not found.")
        return

    if args.command == "heartbeat":
        check_api_keys()
        heartbeat_request = (
            "Run a heartbeat check: load the current trip state and check if "
            "all bookings are confirmed, if departure is within 14 days, "
            "and if any items need attention. Follow HEARTBEAT.md protocol."
        )
        run(request=heartbeat_request, model=DEFAULT_MODEL, interactive=False)
        return

    check_api_keys()
    interactive = not getattr(args, "no_interactive", False)
    run_dir = run(
        request=args.request,
        model=getattr(args, "model", DEFAULT_MODEL),
        interactive=interactive,
    )

    # Auto-display itinerary draft if written
    for filename in ("itinerary-draft.md", "itinerary-final.md"):
        draft = run_dir / filename
        if draft.exists():
            print("\n" + "=" * 60)
            print(draft.read_text())
            print("=" * 60)
            break


if __name__ == "__main__":
    main()
