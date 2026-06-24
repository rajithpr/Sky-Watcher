import { Router } from "express";
import { db } from "@workspace/db";
import { trackedFlightsTable } from "@workspace/db";
import { eq, desc, like, and, gte, lte, sql, isNotNull } from "drizzle-orm";
import {
  GetNearbyFlightsQueryParams,
  GetFlightHistoryQueryParams,
  GetFlightByIdParams,
  RecordFlightBody,
  ExportFlightsQueryParams,
} from "@workspace/api-zod";

const router = Router();

// ── Simple in-memory cache for OpenSky responses ────────────────────
interface CacheEntry {
  flights: any[];
  count: number;
  timestamp: number;
  fetchedAt: number;
  error?: string | null;
}
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60000; // 60 seconds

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

function cacheKey(lat: number, lon: number, radius: number): string {
  // Round to 2dp so tiny GPS drift doesn't break cache
  return `${lat.toFixed(2)},${lon.toFixed(2)},${radius.toFixed(0)}`;
}

router.get("/flights/nearby", async (req, res) => {
  const parsed = GetNearbyFlightsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query params" });
    return;
  }
  const { lat, lon, radius = 50 } = parsed.data;
  const { laMin, laMax, loMin, loMax } = boundingBox(lat, lon, radius);
  const key = cacheKey(lat, lon, radius);
  const cached = cache.get(key);
  const now = Date.now();

  // If we have any cache entry (success or failure), serve it immediately
  // This prevents request flooding when the source is down
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    const fromCache = cached.error ? " (stale cache)" : " (cached)";
    res.json({
      flights: cached.flights,
      count: cached.count,
      source: "opensky-network.org" + fromCache,
      timestamp: cached.timestamp,
      cached: true,
      stale: !!cached.error,
      staleAgeSec: Math.floor((now - cached.fetchedAt) / 1000),
      error: cached.error ?? null,
    });
    return;
  }

  // Try to fetch fresh data
  const url = `https://opensky-network.org/api/states/all?lamin=${laMin}&lomin=${loMin}&lamax=${laMax}&lomax=${loMax}`;
  let flights: any[] = [];
  let count = 0;
  let timestamp = Math.floor(Date.now() / 1000);
  let error: string | null = null;
  let fetched = false;

  try {
    let response: Response | null = null;
    let lastError: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        response = await fetch(url, {
          signal: AbortSignal.timeout(8000),
          headers: { "User-Agent": "OverFlight/1.0 (open-source flight tracker)" },
        });
        if (response.ok) break;
        lastError = new Error(`HTTP ${response.status}`);
      } catch (err) {
        lastError = err;
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, attempt * 1000));
        }
      }
    }

    if (response && response.ok) {
      const data = await response.json() as { time: number; states: unknown[][] | null };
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
      })).filter((f) => f.latitude != null && f.longitude != null && haversineKm(lat, lon, f.latitude!, f.longitude!) <= radius);
      count = flights.length;
      timestamp = data.time ?? timestamp;
      fetched = true;
    } else {
      error = lastError instanceof Error ? lastError.message : "OpenSky unavailable";
    }
  } catch (err) {
    error = "OpenSky API unreachable";
    req.log.warn({ err }, "OpenSky fetch failed");
  }

  // If fetch failed but we have stale cache, serve it
  if (!fetched && cached) {
    const ageSec = Math.floor((now - cached.fetchedAt) / 1000);
    res.json({
      flights: cached.flights,
      count: cached.count,
      source: "opensky-network.org (stale cache)",
      timestamp: cached.timestamp,
      cached: true,
      stale: true,
      staleAgeSec: ageSec,
      error: error ?? cached.error ?? null,
    });
    return;
  }

  // ALWAYS cache the result, whether success or failure.
  // When the source is down this prevents every request from timing out.
  cache.set(key, { flights, count, timestamp, fetchedAt: now, error });

  res.json({
    flights,
    count,
    source: "opensky-network.org",
    timestamp,
    cached: false,
    error,
  });
});

