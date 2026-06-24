import { useState, useEffect, useCallback, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useGetNearbyFlights, useGetHomeLocation, useRecordFlight } from "@workspace/api-client-react";
import { Navigation, AlertTriangle, Loader2, ChevronDown, ChevronUp, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { LiveFlight } from "@workspace/api-client-react/src/generated/api.schemas";

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const DEFAULT_CENTER: [number, number] = [40.7128, -74.006];

// ── Types ────────────────────────────────────────────────────────────────────

interface Airport {
  id: number;
  lat: number;
  lon: number;
  name: string;
  icao: string | null;
  iata: string | null;
  type: string;
}

// ── Icon factories ────────────────────────────────────────────────────────────

const createPlaneIcon = (heading: number | null) =>
  L.divIcon({
    html: `<div style="transform:rotate(${heading || 0}deg);color:hsl(var(--primary));filter:drop-shadow(0 0 6px rgba(0,255,255,0.8))"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.2-1.1.5l-1 2c-.2.4 0 .9.4 1.1L9 12l-3.5 3.5-2.8-.9c-.3-.1-.7 0-.9.3l-.8 1.4c-.2.4.1.8.6.8l4.9 1.4 1.4 4.9c.1.5.5.8.9.6l1.4-.8c.3-.2.4-.6.3-.9l-.9-2.8 3.5-3.5 2.2 5.9c.2.4.7.5 1.1.4l2-1c.3-.2.6-.6.5-1.1z"/></svg></div>`,
    className: "bg-transparent border-none",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });

// Runway/terminal icon — amber to stand out from cyan aircraft
const createAirportIcon = (isLarge: boolean) =>
  L.divIcon({
    html: `<div style="display:flex;align-items:center;justify-content:center;width:${isLarge ? 28 : 22}px;height:${isLarge ? 28 : 22}px;background:rgba(251,191,36,0.15);border:1.5px solid rgb(251,191,36);border-radius:4px;box-shadow:0 0 8px rgba(251,191,36,0.4)">
      <svg xmlns="http://www.w3.org/2000/svg" width="${isLarge ? 14 : 11}" height="${isLarge ? 14 : 11}" viewBox="0 0 24 24" fill="rgb(251,191,36)">
        <path d="M21 10H3M21 6H3M7 14l-4 4h18l-4-4M12 2v4M8 2v4M16 2v4"/>
        <rect x="3" y="18" width="18" height="3" rx="1"/>
      </svg>
    </div>`,
    className: "bg-transparent border-none",
    iconSize: [isLarge ? 28 : 22, isLarge ? 28 : 22],
    iconAnchor: [isLarge ? 14 : 11, isLarge ? 14 : 11],
  });

// ── Overpass airport fetcher ──────────────────────────────────────────────────

function bboxFromCenter(lat: number, lon: number, radiusKm: number) {
  const latD = radiusKm / 111;
  const lonD = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  return { laMin: lat - latD, laMax: lat + latD, loMin: lon - lonD, loMax: lon + lonD };
}

async function fetchAirportsFromOverpass(
  lat: number,
  lon: number,
  radiusKm: number
): Promise<Airport[]> {
  const { laMin, laMax, loMin, loMax } = bboxFromCenter(lat, lon, radiusKm);
  const bbox = `${laMin},${loMin},${laMax},${loMax}`;
  const query = `[out:json][timeout:20];(node["aeroway"="aerodrome"](${bbox});way["aeroway"="aerodrome"](${bbox});relation["aeroway"="aerodrome"](${bbox}););out center tags;`;

  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    body: query,
    headers: { "Content-Type": "text/plain" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  const data = await res.json();

  return (data.elements as any[])
    .map((el) => {
      const tags = el.tags || {};
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (!elLat || !elLon) return null;
      return {
        id: el.id,
        lat: elLat,
        lon: elLon,
        name: tags.name || tags["name:en"] || "Unnamed Aerodrome",
        icao: tags.icao || tags["ref:icao"] || null,
        iata: tags.iata || tags["ref:iata"] || null,
        type: tags.aerodrome || "aerodrome",
      } as Airport;
    })
    .filter(Boolean) as Airport[];
}

// ── localStorage helpers ──────────────────────────────────────────────────────

const GPS_STORAGE_KEY = "overflight_gps_location";

function loadStoredGps(): [number, number] | null {
  try {
    const raw = localStorage.getItem(GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === "number" &&
      typeof parsed[1] === "number"
    ) {
      return parsed as [number, number];
    }
  } catch {}
  return null;
}

// ── Map helpers ───────────────────────────────────────────────────────────────

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function LiveMap() {
  const { data: homeLocation } = useGetHomeLocation();
  const [gpsLocation, setGpsLocationState] = useState<[number, number] | null>(loadStoredGps);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  // Airport state
  const [airports, setAirports] = useState<Airport[]>([]);
  const [showAirports, setShowAirports] = useState(true);
  const [airportsLoading, setAirportsLoading] = useState(false);
  const lastFetchKey = useRef<string>("");

  // Projected track state
  const [showTracks, setShowTracks] = useState(true);
  const trackMinutes = 5; // projection length

  // Naked-eye visibility filter
  const [showNakedEye, setShowNakedEye] = useState(true);
  const nakedEyeRadiusKm = 3; // flights visible overhead

  // Small haversine for client-side filtering
  function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Compute projected destination point after `minutes` at current speed/heading
  function projectTrack(
    lat: number,
    lon: number,
    heading: number | null,
    velocity: number | null,
    minutes: number
  ): [number, number] | null {
    if (!heading || !velocity || velocity <= 0) return null;
    const rad = (heading * Math.PI) / 180;
    const distM = velocity * 60 * minutes; // m/s -> m in given minutes
    // Haversine approximation for small distances
    const latOffset = ((distM * Math.cos(rad)) / 6371000) * (180 / Math.PI);
    const lonOffset = ((distM * Math.sin(rad)) / 6371000) * (180 / Math.PI) / Math.cos((lat * Math.PI) / 180);
    return [lat + latOffset, lon + lonOffset];
  }

  const setGpsLocation = useCallback((coords: [number, number] | null) => {
    setGpsLocationState(coords);
    if (coords) {
      localStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(coords));
    } else {
      localStorage.removeItem(GPS_STORAGE_KEY);
    }
  }, []);

  // GPS takes priority over saved home location
  const homeCoords: [number, number] | null = homeLocation
    ? [homeLocation.latitude, homeLocation.longitude]
    : null;
  const center: [number, number] = gpsLocation || homeCoords || DEFAULT_CENTER;
  const radius = homeLocation?.radius_km || 50;

  // Fetch airports when center/radius changes — only skip when using the NYC
  // default with no GPS and no saved home (meaning the user hasn't set a location yet)
  useEffect(() => {
    const isUnconfigured =
      center[0] === DEFAULT_CENTER[0] &&
      center[1] === DEFAULT_CENTER[1] &&
      !gpsLocation &&
      !homeCoords;

    // Round to 2dp so tiny GPS drift doesn't retrigger a full fetch
    const key = `${center[0].toFixed(2)},${center[1].toFixed(2)},${radius}`;
    if (key === lastFetchKey.current || isUnconfigured) return;
    lastFetchKey.current = key;

    let cancelled = false;
    setAirportsLoading(true);
    fetchAirportsFromOverpass(center[0], center[1], radius)
      .then((data) => {
        if (!cancelled) setAirports(data);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Airport fetch failed:", err);
          toast.error("Could not load airport data from OpenStreetMap");
        }
      })
      .finally(() => {
        if (!cancelled) setAirportsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [center[0].toFixed(2), center[1].toFixed(2), radius]);

  const {
    data: flightsData,
    isLoading: isLoadingFlights,
    error: flightsError,
  } = useGetNearbyFlights(
    { lat: center[0], lon: center[1], radius },
    { query: { enabled: !!center, refetchInterval: 30000 } }
  );

  const recordFlight = useRecordFlight();
  const recordedFlightsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (flightsData?.flights && homeLocation) {
      flightsData.flights.forEach((flight) => {
        if (!recordedFlightsRef.current.has(flight.icao24)) {
          recordedFlightsRef.current.add(flight.icao24);
          recordFlight.mutate({
            data: {
              icao24: flight.icao24,
              callsign: flight.callsign,
              origin_country: flight.origin_country,
              longitude: flight.longitude,
              latitude: flight.latitude,
              altitude: flight.altitude,
              velocity: flight.velocity,
              heading: flight.heading,
              on_ground: flight.on_ground,
              home_lat: homeLocation.latitude,
              home_lon: homeLocation.longitude,
            },
          });
        }
      });
    }
  }, [flightsData, homeLocation, recordFlight]);

  const requestGps = useCallback(() => {
    setGpsError(null);
    if (!navigator.geolocation) {
      const msg = "Geolocation not supported by this browser";
      setGpsError(msg);
      toast.error(msg);
      return;
    }
    toast.info("Requesting GPS…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLocation([pos.coords.latitude, pos.coords.longitude]);
        setGpsError(null);
        toast.success(
          `GPS acquired: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`
        );
      },
      (err) => {
        let msg = err.message;
        if (err.code === 1) {
          msg =
            "Location permission denied. Open the app in a new browser tab and allow location access when prompted.";
        } else if (err.code === 2) {
          msg = "Position unavailable — check that location services are enabled on your device.";
        } else if (err.code === 3) {
          msg = "GPS timed out. Try again or set coordinates manually in Settings.";
        }
        setGpsError(msg);
        toast.error(msg, { duration: 8000 });
      },
      { timeout: 10000, enableHighAccuracy: false }
    );
  }, []);

  return (
    <div className="relative w-full h-full bg-background flex flex-col">
      {/* HUD overlay */}
      <div className="absolute top-2 left-2 right-2 md:left-3 md:top-3 md:right-auto z-[1000]">
        <div className="bg-card/90 backdrop-blur-md border border-border rounded-lg shadow-lg shadow-black/50 overflow-hidden md:w-64">
          {/* Always-visible header */}
          <button
            className="w-full flex items-center justify-between px-3 py-2 font-mono text-xs text-primary"
            onClick={() => setPanelOpen((v) => !v)}
          >
            <div className="flex items-center gap-2">
              {isLoadingFlights ? (
                <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
              ) : flightsError ? (
                <AlertTriangle className="h-3 w-3 text-destructive" />
              ) : flightsData?.error ? (
                <AlertTriangle className="h-3 w-3 text-amber-500" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse inline-block" />
              )}
              <span>RADAR ACTIVE</span>
              {flightsData?.stale && (
                <span className="text-[9px] text-amber-500 font-bold bg-amber-500/10 px-1 rounded">
                  STALE
                </span>
              )}
              {flightsData?.cached && !flightsData?.stale && (
                <span className="text-[9px] text-muted-foreground font-bold bg-muted/40 px-1 rounded">
                  CACHED
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="text-primary border-primary bg-primary/10 font-bold text-xs px-2 py-0"
              >
                {flightsData?.count || 0}
              </Badge>
              {panelOpen ? (
                <ChevronUp className="h-3 w-3 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              )}
            </div>
          </button>

          {/* Collapsible body */}
          {panelOpen && (
            <div className="px-3 pb-3 border-t border-border space-y-2 pt-2 font-mono text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span className="flex items-center gap-1">
                  CENTER
                  {gpsLocation && (
                    <span className="text-[9px] text-primary bg-primary/10 px-1 rounded">GPS</span>
                  )}
                </span>
                <span className="text-foreground tabular-nums">
                  {center[0].toFixed(3)}, {center[1].toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>RADIUS</span>
                <span className="text-foreground">{radius} km</span>
              </div>

              {/* Airport layer toggle */}
              <div className="flex justify-between items-center text-muted-foreground border-t border-border pt-2">
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm border"
                    style={{ background: "rgba(251,191,36,0.2)", borderColor: "rgb(251,191,36)" }}
                  />
                  AIRPORTS
                  {airportsLoading && (
                    <Loader2 className="h-2.5 w-2.5 animate-spin text-muted-foreground" />
                  )}
                  {!airportsLoading && airports.length > 0 && (
                    <span className="text-[9px] text-amber-400 bg-amber-400/10 px-1 rounded">
                      {airports.length}
                    </span>
                  )}
                </span>
                <button
                  onClick={() => setShowAirports((v) => !v)}
                  className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                    showAirports
                      ? "border-amber-400/60 text-amber-400 bg-amber-400/10"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {showAirports ? "ON" : "OFF"}
                </button>
              </div>

              {/* Track projection toggle */}
              <div className="flex justify-between items-center text-muted-foreground pt-1">
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-0.5 border-t-2 border-dashed"
                    style={{ borderColor: "rgb(34,197,94)" }}
                  />
                  TRACKS
                  <span className="text-[9px] text-muted-foreground">({trackMinutes} min)</span>
                </span>
                <button
                  onClick={() => setShowTracks((v) => !v)}
                  className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                    showTracks
                      ? "border-green-500/60 text-green-500 bg-green-500/10"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {showTracks ? "ON" : "OFF"}
                </button>
              </div>

              {/* Naked-eye visibility toggle */}
              <div className="flex justify-between items-center text-muted-foreground pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-destructive" />
                  OVERHEAD
                  <span className="text-[9px] text-muted-foreground">(&lt; {nakedEyeRadiusKm} km)</span>
                </span>
                <button
                  onClick={() => setShowNakedEye((v) => !v)}
                  className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                    showNakedEye
                      ? "border-red-500/60 text-red-500 bg-red-500/10"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {showNakedEye ? "ON" : "OFF"}
                </button>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs font-mono h-7 border-border bg-background hover:bg-accent/10"
                onClick={requestGps}
              >
                <Navigation className="h-3 w-3 mr-1.5" />
                {gpsLocation ? "UPDATE GPS" : "ACQUIRE GPS"}
              </Button>

              {flightsData?.error && (
                <div className="text-[10px] text-amber-500 leading-tight pt-1 border-t border-border">
                  <div className="flex items-start gap-1">
                    <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                    <span>
                      Radar source: {flightsData.error}
                      {flightsData.staleAgeSec && ` (${flightsData.staleAgeSec}s old)`}
                    </span>
                  </div>
                </div>
              )}

              {gpsError && (
                <div className="text-[10px] text-destructive leading-tight pt-1 border-t border-border">
                  {gpsError.includes("denied") ? (
                    <>
                      <div className="flex items-start gap-1 mb-1">
                        <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                        <span>Permission denied by browser.</span>
                      </div>
                      <div className="text-muted-foreground">
                        Open the app in a{" "}
                        <a
                          href={window.location.href}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          new tab
                        </a>{" "}
                        and allow location, or set coordinates in{" "}
                        <span className="text-primary">Settings</span>.
                      </div>
                    </>
                  ) : (
                    <div className="flex items-start gap-1">
                      <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                      <span>{gpsError}</span>
                    </div>
                  )}
                </div>
              )}

              {!gpsLocation && !gpsError && homeCoords && (
                <div className="text-[10px] text-muted-foreground border-t border-border pt-1">
                  <div className="flex items-center gap-1">
                    <MapPin className="h-2.5 w-2.5" />
                    Using saved home location
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Map */}
      <div className="flex-1 z-0 relative">
        <MapContainer center={center} zoom={10} className="w-full h-full bg-[#0f172a]">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          />
          <MapUpdater center={center} />

          {/* Radar radius circle */}
          <Circle
            center={center}
            radius={radius * 1000}
            pathOptions={{
              color: "hsl(var(--primary))",
              fillColor: "hsl(var(--primary))",
              fillOpacity: 0.05,
              weight: 1,
              dashArray: "4 4",
            }}
          />

          {/* Naked-eye visibility zone */}
          {showNakedEye && (
            <Circle
              center={center}
              radius={nakedEyeRadiusKm * 1000}
              pathOptions={{
                color: "rgb(239,68,68)",
                fillColor: "rgb(239,68,68)",
                fillOpacity: 0.08,
                weight: 1,
                dashArray: "2 3",
              }}
            />
          )}

          {/* Home center marker */}
          <Marker
            position={center}
            icon={L.divIcon({
              className: "bg-transparent",
              html: `<div class="w-3 h-3 bg-red-500 rounded-full border-2 border-white shadow-[0_0_10px_rgba(255,0,0,0.8)]"></div>`,
            })}
          >
            <Popup>
              <div className="font-mono text-xs">HOME RADAR CENTER</div>
            </Popup>
          </Marker>

          {/* Airport markers */}
          {showAirports &&
            airports.map((ap) => (
              <Marker
                key={ap.id}
                position={[ap.lat, ap.lon]}
                icon={createAirportIcon(ap.type === "international" || !!ap.iata)}
              >
                <Popup className="custom-popup">
                  <div className="font-mono space-y-2 p-1 min-w-[180px]">
                    <div className="border-b border-border pb-1.5">
                      <div className="font-bold text-amber-400 text-sm leading-tight">{ap.name}</div>
                      <div className="flex items-center gap-2 mt-1">
                        {ap.icao && (
                          <span className="text-[10px] bg-amber-400/10 border border-amber-400/40 text-amber-400 px-1.5 py-0.5 rounded font-bold">
                            {ap.icao}
                          </span>
                        )}
                        {ap.iata && (
                          <span className="text-[10px] bg-muted border border-border text-muted-foreground px-1.5 py-0.5 rounded">
                            {ap.iata}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 text-xs">
                      <div>
                        <div className="text-muted-foreground text-[10px]">TYPE</div>
                        <div className="font-medium capitalize">{ap.type}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-[10px]">COORDS</div>
                        <div className="font-medium tabular-nums text-[10px]">
                          {ap.lat.toFixed(3)}, {ap.lon.toFixed(3)}
                        </div>
                      </div>
                    </div>
                    <div className="text-[10px] text-muted-foreground pt-1 border-t border-border">
                      Source: OpenStreetMap / OsmAnd
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

          {/* Projected track lines */}
          {showTracks &&
            flightsData?.flights?.map((flight: LiveFlight) => {
              if (!flight.latitude || !flight.longitude) return null;
              const end = projectTrack(
                flight.latitude,
                flight.longitude,
                flight.heading,
                flight.velocity,
                trackMinutes
              );
              if (!end) return null;
              return (
                <Polyline
                  key={`track-${flight.icao24}`}
                  positions={[[flight.latitude, flight.longitude], end]}
                  pathOptions={{
                    color: "rgb(34,197,94)",
                    weight: 1.5,
                    dashArray: "6 4",
                    opacity: 0.6,
                  }}
                />
              );
            })}

          {/* Aircraft markers */}
          {flightsData?.flights?.map(
            (flight: LiveFlight) =>
              flight.latitude &&
              flight.longitude && (
                <Marker
                  key={flight.icao24}
                  position={[flight.latitude, flight.longitude]}
                  icon={createPlaneIcon(flight.heading)}
                >
                  <Popup className="custom-popup">
                    <div className="font-mono space-y-2 p-1 min-w-[180px]">
                      <div className="flex justify-between items-center border-b border-border pb-1.5">
                        <span className="font-bold text-primary text-base">
                          {flight.callsign?.trim() || "UNKNOWN"}
                        </span>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {flight.origin_country}
                        </Badge>
                      </div>
                      {(() => {
                        const dist = haversineKm(center[0], center[1], flight.latitude, flight.longitude);
                        const isOverhead = dist <= nakedEyeRadiusKm;
                        return (
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                            <div>
                              <div className="text-muted-foreground text-[10px]">ALTITUDE</div>
                              <div className="font-medium">
                                {flight.altitude
                                  ? `${Math.round(flight.altitude * 3.28084).toLocaleString()} FT`
                                  : "N/A"}
                              </div>
                            </div>
                            <div>
                              <div className="text-muted-foreground text-[10px]">SPEED</div>
                              <div className="font-medium">
                                {flight.velocity
                                  ? `${Math.round(flight.velocity * 1.94384)} KTS`
                                  : "N/A"}
                              </div>
                            </div>
                            <div>
                              <div className="text-muted-foreground text-[10px]">HEADING</div>
                              <div className="font-medium">
                                {flight.heading ? `${Math.round(flight.heading)}°` : "N/A"}
                              </div>
                            </div>
                            <div>
                              <div className="text-muted-foreground text-[10px]">DISTANCE</div>
                              <div className={`font-medium ${isOverhead ? "text-red-500 font-bold" : ""}`}>
                                {dist.toFixed(1)} km{isOverhead ? " ★" : ""}
                              </div>
                            </div>
                            <div>
                              <div className="text-muted-foreground text-[10px]">ICAO24</div>
                              <div className="font-medium">{flight.icao24.toUpperCase()}</div>
                            </div>
                            <div>
                              <div className="text-muted-foreground text-[10px]">VISIBILITY</div>
                              <div className={`font-medium text-[10px] ${isOverhead ? "text-red-500" : "text-muted-foreground"}`}>
                                {isOverhead ? "NAKED-EYE VISIBLE" : "Telescope only"}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </Popup>
                </Marker>
              )
          )}
        </MapContainer>

        <style
          dangerouslySetInnerHTML={{
            __html: `
          .custom-popup .leaflet-popup-content-wrapper {
            background: hsl(var(--card));
            color: hsl(var(--foreground));
            border: 1px solid hsl(var(--border));
            border-radius: 0.5rem;
            padding: 0;
            box-shadow: 0 10px 15px -3px rgba(0,0,0,0.5);
          }
          .custom-popup .leaflet-popup-tip { background: hsl(var(--card)); }
          .custom-popup .leaflet-popup-close-button { color: hsl(var(--muted-foreground)); }
          .leaflet-container { font-family: inherit; }
        `,
          }}
        />
      </div>
    </div>
  );
}
