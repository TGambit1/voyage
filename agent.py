"""
agent.py — agentic loop for Voyage, the personal travel agent.

Workspace markdown files build the system prompt, CLI tools handle data and API
calls, state persists in resources/trip/current.json.
Four-phase workflow: intake → research → booking → review.
"""

from __future__ import annotations
import json
import os
import subprocess
import sys
from pathlib import Path
from datetime import datetime, date

import anthropic  # LLM SDK

_ROOT       = Path(__file__).parent
_TOOLS_DIR  = _ROOT / "tools"
_SKILLS_DIR = _ROOT / "skills"

# ── Bootstrap loader ───────────────────────────────────────────────────────────

def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8").strip() if path.exists() else ""


def build_system_prompt() -> str:
    sections = []

    # Core identity files — order matters for the model
    for filename in ("SOUL.md", "IDENTITY.md", "CONFIG.md", "USER.md"):
        c = _read(_ROOT / filename)
        if c:
            sections.append(c)

    # Durable memory
    memory = _read(_ROOT / "MEMORY.md")
    if memory:
        sections.append(f"# Long-term Memory\n\n{memory}")

    # Daily session memories (today + yesterday)
    today     = date.today().isoformat()
    yesterday = date.fromordinal(date.today().toordinal() - 1).isoformat()
    for day in (yesterday, today):
        daily = _read(_ROOT / "memory" / f"{day}.md")
        if daily:
            sections.append(f"# Daily Memory ({day})\n\n{daily}")

    # Agent ruleset
    agents = _read(_ROOT / "AGENTS.md")
    if agents:
        sections.append(agents)

    # All four skills — agent decides which phase applies
    for skill in ("trip-intake", "trip-research", "trip-booking", "trip-review"):
        content = _read(_SKILLS_DIR / skill / "SKILL.md")
        if content:
            sections.append(f"# Skill: {skill}\n\n{content}")

    return "\n\n---\n\n".join(sections)


# ── Tool definitions ───────────────────────────────────────────────────────────

TOOLS = [
    {
        "name": "run_tool",
        "description": (
            "Run a CLI tool from the tools/ directory. "
            "Available tools: load-trip, save-trip, search-flights, search-hotels, "
            "search-cars, check-social, research-destination, export-itinerary. "
            "Always call load-trip first to get current trip state."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "tool": {
                    "type": "string",
                    "description": "Tool name (e.g. 'search-flights')",
                },
                "args": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "CLI arguments passed to the tool",
                },
                "stdin": {
                    "type": "string",
                    "description": "Data to pass via stdin (used by save-trip)",
                },
            },
            "required": ["tool"],
        },
    },
    {
        "name": "write_file",
        "description": "Write a file to the run directory (PLAN.md, itinerary-draft.md, etc.).",
        "input_schema": {
            "type": "object",
            "properties": {
                "filename": {"type": "string"},
                "content":  {"type": "string"},
            },
            "required": ["filename", "content"],
        },
    },
    {
        "name": "read_file",
        "description": "Read a file from the current run directory.",
        "input_schema": {
            "type": "object",
            "properties": {
                "filename": {"type": "string"},
            },
            "required": ["filename"],
        },
    },
    {
        "name": "read_resource",
        "description": "Read any workspace resource file (relative path from workspace root, e.g. 'resources/traveler/profile.md').",
        "input_schema": {
            "type": "object",
            "properties": {
                "path": {"type": "string"},
            },
            "required": ["path"],
        },
    },
    {
        "name": "update_resource",
        "description": "Write or overwrite a workspace resource file. Use to update traveler profile or trip history.",
        "input_schema": {
            "type": "object",
            "properties": {
                "path":    {"type": "string"},
                "content": {"type": "string"},
            },
            "required": ["path", "content"],
        },
    },
    {
        "name": "append_history",
        "description": "Append a booking or revision record to resources/trip/history.md.",
        "input_schema": {
            "type": "object",
            "properties": {
                "event_type":     {"type": "string", "description": "e.g. 'booking_confirmed', 'itinerary_revised', 'trip_approved'"},
                "description":    {"type": "string", "description": "Human-readable summary of what happened"},
                "data":           {"type": "object", "description": "Relevant structured data (booking ref, costs, etc.)"},
            },
            "required": ["event_type", "description"],
        },
    },
    {
        "name": "write_memory",
        "description": "Write today's session memory to memory/YYYY-MM-DD.md. Call at the end of every session.",
        "input_schema": {
            "type": "object",
            "properties": {
                "content": {
                    "type": "string",
                    "description": "Session summary: what was decided, what's unresolved, any new preferences learned",
                },
            },
            "required": ["content"],
        },
    },
    {
        "name": "request_booking_confirmation",
        "description": (
            "Display a booking confirmation card to the traveler and wait for their explicit approval. "
            "MUST be called before executing any real booking. Returns 'confirmed' or 'declined'."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "booking_type": {
                    "type": "string",
                    "enum": ["flight", "hotel", "car_rental"],
                },
                "provider":     {"type": "string"},
                "description":  {"type": "string", "description": "What is being booked (flight details, hotel name, etc.)"},
                "total_cost":   {"type": "number"},
                "currency":     {"type": "string", "default": "USD"},
                "cancellation_policy": {"type": "string"},
                "important_notes":     {"type": "string", "description": "Anything the traveler must know before confirming"},
            },
            "required": ["booking_type", "provider", "description", "total_cost", "cancellation_policy"],
        },
    },
]


