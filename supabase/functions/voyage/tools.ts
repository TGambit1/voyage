import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { loadTrip, saveTrip } from "./db.ts";

// ── Tool definitions passed to the Anthropic API ───────────────────────────

export const TOOL_DEFINITIONS = [
  {
    name: "load_trip",
    description: "Load current trip state from the database. Call at the start of every turn.",
    input_schema: {
      type: "object",
      properties: {
        trip_id: { type: "string" },
      },
      required: ["trip_id"],
    },
  },
  {
    name: "save_trip",
    description: "Persist updated trip state back to the database.",
    input_schema: {
      type: "object",
      properties: {
        trip_id: { type: "string" },
        status: { type: "string" },
        trip_data: { type: "object" },
      },
      required: ["trip_id", "trip_data"],
    },
  },
  {
    name: "search_flights",
    description:
      "Search for flights. Tries Amadeus → Skyscanner → SerpAPI in order. Returns up to 5 options.",
    input_schema: {
      type: "object",
      properties: {
        origin: { type: "string", description: "IATA code or city name" },
        destination: { type: "string", description: "IATA code or city name" },
        departure_date: { type: "string", description: "YYYY-MM-DD" },
        return_date: { type: "string", description: "YYYY-MM-DD, omit for one-way" },
        passengers: { type: "number", default: 1 },
      },
      required: ["origin", "destination", "departure_date"],
    },
  },
  {
    name: "search_hotels",
    description:
      "Search for hotels and stays. Tries Booking.com → Airbnb via RapidAPI in order.",
    input_schema: {
      type: "object",
      properties: {
        destination: { type: "string" },
        checkin: { type: "string", description: "YYYY-MM-DD" },
        checkout: { type: "string", description: "YYYY-MM-DD" },
        guests: { type: "number", default: 1 },
        tier: {
          type: "string",
          enum: ["budget", "midrange", "luxury", "any"],
          default: "any",
        },
        max_per_night: { type: "number" },
      },
      required: ["destination", "checkin", "checkout"],
    },
  },
  {
    name: "search_cars",
    description: "Search for car rentals via RapidAPI.",
    input_schema: {
      type: "object",
      properties: {
        location: { type: "string" },
        pickup_date: { type: "string", description: "YYYY-MM-DD" },
        dropoff_date: { type: "string", description: "YYYY-MM-DD" },
        category: {
          type: "string",
          enum: ["economy", "compact", "midsize", "fullsize", "suv", "luxury", "van"],
          default: "economy",
        },
      },
      required: ["location", "pickup_date", "dropoff_date"],
    },
  },
  {
    name: "research_destination",
    description:
      "Research a destination — highlights, neighborhoods, restaurants, tips. Tries Google Places → Yelp.",
    input_schema: {
      type: "object",
      properties: {
        destination: { type: "string" },
        interests: {
          type: "array",
          items: { type: "string" },
          description: "e.g. ['food', 'history', 'beaches']",
        },
      },
      required: ["destination"],
    },
  },
  {
    name: "check_social",
    description: "Check Twitter/X for connections near the destination city.",
    input_schema: {
      type: "object",
      properties: {
        destination_city: { type: "string" },
      },
      required: ["destination_city"],
    },
  },
  {
    name: "export_itinerary",
    description: "Render the current trip as a clean markdown itinerary string.",
    input_schema: {
      type: "object",
      properties: {
        trip_id: { type: "string" },
      },
      required: ["trip_id"],
    },
  },
];

// ── Tool execution ─────────────────────────────────────────────────────────

export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  supabase: SupabaseClient,
): Promise<string> {
  switch (name) {
    case "load_trip":
      return await toolLoadTrip(supabase, input.trip_id as string);
    case "save_trip":
      return await toolSaveTrip(supabase, input);
    case "search_flights":
      return await toolSearchFlights(input);
    case "search_hotels":
      return await toolSearchHotels(input);
    case "search_cars":
      return await toolSearchCars(input);
    case "research_destination":
      return await toolResearchDestination(input);
    case "check_social":
      return await toolCheckSocial(input);
    case "export_itinerary":
      return await toolExportItinerary(supabase, input.trip_id as string);
    default:
      return JSON.stringify({ error: `Unknown tool: ${name}` });
  }
}

// ── Individual tool implementations ───────────────────────────────────────

