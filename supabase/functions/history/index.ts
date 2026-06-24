import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.0";
import { handleCors, corsHeaders } from "../_shared/cors.ts";

serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const url = new URL(req.url);
  const page = Number(url.searchParams.get("page") || "1");
  const limit = Number(url.searchParams.get("limit") || "50");
  const search = url.searchParams.get("search");
  const airline = url.searchParams.get("airline");
  const aircraft_type = url.searchParams.get("aircraft_type");
  const date_from = url.searchParams.get("date_from");
  const date_to = url.searchParams.get("date_to");

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  let query = supabase
    .from("tracked_flights")
    .select("*", { count: "exact" });

  if (search) {
    query = query.or(
      `callsign.ilike.%${search}%,registration.ilike.%${search}%,icao24.ilike.%${search}%`
    );
  }
  if (airline) query = query.ilike("airline", `%${airline}%`);
  if (aircraft_type) query = query.ilike("aircraft_type", `%${aircraft_type}%`);
  if (date_from) query = query.gte("first_seen", date_from);
  if (date_to) query = query.lte("first_seen", date_to);

  const { data, error, count: total } = await query
    .order("first_seen", { ascending: false })
    .range((page - 1) * limit, page * limit - 1);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(
    JSON.stringify({
      flights: data ?? [],
      total: total ?? 0,
      page,
      limit,
      totalPages: Math.ceil((total ?? 0) / limit),
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});
