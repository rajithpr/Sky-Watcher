import { useState } from "react";
import { useGetFlightHistory, useExportFlights, useGetFlightById } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download, Search, Plane, Loader2, ArrowRight } from "lucide-react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";

function FlightDetailSheet({ id, open, onOpenChange }: { id: number | null, open: boolean, onOpenChange: (o: boolean) => void }) {
  const { data: flight, isLoading } = useGetFlightById(id || 0, {
    query: { enabled: !!id && open }
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="bg-card border-l border-border w-[400px] sm:w-[540px] font-mono">
        <SheetHeader className="border-b border-border pb-4 mb-4">
          <SheetTitle className="text-primary flex items-center font-bold font-mono">
            <Plane className="mr-2 h-5 w-5" />
            FLIGHT DOSSIER
          </SheetTitle>
          <SheetDescription className="text-muted-foreground font-mono uppercase text-xs">
            Detailed record from historical database
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="flex justify-center items-center h-48">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : flight ? (
          <ScrollArea className="h-[calc(100vh-120px)] pr-4">
            <div className="space-y-6 text-sm">
              <div className="space-y-2">
                <div className="text-muted-foreground text-xs uppercase">IDENTIFICATION</div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">CALLSIGN</div>
                    <div className="font-bold text-foreground">{flight.callsign || 'UNKNOWN'}</div>
                  </div>
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">ICAO24</div>
                    <div className="font-bold text-foreground">{flight.icao24.toUpperCase()}</div>
                  </div>
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">REGISTRATION</div>
                    <div className="font-bold text-foreground">{flight.registration || 'N/A'}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-muted-foreground text-xs uppercase">OPERATIONAL DETAILS</div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-background p-3 rounded border border-border col-span-2">
                    <div className="text-[10px] text-muted-foreground">AIRLINE</div>
                    <div className="font-bold text-foreground">{flight.airline || 'UNKNOWN'}</div>
                  </div>
                  <div className="bg-background p-3 rounded border border-border col-span-2">
                    <div className="text-[10px] text-muted-foreground">AIRCRAFT TYPE</div>
                    <div className="font-bold text-foreground">{flight.aircraft_type || 'UNKNOWN'}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-muted-foreground text-xs uppercase">FLIGHT METRICS (AT LAST CONTACT)</div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">ALTITUDE</div>
                    <div className="font-bold text-foreground">{flight.altitude ? `${Math.round(flight.altitude * 3.28084).toLocaleString()} FT` : 'N/A'}</div>
                  </div>
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">SPEED</div>
                    <div className="font-bold text-foreground">{flight.velocity ? `${Math.round(flight.velocity * 1.94384)} KTS` : 'N/A'}</div>
                  </div>
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">HEADING</div>
                    <div className="font-bold text-foreground">{flight.heading ? `${Math.round(flight.heading)}°` : 'N/A'}</div>
                  </div>
                  <div className="bg-background p-3 rounded border border-border">
                    <div className="text-[10px] text-muted-foreground">STATUS</div>
                    <div className="font-bold text-foreground">{flight.on_ground ? 'ON GROUND' : 'AIRBORNE'}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-muted-foreground text-xs uppercase">TIMESTAMPS (UTC)</div>
                <div className="bg-background p-3 rounded border border-border space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">FIRST DETECTED</span>
                    <span>{format(new Date(flight.first_seen), "yyyy-MM-dd HH:mm:ss")}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">LAST CONTACT</span>
                    <span>{format(new Date(flight.last_seen), "yyyy-MM-dd HH:mm:ss")}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">DURATION</span>
                    <span>{Math.round((new Date(flight.last_seen).getTime() - new Date(flight.first_seen).getTime()) / 60000)} MINS</span>
                  </div>
                </div>
              </div>

              {(flight.origin_airport || flight.destination_airport) && (
                <div className="space-y-2">
                  <div className="text-muted-foreground text-xs uppercase">ROUTING</div>
                  <div className="flex items-center gap-4 bg-background p-4 rounded border border-border">
                    <div className="flex-1 text-center font-bold text-lg">{flight.origin_airport || '???'}</div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div className="flex-1 text-center font-bold text-lg">{flight.destination_airport || '???'}</div>
                  </div>
                </div>
              )}
              
            </div>
          </ScrollArea>
        ) : (
          <div className="text-center text-muted-foreground py-8 text-sm">NO DOSSIER AVAILABLE</div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function FlightHistory() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedFlightId, setSelectedFlightId] = useState<number | null>(null);
  
  const { data, isLoading } = useGetFlightHistory({ 
    page, 
    limit: 20, 
    search: search || undefined 
  });

  const { refetch: fetchCsv } = useExportFlights({}, { query: { enabled: false } });

  const handleExport = async () => {
    try {
      const { data: csvData } = await fetchCsv();
      if (csvData) {
        const blob = new Blob([csvData], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `flight-history-${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      }
    } catch (e) {
      console.error("Export failed", e);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-6 space-y-6">
      <FlightDetailSheet 
        id={selectedFlightId} 
        open={selectedFlightId !== null} 
        onOpenChange={(open) => !open && setSelectedFlightId(null)} 
      />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-mono font-bold text-primary flex items-center">
            <Plane className="mr-3 h-6 w-6" />
            FLIGHT HISTORY LOG
          </h1>
          <p className="text-muted-foreground font-mono text-sm mt-1">RECORD OF ALL IDENTIFIED TARGETS IN AIRSPACE</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search callsign..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9 font-mono bg-card border-border text-sm"
            />
          </div>
          <Button variant="outline" onClick={handleExport} className="font-mono">
            <Download className="mr-2 h-4 w-4" />
            EXPORT CSV
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-md border border-border bg-card">
        <Table>
          <TableHeader className="bg-muted/50 font-mono sticky top-0 z-10 backdrop-blur-sm">
            <TableRow className="border-border">
              <TableHead className="w-[100px] text-primary">DATE/TIME</TableHead>
              <TableHead className="text-primary">CALLSIGN</TableHead>
              <TableHead className="text-primary">TYPE</TableHead>
              <TableHead className="text-primary">AIRLINE</TableHead>
              <TableHead className="text-right text-primary">ALTITUDE (FT)</TableHead>
              <TableHead className="text-right text-primary">SPEED (KTS)</TableHead>
              <TableHead className="text-right text-primary">ORIGIN</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="font-mono text-sm">
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  SCANNING DATABASE...
                </TableCell>
              </TableRow>
            ) : data?.flights?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  NO RECORDS FOUND
                </TableCell>
              </TableRow>
            ) : (
              data?.flights?.map((flight) => (
                <TableRow 
                  key={flight.id} 
                  className="border-border hover:bg-white/5 transition-colors cursor-pointer"
                  onClick={() => setSelectedFlightId(flight.id)}
                >
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {format(new Date(flight.first_seen), "MMM dd HH:mm")}
                  </TableCell>
                  <TableCell className="font-bold text-foreground">
                    {flight.callsign?.trim() || flight.icao24.toUpperCase()}
                  </TableCell>
                  <TableCell>{flight.aircraft_type || '-'}</TableCell>
                  <TableCell>{flight.airline || '-'}</TableCell>
                  <TableCell className="text-right">
                    {flight.altitude ? Math.round(flight.altitude * 3.28084).toLocaleString() : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    {flight.velocity ? Math.round(flight.velocity * 1.94384) : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    {flight.origin_country ? (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">{flight.origin_country}</Badge>
                    ) : '-'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-border">
        <div className="text-xs font-mono text-muted-foreground">
          TOTAL RECORDS: {data?.total || 0}
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            size="sm" 
            disabled={page === 1}
            onClick={() => setPage(p => p - 1)}
            className="font-mono h-8"
          >
            PREV
          </Button>
          <Button 
            variant="outline" 
            size="sm"
            disabled={!data || data.flights.length < data.limit}
            onClick={() => setPage(p => p + 1)}
            className="font-mono h-8"
          >
            NEXT
          </Button>
        </div>
      </div>
    </div>
  );
}
