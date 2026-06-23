import { pgTable, serial, text, real, boolean, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const trackedFlightsTable = pgTable("tracked_flights", {
  id: serial("id").primaryKey(),
  icao24: text("icao24").notNull(),
  callsign: text("callsign"),
  registration: text("registration"),
  airline: text("airline"),
  aircraft_type: text("aircraft_type"),
  origin_country: text("origin_country"),
  origin_airport: text("origin_airport"),
  destination_airport: text("destination_airport"),
  latitude: real("latitude"),
  longitude: real("longitude"),
  altitude: real("altitude"),
  velocity: real("velocity"),
  heading: real("heading"),
  on_ground: boolean("on_ground").notNull().default(false),
  first_seen: timestamp("first_seen").notNull().defaultNow(),
  last_seen: timestamp("last_seen").notNull().defaultNow(),
  home_lat: real("home_lat"),
  home_lon: real("home_lon"),
  distance_km: real("distance_km"),
});

export const insertTrackedFlightSchema = createInsertSchema(trackedFlightsTable).omit({ id: true });
export type InsertTrackedFlight = z.infer<typeof insertTrackedFlightSchema>;
export type TrackedFlight = typeof trackedFlightsTable.$inferSelect;

export const homeLocationTable = pgTable("home_location", {
  id: serial("id").primaryKey(),
  label: text("label").notNull().default("Home"),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  radius_km: real("radius_km").notNull().default(50),
  updated_at: timestamp("updated_at").notNull().defaultNow(),
});

export const insertHomeLocationSchema = createInsertSchema(homeLocationTable).omit({ id: true });
export type InsertHomeLocation = z.infer<typeof insertHomeLocationSchema>;
export type HomeLocation = typeof homeLocationTable.$inferSelect;
