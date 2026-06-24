import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase, functionsUrl } from "@/lib/supabase";

// ── Types matching the original API contract ───────────────────────────────

export interface LiveFlight {
  icao24: string;
  callsign: string | null;
  origin_country: string | null;
  longitude: number | null;
  latitude: number | null;
  altitude: number | null;
  velocity: number | null;
  heading: number | null;
  vertical_rate: number | null;
  on_ground: boolean;
  squawk: string | null;
  last_contact: number;
}

export interface NearbyFlightsResponse {
  flights: LiveFlight[];
  count: number;
  source: string;
  timestamp: number;
  cached?: boolean;
  stale?: boolean;
  staleAgeSec?: number;
  error?: string | null;
}

export interface HomeLocation {
  lat: number;
  lon: number;
  radius: number;
}

export interface TrackedFlight {
  id: number;
  icao24: string;
  callsign: string | null;
  registration: string | null;
  airline: string | null;
  aircraft_type: string | null;
  origin_country: string | null;
  first_seen: string;
  last_seen: string;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  velocity: number | null;
  heading: number | null;
}

export interface FlightHistoryResponse {
  flights: TrackedFlight[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface FlightAnalytics {
  top_airlines: { airline: string; count: number }[];
  aircraft_types: { type: string; count: number }[];
  busiest_hours: { hour: number; count: number }[];
  daily_trend: { date: string; count: number }[];
}

// ── Hook: nearby flights ───────────────────────────────────────────────────

export function useGetNearbyFlights(
  params: { lat: number; lon: number; radius?: number },
  options?: { query?: { enabled?: boolean; refetchInterval?: number } }
) {
  const { lat, lon, radius = 50 } = params;
  return useQuery<NearbyFlightsResponse>({
    queryKey: ["nearby-flights", lat, lon, radius],
    queryFn: async () => {
      const res = await fetch(
        `${functionsUrl}/flights?lat=${lat}&lon=${lon}&radius=${radius}`,
        { headers: { apikey: supabase.supabaseKey } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    enabled: options?.query?.enabled !== false,
    refetchInterval: options?.query?.refetchInterval ?? 30000,
  });
}

// ── Hook: home location ────────────────────────────────────────────────────

export function useGetHomeLocation(options?: { query?: { enabled?: boolean } }) {
  return useQuery<HomeLocation>({
    queryKey: ["home-location"],
    queryFn: async () => {
      const res = await fetch(`${functionsUrl}/location`, {
        headers: { apikey: supabase.supabaseKey },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    enabled: options?.query?.enabled !== false,
  });
}

// ── Hook: update home location ─────────────────────────────────────────────

export function useUpdateHomeLocation() {
  return useMutation({
    mutationFn: async (location: HomeLocation) => {
      const res = await fetch(`${functionsUrl}/location`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          apikey: supabase.supabaseKey,
        },
        body: JSON.stringify(location),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
  });
}

// ── Hook: flight history ───────────────────────────────────────────────────

export function useGetFlightHistory(
  params?: {
    page?: number;
    limit?: number;
    search?: string;
    airline?: string;
    aircraft_type?: string;
    date_from?: string;
    date_to?: string;
  }
) {
  const {
    page = 1,
    limit = 50,
    search,
    airline,
    aircraft_type,
    date_from,
    date_to,
  } = params ?? {};

  const qs = new URLSearchParams();
  qs.set("page", String(page));
  qs.set("limit", String(limit));
  if (search) qs.set("search", search);
  if (airline) qs.set("airline", airline);
  if (aircraft_type) qs.set("aircraft_type", aircraft_type);
  if (date_from) qs.set("date_from", date_from);
  if (date_to) qs.set("date_to", date_to);

  return useQuery<FlightHistoryResponse>({
    queryKey: ["flight-history", page, limit, search, airline, aircraft_type, date_from, date_to],
    queryFn: async () => {
      const res = await fetch(`${functionsUrl}/history?${qs.toString()}`, {
        headers: { apikey: supabase.supabaseKey },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
  });
}

// ── Hook: record flight ────────────────────────────────────────────────────

export function useRecordFlight() {
  return useMutation({
    mutationFn: async (flight: Partial<TrackedFlight>) => {
      const { data, error } = await supabase
        .from("tracked_flights")
        .upsert(flight, { onConflict: "icao24,first_seen" });
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

// ── Hook: analytics ───────────────────────────────────────────────────────

export function useGetAnalytics() {
  return useQuery<FlightAnalytics>({
    queryKey: ["analytics"],
    queryFn: async () => {
      const res = await fetch(`${functionsUrl}/analytics`, {
        headers: { apikey: supabase.supabaseKey },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
  });
}