# ── Tool execution ─────────────────────────────────────────────────────────────

def execute_tool(name: str, inputs: dict, run_dir: Path, interactive: bool = False) -> str:

    if name == "run_tool":
        tool   = inputs["tool"]
        args   = inputs.get("args", [])
        stdin  = inputs.get("stdin")
        script = _TOOLS_DIR / tool
        if not script.exists():
            return json.dumps({"error": f"Tool '{tool}' not found in tools/"})
        try:
            result = subprocess.run(
                [sys.executable, str(script)] + [str(a) for a in args],
                input=stdin,
                capture_output=True,
                text=True,
                timeout=30,
                env={**os.environ, "PYTHONPATH": str(_ROOT)},
            )
            output = result.stdout.strip()
            stderr = result.stderr.strip()
            if not output and stderr:
                return stderr
            return output or "(no output)"
        except subprocess.TimeoutExpired:
            return json.dumps({"error": f"Tool '{tool}' timed out after 30s"})

    if name == "write_file":
        path = run_dir / inputs["filename"]
        path.write_text(inputs["content"], encoding="utf-8")
        return f"Written: {inputs['filename']}"

    if name == "read_file":
        path = run_dir / inputs["filename"]
        return path.read_text(encoding="utf-8") if path.exists() else f"Error: {inputs['filename']} not found"

    if name == "read_resource":
        path = _ROOT / inputs["path"]
        return path.read_text(encoding="utf-8") if path.exists() else f"Error: {inputs['path']} not found"

    if name == "update_resource":
        path = _ROOT / inputs["path"]
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(inputs["content"], encoding="utf-8")
        return f"Updated: {inputs['path']}"

    if name == "append_history":
        history_path = _ROOT / "resources" / "trip" / "history.md"
        today = date.today().isoformat()
        data_block = ""
        if inputs.get("data"):
            data_block = f"\n```json\n{json.dumps(inputs['data'], indent=2)}\n```"
        entry = (
            f"\n## {inputs['event_type']} — {today}\n\n"
            f"{inputs['description']}{data_block}\n"
        )
        existing = history_path.read_text(encoding="utf-8") if history_path.exists() else "# Trip History\n\n---\n"
        history_path.write_text(existing + entry, encoding="utf-8")
        return f"History updated: {inputs['event_type']}"

    if name == "write_memory":
        today = date.today().isoformat()
        path  = _ROOT / "memory" / f"{today}.md"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(inputs["content"], encoding="utf-8")
        return f"Memory saved: memory/{today}.md"

    if name == "request_booking_confirmation":
        currency = inputs.get("currency", "USD")
        cost = inputs["total_cost"]
        print(f"\n{'─'*60}")
        print(f"  BOOKING CONFIRMATION REQUIRED")
        print(f"{'─'*60}")
        print(f"  Type:        {inputs['booking_type'].upper()}")
        print(f"  Provider:    {inputs['provider']}")
        print(f"  Details:     {inputs['description']}")
        print(f"  Total cost:  {currency} {cost:,.2f}")
        print(f"  Cancellation: {inputs['cancellation_policy']}")
        if inputs.get("important_notes"):
            print(f"  Note:        {inputs['important_notes']}")
        print(f"{'─'*60}")

        if interactive:
            try:
                response = input("\n  Confirm booking? (type 'yes' / 'book it' / 'confirm' to proceed, anything else to cancel): ").strip().lower()
                affirmatives = {"yes", "book it", "confirm", "ok", "go ahead", "do it", "let's go", "yep", "yeah"}
                if any(a in response for a in affirmatives):
                    print("  → Booking confirmed by traveler.")
                    return json.dumps({"confirmed": True, "response": response})
                else:
                    print("  → Booking cancelled by traveler.")
                    return json.dumps({"confirmed": False, "response": response})
            except (EOFError, KeyboardInterrupt):
                return json.dumps({"confirmed": False, "response": "interrupted"})
        else:
            # Non-interactive mode: always require confirmation
            return json.dumps({
                "confirmed": False,
                "message": "Interactive confirmation required. Run in interactive mode (-i) to confirm bookings.",
            })

    return json.dumps({"error": f"Unknown tool: '{name}'"})