async function toolLoadTrip(supabase: SupabaseClient, tripId: string): Promise<string> {
  const trip = await loadTrip(supabase, tripId);
  return trip ? JSON.stringify(trip) : JSON.stringify({ error: "Trip not found" });
}

async function toolSaveTrip(
  supabase: SupabaseClient,
  input: Record<string, unknown>,
): Promise<string> {
  await saveTrip(supabase, input.trip_id as string, {
    status: input.status as string | undefined,
    trip_data: input.trip_data as Record<string, unknown>,
  });
  return JSON.stringify({ ok: true });
}

async function toolSearchFlights(input: Record<string, unknown>): Promise<string> {
  const { origin, destination, departure_date, return_date, passengers = 1 } = input;
  const pax = Number(passengers);
  const errors: string[] = [];

  // Amadeus
  const amadeusResult = await searchAmadeus(
    origin as string,
    destination as string,
    departure_date as string,
    return_date as string | undefined,
    pax,
  );
  if (amadeusResult.ok) return JSON.stringify({ source: "Amadeus", results: amadeusResult.data });
  errors.push(`Amadeus: ${amadeusResult.error}`);

  // Skyscanner via RapidAPI
  const rapidKey = Deno.env.get("RAPIDAPI_KEY");
  if (rapidKey) {
    const skyscannerResult = await searchSkyscanner(
      origin as string,
      destination as string,
      departure_date as string,
      return_date as string | undefined,
      pax,
      rapidKey,
    );
    if (skyscannerResult.ok) {
      return JSON.stringify({ source: "Skyscanner", results: skyscannerResult.data });
    }
    errors.push(`Skyscanner: ${skyscannerResult.error}`);
  }

  // SerpAPI
  const serpKey = Deno.env.get("SERPAPI_KEY");
  if (serpKey) {
    const serpResult = await searchSerpApi(
      origin as string,
      destination as string,
      departure_date as string,
      return_date as string | undefined,
      pax,
      serpKey,
    );
    if (serpResult.ok) return JSON.stringify({ source: "Google Flights", results: serpResult.data });
    errors.push(`SerpAPI: ${serpResult.error}`);
  }

  // Stub fallback
  return JSON.stringify({
    source: "STUB",
    warning: "No flight APIs configured — illustrative data only.",
    api_errors: errors,
    results: stubFlights(origin as string, destination as string, departure_date as string, pax),
  });
}

