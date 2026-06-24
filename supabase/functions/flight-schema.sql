-- Supabase schema for OverFlight

CREATE TABLE IF NOT EXISTS home_location (
  id INTEGER PRIMARY KEY DEFAULT 1,
  lat DOUBLE PRECISION NOT NULL DEFAULT 0,
  lon DOUBLE PRECISION NOT NULL DEFAULT 0,
  radius INTEGER NOT NULL DEFAULT 50,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracked_flights (
  id SERIAL PRIMARY KEY,
  icao24 TEXT NOT NULL,
  callsign TEXT,
  registration TEXT,
  airline TEXT,
  aircraft_type TEXT,
  origin_country TEXT,
  first_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  altitude DOUBLE PRECISION,
  velocity DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  UNIQUE(icao24, date_trunc('minute', first_seen))
);

CREATE OR REPLACE FUNCTION get_flight_analytics()
RETURNS TABLE (
  top_airlines JSON,
  aircraft_types JSON,
  busiest_hours JSON,
  daily_trend JSON
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT json_agg(json_build_object('airline', airline, 'count', count)) FROM (SELECT airline, COUNT(*) as count FROM tracked_flights WHERE airline IS NOT NULL GROUP BY airline ORDER BY count DESC LIMIT 10) t) as top_airlines,
    (SELECT json_agg(json_build_object('type', aircraft_type, 'count', count)) FROM (SELECT aircraft_type, COUNT(*) as count FROM tracked_flights WHERE aircraft_type IS NOT NULL GROUP BY aircraft_type ORDER BY count DESC LIMIT 10) t) as aircraft_types,
    (SELECT json_agg(json_build_object('hour', hour, 'count', count)) FROM (SELECT EXTRACT(hour FROM first_seen)::int as hour, COUNT(*) as count FROM tracked_flights GROUP BY hour ORDER BY hour) t) as busiest_hours,
    (SELECT json_agg(json_build_object('date', date, 'count', count)) FROM (SELECT DATE(first_seen) as date, COUNT(*) as count FROM tracked_flights GROUP BY date ORDER BY date DESC LIMIT 30) t) as daily_trend;
END;
$$;

INSERT INTO home_location (id, lat, lon, radius) VALUES (1, 0, 0, 50)
ON CONFLICT (id) DO NOTHING;