router.get("/flights/history", async (req, res) => {
  const parsed = GetFlightHistoryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query params" });
    return;
  }
  const { page = 1, limit = 50, search, airline, aircraft_type, date_from, date_to } = parsed.data;
  const offset = (page - 1) * limit;

  const conditions = [];
  if (search) {
    conditions.push(
      sql`(${trackedFlightsTable.callsign} ILIKE ${`%${search}%`} OR ${trackedFlightsTable.registration} ILIKE ${`%${search}%`} OR ${trackedFlightsTable.icao24} ILIKE ${`%${search}%`})`
    );
  }
  if (airline) conditions.push(like(trackedFlightsTable.airline, `%${airline}%`));
  if (aircraft_type) conditions.push(like(trackedFlightsTable.aircraft_type, `%${aircraft_type}%`));
  if (date_from) conditions.push(gte(trackedFlightsTable.first_seen, new Date(date_from)));
  if (date_to) conditions.push(lte(trackedFlightsTable.first_seen, new Date(date_to)));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [flights, countResult] = await Promise.all([
    db.select().from(trackedFlightsTable).where(where).orderBy(desc(trackedFlightsTable.first_seen)).limit(limit).offset(offset),
    db.select({ count: sql<number>`count(*)::int` }).from(trackedFlightsTable).where(where),
  ]);

  res.json({
    flights,
    total: countResult[0]?.count ?? 0,
    page,
    limit,
  });
});

router.get("/flights/history/:id", async (req, res) => {
  const parsed = GetFlightByIdParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  const [flight] = await db.select().from(trackedFlightsTable).where(eq(trackedFlightsTable.id, parsed.data.id));
  if (!flight) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(flight);
});

router.post("/flights/record", async (req, res) => {
  const parsed = RecordFlightBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const data = parsed.data;

  const existing = await db.select().from(trackedFlightsTable)
    .where(and(
      eq(trackedFlightsTable.icao24, data.icao24),
      gte(trackedFlightsTable.last_seen, new Date(Date.now() - 5 * 60 * 1000))
    ))
    .limit(1);

  if (existing.length > 0) {
    const [updated] = await db.update(trackedFlightsTable)
      .set({
        last_seen: new Date(),
        latitude: data.latitude ?? existing[0].latitude,
        longitude: data.longitude ?? existing[0].longitude,
        altitude: data.altitude ?? existing[0].altitude,
        velocity: data.velocity ?? existing[0].velocity,
        heading: data.heading ?? existing[0].heading,
        callsign: data.callsign ?? existing[0].callsign,
        distance_km: data.distance_km ?? existing[0].distance_km,
      })
      .where(eq(trackedFlightsTable.id, existing[0].id))
      .returning();
    res.status(201).json(updated);
    return;
  }

  const [inserted] = await db.insert(trackedFlightsTable).values({
    icao24: data.icao24,
    callsign: data.callsign ?? null,
    registration: data.registration ?? null,
    airline: data.airline ?? null,
    aircraft_type: data.aircraft_type ?? null,
    origin_country: data.origin_country ?? null,
    origin_airport: data.origin_airport ?? null,
    destination_airport: data.destination_airport ?? null,
    latitude: data.latitude ?? null,
    longitude: data.longitude ?? null,
    altitude: data.altitude ?? null,
    velocity: data.velocity ?? null,
    heading: data.heading ?? null,
    on_ground: data.on_ground,
    first_seen: new Date(),
    last_seen: new Date(),
    home_lat: data.home_lat ?? null,
    home_lon: data.home_lon ?? null,
    distance_km: data.distance_km ?? null,
  }).returning();
  res.status(201).json(inserted);
});

router.get("/flights/export", async (req, res) => {
  const parsed = ExportFlightsQueryParams.safeParse(req.query);
  const { date_from, date_to } = parsed.success ? parsed.data : {};

  const conditions = [];
  if (date_from) conditions.push(gte(trackedFlightsTable.first_seen, new Date(date_from)));
  if (date_to) conditions.push(lte(trackedFlightsTable.first_seen, new Date(date_to)));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const flights = await db.select().from(trackedFlightsTable).where(where).orderBy(desc(trackedFlightsTable.first_seen));

  const headers = ["id", "icao24", "callsign", "registration", "airline", "aircraft_type", "origin_country", "origin_airport", "destination_airport", "latitude", "longitude", "altitude_m", "velocity_ms", "heading", "on_ground", "first_seen", "last_seen", "distance_km"];
  const rows = flights.map((f) =>
    [
      f.id, f.icao24, f.callsign ?? "", f.registration ?? "", f.airline ?? "", f.aircraft_type ?? "",
      f.origin_country ?? "", f.origin_airport ?? "", f.destination_airport ?? "",
      f.latitude ?? "", f.longitude ?? "", f.altitude ?? "", f.velocity ?? "", f.heading ?? "",
      f.on_ground, f.first_seen.toISOString(), f.last_seen.toISOString(), f.distance_km ?? "",
    ].map(String).join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="flights-${Date.now()}.csv"`);
  res.send(csv);
});

export default router;