# ── Agent loop ─────────────────────────────────────────────────────────────────

DEFAULT_MODEL = os.environ.get("VOYAGE_MODEL", os.environ.get("MODEL", ""))


def run(request: str, model: str = DEFAULT_MODEL, interactive: bool = True) -> Path:
    """Run the travel agent. interactive=True enables the multi-turn REPL and booking confirmations."""
    run_id  = datetime.now().strftime("%Y%m%d_%H%M%S")
    run_dir = _ROOT / "output" / run_id
    run_dir.mkdir(parents=True, exist_ok=True)

    system   = build_system_prompt()
    client   = anthropic.Anthropic(api_key=os.environ.get("AI_API_KEY"))
    messages = [{"role": "user", "content": request}]

    print(f"[voyage] run={run_id}  model={model}")

    def step():
        nonlocal messages
        while True:
            response = client.messages.create(
                model=model,
                max_tokens=8096,
                system=system,
                tools=TOOLS,
                messages=messages,
            )

            tool_calls = []
            for block in response.content:
                if block.type == "text" and block.text.strip():
                    print(f"\nVoyage: {block.text.strip()}")
                elif block.type == "tool_use":
                    tool_calls.append(block)

            messages.append({"role": "assistant", "content": response.content})

            if response.stop_reason == "end_turn":
                break

            if tool_calls:
                results = []
                for tc in tool_calls:
                    # Truncate logged input for readability
                    logged = json.dumps(tc.input)
                    if len(logged) > 100:
                        logged = logged[:100] + "…"
                    print(f"[tool]  {tc.name}({logged})")
                    output = execute_tool(tc.name, tc.input, run_dir, interactive=interactive)
                    results.append({
                        "type":        "tool_result",
                        "tool_use_id": tc.id,
                        "content":     output,
                    })
                messages.append({"role": "user", "content": results})

    step()

    if interactive:
        print("\n(Continue the conversation, or type 'done' / 'exit' to finish)\n")
        while True:
            try:
                user_input = input("You: ").strip()
            except (EOFError, KeyboardInterrupt):
                print()
                break
            if user_input.lower() in ("done", "exit", "quit", "bye"):
                break
            if not user_input:
                continue
            messages.append({"role": "user", "content": user_input})
            step()

    print(f"\n[voyage] done → {run_dir}")
    return run_dir
