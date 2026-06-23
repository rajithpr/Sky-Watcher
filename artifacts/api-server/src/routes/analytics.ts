import { Router } from "express";
import { db } from "@workspace/db";
import { trackedFlightsTable } from "@workspace/db";
import { sql, desc, isNotNull } from "drizzle-orm";
import { GetTopAirlinesQueryParams, GetTopAircraftTypesQueryParams, GetDailyActivityQueryParams } from "@workspace/api-zod";

const router = Router();

router.get("/analytics/summary", async (_req, res) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - 7);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [total, today, week, month, airlines, types, avgStats] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(trackedFlightsTable),
    db.select({ count: sql<number>`count(*)::int` }).from(trackedFlightsTable).where(sql`${trackedFlightsTable.first_seen} >= ${startOfToday}`),
    db.select({ count: sql<number>`count(*)::int` }).from(trackedFlightsTable).where(sql`${trackedFlightsTable.first_seen} >= ${startOfWeek}`),
    db.select({ count: sql<number>`count(*)::int` }).from(trackedFlightsTable).where(sql`${trackedFlightsTable.first_seen} >= ${startOfMonth}`),
    db.select({ count: sql<number>`count(distinct ${trackedFlightsTable.airline})::int` }).from(trackedFlightsTable).where(isNotNull(trackedFlightsTable.airline)),
    db.select({ count: sql<number>`count(distinct ${trackedFlightsTable.aircraft_type})::int` }).from(trackedFlightsTable).where(isNotNull(trackedFlightsTable.aircraft_type)),
    db.select({
      avg_altitude: sql<number>`round(avg(${trackedFlightsTable.altitude})::numeric, 1)`,
      avg_velocity: sql<number>`round(avg(${trackedFlightsTable.velocity})::numeric, 1)`,
    }).from(trackedFlightsTable).where(isNotNull(trackedFlightsTable.altitude)),
  ]);

  res.json({
    total_flights: total[0]?.count ?? 0,
    flights_today: today[0]?.count ?? 0,
    flights_this_week: week[0]?.count ?? 0,
    flights_this_month: month[0]?.count ?? 0,
    unique_airlines: airlines[0]?.count ?? 0,
    unique_aircraft_types: types[0]?.count ?? 0,
    avg_altitude: avgStats[0]?.avg_altitude ?? null,
    avg_velocity: avgStats[0]?.avg_velocity ?? null,
  });
});

router.get("/analytics/airlines", async (req, res) => {
  const parsed = GetTopAirlinesQueryParams.safeParse(req.query);
  const limit = parsed.success ? (parsed.data.limit ?? 10) : 10;

  const results = await db
    .select({
      airline: trackedFlightsTable.airline,
      count: sql<number>`count(*)::int`,
    })
    .from(trackedFlightsTable)
    .where(isNotNull(trackedFlightsTable.airline))
    .groupBy(trackedFlightsTable.airline)
    .orderBy(desc(sql`count(*)`))
    .limit(limit);

  res.json(results.map((r) => ({ airline: r.airline!, count: r.count })));
});

router.get("/analytics/aircraft-types", async (req, res) => {
  const parsed = GetTopAircraftTypesQueryParams.safeParse(req.query);
  const limit = parsed.success ? (parsed.data.limit ?? 10) : 10;

  const results = await db
    .select({
      aircraft_type: trackedFlightsTable.aircraft_type,
      count: sql<number>`count(*)::int`,
    })
    .from(trackedFlightsTable)
    .where(isNotNull(trackedFlightsTable.aircraft_type))
    .groupBy(trackedFlightsTable.aircraft_type)
    .orderBy(desc(sql`count(*)`))
    .limit(limit);

  res.json(results.map((r) => ({ aircraft_type: r.aircraft_type!, count: r.count })));
});

router.get("/analytics/hourly", async (_req, res) => {
  const results = await db
    .select({
      hour: sql<number>`extract(hour from ${trackedFlightsTable.first_seen})::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(trackedFlightsTable)
    .groupBy(sql`extract(hour from ${trackedFlightsTable.first_seen})`)
    .orderBy(sql`extract(hour from ${trackedFlightsTable.first_seen})`);

  const full = Array.from({ length: 24 }, (_, h) => {
    const found = results.find((r) => r.hour === h);
    return { hour: h, count: found?.count ?? 0 };
  });

  res.json(full);
});

router.get("/analytics/daily", async (req, res) => {
  const parsed = GetDailyActivityQueryParams.safeParse(req.query);
  const period = parsed.success ? (parsed.data.period ?? "week") : "week";

  const days = period === "year" ? 365 : period === "month" ? 30 : 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const results = await db
    .select({
      date: sql<string>`to_char(date_trunc('day', ${trackedFlightsTable.first_seen}), 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(trackedFlightsTable)
    .where(sql`${trackedFlightsTable.first_seen} >= ${since}`)
    .groupBy(sql`date_trunc('day', ${trackedFlightsTable.first_seen})`)
    .orderBy(sql`date_trunc('day', ${trackedFlightsTable.first_seen})`);

  res.json(results);
});

export default router;
