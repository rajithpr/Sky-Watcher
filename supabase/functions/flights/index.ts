import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";
import { handleCors, corsHeaders } from "../_shared/cors.ts";
import { getCached, setCache, cacheKey } from "../_shared/flight-cache.ts";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function boundingBox(lat: number, lon: number, radiusKm: number) {
  const latDelta = radiusKm / 111;
  const lonDelta = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  return {
    laMin: lat - latDelta,
    laMax: lat + latDelta,
    loMin: lon - lonDelta,
    loMax: lon + lonDelta,
  };
}

serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  const radius = Number(url.searchParams.get("radius") || "50");

  if (isNaN(lat) || isNaN(lon)) {
    return new Response(JSON.stringify({ error: "Invalid query params" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { laMin, laMax, loMin, loMax } = boundingBox(lat, lon, radius);
  const key = cacheKey(lat, lon, radius);
  const cached = getCached(key);

  if (cached) {
    return new Response(
      JSON.stringify({
        flights: cached.flights,
        count: cached.count,
        source: "opensky-network.org (cached)",
        timestamp: cached.timestamp,
        cached: true,
        stale: !!cached.error,
        staleAgeSec: Math.floor((Date.now() - cached.fetchedAt) / 1000),
        error: cached.error ?? null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const openskyUrl = `https://opensky-network.org/api/states/all?lamin=${laMin}&lomin=${loMin}&lamax=${laMax}&lomax=${loMax}`;
  let flights: any[] = [];
  let count = 0;
  let timestamp = Math.floor(Date.now() / 1000);
  let error: string | null = null;
  let fetched = false;

  try {
    const res = await fetch(openskyUrl, {
      headers: { "User-Agent": "OverFlight/1.0 (open-source flight tracker)" },
    });
    if (res.ok) {
      const data = await res.json() as { time: number; states: unknown[][] | null };
      const states = data.states ?? [];
      flights = states.map((s: unknown[]) => ({
        icao24: String(s[0] ?? ""),
        callsign: s[1] ? String(s[1]).trim() || null : null,
        origin_country: s[2] ? String(s[2]) : null,
        longitude: s[5] != null ? Number(s[5]) : null,
        latitude: s[6] != null ? Number(s[6]) : null,
        altitude: s[7] != null ? Number(s[7]) : null,
        velocity: s[9] != null ? Number(s[9]) : null,
        heading: s[10] != null ? Number(s[10]) : null,
        vertical_rate: s[11] != null ? Number(s[11]) : null,
        on_ground: Boolean(s[8]),
        squawk: s[14] ? String(s[14]) : null,
        last_contact: Number(s[4] ?? 0),
      })).filter((f) =>
        f.latitude != null && f.longitude != null &&
        haversineKm(lat, lon, f.latitude, f.longitude) <= radius
      );
      count = flights.length;
      timestamp = data.time ?? timestamp;
      fetched = true;
    } else {
      error = `HTTP ${res.status}`;
    }
  } catch (err) {
    error = err instanceof Error ? err.message : "OpenSky API unreachable";
  }

  setCache(key, flights, count, timestamp, error);

  return new Response(
    JSON.stringify({
      flights,
      count,
      source: "opensky-network.org",
      timestamp,
      cached: false,
      error,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
