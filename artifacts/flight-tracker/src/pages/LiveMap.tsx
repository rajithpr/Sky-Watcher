import { useState, useEffect, useCallback, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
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

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

const createPlaneIcon = (heading: number | null) =>
  L.divIcon({
    html: `<div style="transform:rotate(${heading || 0}deg);color:hsl(var(--primary));filter:drop-shadow(0 0 6px rgba(0,255,255,0.8))"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.2-1.1.5l-1 2c-.2.4 0 .9.4 1.1L9 12l-3.5 3.5-2.8-.9c-.3-.1-.7 0-.9.3l-.8 1.4c-.2.4.1.8.6.8l4.9 1.4 1.4 4.9c.1.5.5.8.9.6l1.4-.8c.3-.2.4-.6.3-.9l-.9-2.8 3.5-3.5 2.2 5.9c.2.4.7.5 1.1.4l2-1c.3-.2.6-.6.5-1.1z"/></svg></div>`,
    className: "bg-transparent border-none",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });

const GPS_STORAGE_KEY = "overflight_gps_location";

function loadStoredGps(): [number, number] | null {
  try {
    const raw = localStorage.getItem(GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === "number" && typeof parsed[1] === "number") {
      return parsed as [number, number];
    }
  } catch {}
  return null;
}

export default function LiveMap() {
  const { data: homeLocation } = useGetHomeLocation();
  const [gpsLocation, setGpsLocationState] = useState<[number, number] | null>(loadStoredGps);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  const setGpsLocation = useCallback((coords: [number, number] | null) => {
    setGpsLocationState(coords);
    if (coords) {
      localStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(coords));
    } else {
      localStorage.removeItem(GPS_STORAGE_KEY);
    }
  }, []);

  // GPS override takes priority so clicking Acquire GPS is immediately reflected
  const homeCoords: [number, number] | null = homeLocation
    ? [homeLocation.latitude, homeLocation.longitude]
    : null;
  const center: [number, number] = gpsLocation || homeCoords || DEFAULT_CENTER;

  const radius = homeLocation?.radius_km || 50;

  const {
    data: flightsData,
    isLoading: isLoadingFlights,
    error: flightsError,
  } = useGetNearbyFlights(
    { lat: center[0], lon: center[1], radius },
    { query: { enabled: !!center, refetchInterval: 15000 } }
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
        toast.success(`GPS acquired: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
      },
      (err) => {
        let msg = err.message;
        if (err.code === 1) {
          msg = "Location permission denied. Open the app in a new browser tab and allow location access when prompted.";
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
        <div className="bg-card/90 backdrop-blur-md border border-border rounded-lg shadow-lg shadow-black/50 overflow-hidden md:w-60">
          {/* Compact header — always visible */}
          <button
            className="w-full flex items-center justify-between px-3 py-2 font-mono text-xs text-primary"
            onClick={() => setPanelOpen((v) => !v)}
          >
            <div className="flex items-center gap-2">
              {isLoadingFlights ? (
                <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
              ) : flightsError ? (
                <AlertTriangle className="h-3 w-3 text-destructive" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-primary animate-pulse inline-block" />
              )}
              <span>RADAR ACTIVE</span>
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
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs font-mono h-7 border-border bg-background hover:bg-accent/10 mt-1"
                onClick={requestGps}
              >
                <Navigation className="h-3 w-3 mr-1.5" />
                {gpsLocation ? "UPDATE GPS" : "ACQUIRE GPS"}
              </Button>
              {gpsError && (
                <div className="text-[10px] text-destructive leading-tight pt-1 border-t border-border">
                  {gpsError.includes("permission denied") || gpsError.includes("denied") ? (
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
                          <div className="text-muted-foreground text-[10px]">ICAO24</div>
                          <div className="font-medium">{flight.icao24.toUpperCase()}</div>
                        </div>
                      </div>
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