async function searchAmadeus(
  origin: string,
  dest: string,
  depart: string,
  ret: string | undefined,
  pax: number,
): Promise<{ ok: boolean; data?: unknown[]; error?: string }> {
  const clientId = Deno.env.get("AMADEUS_CLIENT_ID");
  const clientSecret = Deno.env.get("AMADEUS_CLIENT_SECRET");
  if (!clientId || !clientSecret) return { ok: false, error: "AMADEUS keys not configured" };

  try {
    const tokenRes = await fetch("https://test.api.amadeus.com/v1/security/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `grant_type=client_credentials&client_id=${clientId}&client_secret=${clientSecret}`,
    });
    const tokenData = await tokenRes.json();
    const token = tokenData.access_token;
    if (!token) return { ok: false, error: "Failed to get Amadeus token" };

    const params = new URLSearchParams({
      originLocationCode: origin.toUpperCase(),
      destinationLocationCode: dest.toUpperCase(),
      departureDate: depart,
      adults: String(pax),
      max: "5",
      currencyCode: "USD",
    });
    if (ret) params.set("returnDate", ret);

    const res = await fetch(
      `https://test.api.amadeus.com/v2/shopping/flight-offers?${params}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.errors?.[0]?.detail ?? "Amadeus error" };
    return { ok: true, data: data.data?.slice(0, 5) ?? [] };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

async function searchSkyscanner(
  origin: string,
  dest: string,
  depart: string,
  ret: string | undefined,
  pax: number,
  apiKey: string,
): Promise<{ ok: boolean; data?: unknown[]; error?: string }> {
  try {
    const [dy, dm, dd] = depart.split("-").map(Number);
    const legs = [
      { originPlaceId: { iata: origin.toUpperCase() }, destinationPlaceId: { iata: dest.toUpperCase() }, date: { year: dy, month: dm, day: dd } },
    ];
    if (ret) {
      const [ry, rm, rd] = ret.split("-").map(Number);
      legs.push({ originPlaceId: { iata: dest.toUpperCase() }, destinationPlaceId: { iata: origin.toUpperCase() }, date: { year: ry, month: rm, day: rd } });
    }
    const res = await fetch("https://skyscanner-api.p.rapidapi.com/v3e/flights/live/search/create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-rapidapi-host": "skyscanner-api.p.rapidapi.com",
        "x-rapidapi-key": apiKey,
      },
      body: JSON.stringify({ query: { market: "US", locale: "en-US", currency: "USD", queryLegs: legs, adults: pax, cabinClass: "CABIN_CLASS_ECONOMY" } }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: "Skyscanner error" };
    const itineraries = Object.values(data?.content?.results?.itineraries ?? {}).slice(0, 5);
    return { ok: itineraries.length > 0, data: itineraries, error: itineraries.length === 0 ? "No results" : undefined };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

async function searchSerpApi(
  origin: string,
  dest: string,
  depart: string,
  ret: string | undefined,
  pax: number,
  apiKey: string,
): Promise<{ ok: boolean; data?: unknown[]; error?: string }> {
  try {
    const params = new URLSearchParams({
      engine: "google_flights",
      departure_id: origin.toUpperCase(),
      arrival_id: dest.toUpperCase(),
      outbound_date: depart,
      currency: "USD",
      hl: "en",
      adults: String(pax),
      api_key: apiKey,
    });
    if (ret) { params.set("return_date", ret); params.set("type", "1"); }
    const res = await fetch(`https://serpapi.com/search?${params}`);
    const data = await res.json();
    const flights = data.best_flights ?? data.other_flights ?? [];
    return { ok: flights.length > 0, data: flights.slice(0, 5), error: flights.length === 0 ? "No results" : undefined };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

function stubFlights(origin: string, dest: string, depart: string, pax: number) {
  return [
    { airline: "Delta", flight_number: "DL408", departure: `${depart}T08:15`, arrival: `${depart}T14:30`, stops: 0, duration: "6h 15m", price_per_person: 342, total_price: 342 * pax, cancellation_policy: "Non-refundable", source: "STUB" },
    { airline: "United", flight_number: "UA892", departure: `${depart}T11:00`, arrival: `${depart}T21:45`, stops: 1, layover: "ORD", duration: "10h 45m", price_per_person: 278, total_price: 278 * pax, baggage_included: true, cancellation_policy: "Free within 24h", source: "STUB" },
    { airline: "American", flight_number: "AA174", departure: `${depart}T16:45`, arrival: `${depart}T23:00`, stops: 0, duration: "6h 15m", price_per_person: 398, total_price: 398 * pax, baggage_included: true, cancellation_policy: "Free within 24h", source: "STUB" },
  ];
}

async function toolSearchHotels(input: Record<string, unknown>): Promise<string> {
  const { destination, checkin, checkout, guests = 1, tier = "any", max_per_night } = input;
  const rapidKey = Deno.env.get("RAPIDAPI_KEY");

  if (rapidKey) {
    try {
      // Resolve destination ID via Booking.com
      const destRes = await fetch(
        `https://booking-com15.p.rapidapi.com/api/v1/hotels/searchDestination?query=${encodeURIComponent(destination as string)}&languagecode=en-us`,
        { headers: { "x-rapidapi-host": "booking-com15.p.rapidapi.com", "x-rapidapi-key": rapidKey } },
      );
      const destData = await destRes.json();
      const destId = destData?.data?.[0]?.dest_id;
      const destType = destData?.data?.[0]?.search_type ?? "city";

      if (destId) {
        const params = new URLSearchParams({
          dest_id: destId,
          search_type: destType,
          arrival_date: checkin as string,
          departure_date: checkout as string,
          adults: String(guests),
          room_qty: "1",
          currency_code: "USD",
          sort_by: "popularity",
        });
        if (max_per_night) params.set("price_filter_max", String(max_per_night));

        const hotelRes = await fetch(
          `https://booking-com15.p.rapidapi.com/api/v1/hotels/searchHotels?${params}`,
          { headers: { "x-rapidapi-host": "booking-com15.p.rapidapi.com", "x-rapidapi-key": rapidKey } },
        );
        const hotelData = await hotelRes.json();
        const hotels = hotelData?.data?.hotels?.slice(0, 5);
        if (hotels?.length) {
          return JSON.stringify({ source: "Booking.com", results: hotels });
        }
      }
    } catch (_) { /* fall through to stub */ }
  }

  // Stub fallback
  const nights = Math.round((new Date(checkout as string).getTime() - new Date(checkin as string).getTime()) / 86400000);
  return JSON.stringify({
    source: "STUB",
    warning: "No hotel APIs configured — illustrative data only.",
    results: [
      { name: `Central Hotel ${destination}`, neighborhood: "City Center", stars: 3, review_score: 8.4, price_per_night: 125, total_price: 125 * nights, nights, checkin, checkout, cancellation_policy: "Free cancellation 48h before", source: "STUB" },
      { name: `Old Town Apartments`, neighborhood: "Old Town", type: "Entire apartment", rating: 4.8, price_per_night: 89, total_price: 89 * nights, nights, checkin, checkout, cancellation_policy: "Moderate — free 5 days before", source: "STUB" },
      { name: `Grand Palace Hotel`, neighborhood: "Upscale District", stars: 5, review_score: 9.1, price_per_night: 285, total_price: 285 * nights, nights, checkin, checkout, cancellation_policy: "Non-refundable", source: "STUB" },
    ],
  });
}

async function toolSearchCars(input: Record<string, unknown>): Promise<string> {
  const { location, pickup_date, dropoff_date, category = "economy" } = input;
  const rapidKey = Deno.env.get("RAPIDAPI_KEY");
  const days = Math.round((new Date(dropoff_date as string).getTime() - new Date(pickup_date as string).getTime()) / 86400000);

  if (rapidKey) {
    try {
      const res = await fetch(
        `https://rentalcars.p.rapidapi.com/v2/cars?pickupLocation=${encodeURIComponent(location as string)}&pickupDate=${pickup_date}&dropoffDate=${dropoff_date}&driverAge=30&currency=USD`,
        { headers: { "x-rapidapi-host": "rentalcars.p.rapidapi.com", "x-rapidapi-key": rapidKey } },
      );
      const data = await res.json();
      const cars = (data?.cars ?? data?.results ?? []).slice(0, 5);
      if (cars.length) return JSON.stringify({ source: "RentalCars", results: cars });
    } catch (_) { /* fall through */ }
  }

  return JSON.stringify({
    source: "STUB",
    warning: "No car rental APIs configured — illustrative data only.",
    results: [
      { provider: "Hertz", car_name: "Toyota Corolla or similar", category: "Compact", seats: 5, transmission: "Automatic", price_per_day: 48, total_price: 48 * days, days, pickup: pickup_date, dropoff: dropoff_date, included: "Unlimited mileage", cancellation_policy: "Free cancellation", source: "STUB" },
      { provider: "Enterprise", car_name: "Toyota RAV4 or similar", category: "SUV", seats: 5, transmission: "Automatic", price_per_day: 72, total_price: 72 * days, days, pickup: pickup_date, dropoff: dropoff_date, included: "250 miles/day", cancellation_policy: "Free up to 24h before", source: "STUB" },
      { provider: "Avis", car_name: "Ford Mustang or similar", category: "Luxury", seats: 4, transmission: "Automatic", price_per_day: 118, total_price: 118 * days, days, pickup: pickup_date, dropoff: dropoff_date, included: "Unlimited mileage", cancellation_policy: "Non-refundable", source: "STUB" },
    ],
  });
}

async function toolResearchDestination(input: Record<string, unknown>): Promise<string> {
  const { destination, interests = [] } = input;
  const googleKey = Deno.env.get("GOOGLE_PLACES_API_KEY");
  const yelpKey = Deno.env.get("YELP_API_KEY");
  const rapidKey = Deno.env.get("RAPIDAPI_KEY");
  const results: Record<string, unknown> = { destination, interests };

  if (googleKey) {
    try {
      const queries = ["tourist attractions", "top restaurants"];
      for (const q of queries) {
        const res = await fetch(
          `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(`${q} in ${destination as string}`)}&key=${googleKey}&language=en`,
        );
        const data = await res.json();
        const key = q.includes("restaurant") ? "restaurants" : "attractions";
        results[key] = data.results?.slice(0, 5).map((p: Record<string, unknown>) => ({
          name: p.name,
          rating: p.rating,
          address: p.formatted_address,
          types: (p.types as string[])?.slice(0, 3),
        }));
      }
      results.source = "Google Places";
      return JSON.stringify(results);
    } catch (_) { /* fall through */ }
  }

  if (yelpKey) {
    try {
      const res = await fetch(
        `https://api.yelp.com/v3/businesses/search?location=${encodeURIComponent(destination as string)}&sort_by=rating&limit=8`,
        { headers: { Authorization: `Bearer ${yelpKey}` } },
      );
      const data = await res.json();
      if (data.businesses?.length) {
        results.yelp = data.businesses.map((b: Record<string, unknown>) => ({
          name: b.name,
          rating: b.rating,
          review_count: b.review_count,
          price: b.price,
        }));
        results.source = "Yelp";
        return JSON.stringify(results);
      }
    } catch (_) { /* fall through */ }
  }

  // Stub
  return JSON.stringify({
    destination,
    source: "STUB — configure GOOGLE_PLACES_API_KEY or YELP_API_KEY for live data",
    highlights: [
      `Historic city center of ${destination} — walkable and photogenic`,
      "Local food market — best in the morning",
      "Viewpoint with panoramic views — especially good at sunset",
      "Museums in the cultural district (book in advance)",
      `Day trips within 2 hours of ${destination}`,
    ],
    neighborhoods: [
      { name: "Old Town", why_stay: "Central, walkable, close to major sights", hotel_tier: "midrange–luxury" },
      { name: "Local Quarter", why_stay: "Authentic, quieter, better food scene", hotel_tier: "budget–midrange" },
    ],
    getting_around: `Public transit generally works well in ${destination}. A car is optional unless you plan day trips.`,
    local_tips: ["Book major attractions online to skip queues", "Tipping customs vary — research locally", "Tap water drinkability varies — check locally"],
  });
}

async function toolCheckSocial(input: Record<string, unknown>): Promise<string> {
  const { destination_city } = input;
  const bearerToken = Deno.env.get("TWITTER_BEARER_TOKEN");

  if (!bearerToken) {
    return JSON.stringify({
      city: destination_city,
      connections: [],
      message: "TWITTER_BEARER_TOKEN not configured — social check skipped.",
    });
  }

  try {
    const res = await fetch(
      `https://api.twitter.com/2/tweets/search/recent?query=${encodeURIComponent(`"${destination_city as string}" -is:retweet lang:en`)}&max_results=20&tweet.fields=author_id,geo&expansions=author_id&user.fields=name,username,location`,
      { headers: { Authorization: `Bearer ${bearerToken}` } },
    );
    const data = await res.json();
    const users: Record<string, unknown>[] = data?.includes?.users ?? [];
    const connections = users
      .filter((u) => (u.location as string)?.toLowerCase().includes((destination_city as string).toLowerCase()))
      .slice(0, 5)
      .map((u) => ({
        name: u.name,
        username: `@${u.username}`,
        platform: "Twitter/X",
        listed_location: u.location,
        relationship: "public_account",
      }));
    return JSON.stringify({ city: destination_city, total_found: connections.length, connections });
  } catch (e) {
    return JSON.stringify({ city: destination_city, connections: [], error: String(e) });
  }
}

async function toolExportItinerary(supabase: SupabaseClient, tripId: string): Promise<string> {
  const trip = await loadTrip(supabase, tripId);
  if (!trip) return JSON.stringify({ error: "Trip not found" });

  const td = trip.trip_data as Record<string, unknown>;
  const dest = (td.destination as Record<string, string>) ?? {};
  const dates = (td.dates as Record<string, string>) ?? {};
  const bookings = (td.bookings as Record<string, Record<string, unknown>>) ?? {};
  const days = (td.itinerary as Record<string, unknown[]>)?.days ?? [];

  const lines = [
    `# ${dest.city ?? "Unknown"}, ${dest.country ?? ""} — Itinerary`,
    ``,
    `**Dates:** ${dates.departure ?? "TBD"} → ${dates.return ?? "TBD"}`,
    ``,
    `## Bookings`,
    bookings.flights?.confirmed ? `- ✈️ Flights confirmed — Ref: ${bookings.flights.booking_ref}` : "- ✈️ Flights: not yet booked",
    bookings.accommodation?.confirmed ? `- 🏨 Hotel confirmed — Ref: ${bookings.accommodation.booking_ref}` : "- 🏨 Hotel: not yet booked",
    ``,
    `## Day-by-Day`,
    ...days.map((d: Record<string, unknown>) => `### Day ${d.day_number} — ${d.date ?? ""}\n${JSON.stringify(d)}`),
    ``,
    `---`,
    `*Generated by Voyage*`,
  ];

  return JSON.stringify({ markdown: lines.join("\n") });
}
