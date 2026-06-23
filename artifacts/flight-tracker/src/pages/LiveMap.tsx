import { useState, useEffect, useCallback, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useGetNearbyFlights, useGetHomeLocation, useRecordFlight } from "@workspace/api-client-react";
import { Plane, Navigation, Info, AlertTriangle, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { LiveFlight } from "@workspace/api-client-react/src/generated/api.schemas";

// Fix leaflet icons path issues in React
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const DEFAULT_CENTER: [number, number] = [40.7128, -74.0060]; // NYC as fallback

function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

const createPlaneIcon = (heading: number | null) => {
  return L.divIcon({
    html: `<div style="transform: rotate(${heading || 0}deg);" class="text-primary drop-shadow-[0_0_8px_rgba(0,255,255,0.8)]"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plane"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.2-1.1.5l-1 2c-.2.4 0 .9.4 1.1L9 12l-3.5 3.5-2.8-.9c-.3-.1-.7 0-.9.3l-.8 1.4c-.2.4.1.8.6.8l4.9 1.4 1.4 4.9c.1.5.5.8.9.6l1.4-.8c.3-.2.4-.6.3-.9l-.9-2.8 3.5-3.5 2.2 5.9c.2.4.7.5 1.1.4l2-1c.3-.2.6-.6.5-1.1z"/></svg></div>`,
    className: "bg-transparent border-none",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
};

export default function LiveMap() {
  const { data: homeLocation, isLoading: isLoadingHome } = useGetHomeLocation();
  const [gpsLocation, setGpsLocation] = useState<[number, number] | null>(null);
  
  const center = homeLocation 
    ? [homeLocation.latitude, homeLocation.longitude] as [number, number]
    : (gpsLocation || DEFAULT_CENTER);

  const radius = homeLocation?.radius_km || 50;

  const { data: flightsData, isLoading: isLoadingFlights, error: flightsError, refetch } = useGetNearbyFlights(
    { lat: center[0], lon: center[1], radius: radius },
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
            }
          });
        }
      });
    }
  }, [flightsData, homeLocation, recordFlight]);

  const requestGps = useCallback(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGpsLocation([position.coords.latitude, position.coords.longitude]);
          toast.success("GPS location acquired");
        },
        (error) => {
          toast.error(`GPS Error: ${error.message}`);
        }
      );
    } else {
      toast.error("Geolocation is not supported by this browser.");
    }
  }, []);

  return (
    <div className="relative w-full h-full bg-background flex flex-col">
      <div className="absolute top-4 left-4 z-[1000] flex gap-2">
        <Card className="bg-card/90 backdrop-blur-md border-border w-64 shadow-lg shadow-black/50">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-sm font-mono text-primary flex items-center justify-between">
              <span>RADAR STATUS</span>
              {isLoadingFlights ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : flightsError ? (
                <AlertTriangle className="h-4 w-4 text-destructive" />
              ) : (
                <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="space-y-3 font-mono text-xs">
              <div className="flex justify-between items-center border-b border-border pb-2">
                <span className="text-muted-foreground">TARGETS ACQUIRED</span>
                <Badge variant="outline" className="text-primary border-primary bg-primary/10 text-sm font-bold">
                  {flightsData?.count || 0}
                </Badge>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">CENTER</span>
                <span className="text-foreground">
                  {center[0].toFixed(4)}, {center[1].toFixed(4)}
                </span>
              </div>
              <div className="flex justify-between items-center border-b border-border pb-2">
                <span className="text-muted-foreground">RADIUS</span>
                <span className="text-foreground">{radius} km</span>
              </div>
              <div className="pt-1">
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="w-full text-xs font-mono h-8 border-border bg-background hover:bg-accent/10"
                  onClick={requestGps}
                >
                  <Navigation className="h-3 w-3 mr-2" />
                  ACQUIRE GPS
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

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
            pathOptions={{ color: 'hsl(var(--primary))', fillColor: 'hsl(var(--primary))', fillOpacity: 0.05, weight: 1, dashArray: '4 4' }} 
          />
          
          <Marker position={center} icon={L.divIcon({ className: "bg-transparent", html: `<div class="w-3 h-3 bg-red-500 rounded-full border-2 border-white shadow-[0_0_10px_rgba(255,0,0,0.8)]"></div>` })}>
            <Popup className="font-mono bg-card text-card-foreground border border-border">
              <div className="text-xs">HOME RADAR CENTER</div>
            </Popup>
          </Marker>

          {flightsData?.flights?.map((flight: LiveFlight) => (
            flight.latitude && flight.longitude && (
              <Marker 
                key={flight.icao24} 
                position={[flight.latitude, flight.longitude]} 
                icon={createPlaneIcon(flight.heading)}
              >
                <Popup className="custom-popup">
                  <div className="font-mono space-y-2 p-1 min-w-[200px]">
                    <div className="flex justify-between items-center border-b border-border pb-2">
                      <span className="font-bold text-primary text-lg">{flight.callsign?.trim() || 'UNKNOWN'}</span>
                      <Badge variant="outline" className="text-[10px] uppercase">{flight.origin_country}</Badge>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      <div>
                        <div className="text-muted-foreground text-[10px]">ALTITUDE</div>
                        <div className="font-medium">
                          {flight.altitude ? `${Math.round(flight.altitude * 3.28084).toLocaleString()} FT` : 'N/A'}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-[10px]">SPEED</div>
                        <div className="font-medium">
                          {flight.velocity ? `${Math.round(flight.velocity * 1.94384)} KTS` : 'N/A'}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-[10px]">HEADING</div>
                        <div className="font-medium">{flight.heading ? `${Math.round(flight.heading)}°` : 'N/A'}</div>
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
          ))}
        </MapContainer>
        
        {/* CSS for Popup to match dark theme */}
        <style dangerouslySetInnerHTML={{__html: `
          .custom-popup .leaflet-popup-content-wrapper {
            background: hsl(var(--card));
            color: hsl(var(--foreground));
            border: 1px solid hsl(var(--border));
            border-radius: 0.5rem;
            padding: 0;
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.5);
          }
          .custom-popup .leaflet-popup-tip {
            background: hsl(var(--card));
            border: 1px solid hsl(var(--border));
          }
          .custom-popup .leaflet-popup-close-button {
            color: hsl(var(--muted-foreground));
          }
        `}} />
      </div>
    </div>
  );
}
