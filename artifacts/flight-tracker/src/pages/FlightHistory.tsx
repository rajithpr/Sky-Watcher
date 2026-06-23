import { useState } from "react";
import { useGetFlightHistory, useExportFlights, useGetFlightById } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download, Search, Plane, Loader2, ArrowRight, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TrackedFlight } from "@workspace/api-client-react/src/generated/api.schemas";

function FlightDetailSheet({
  id,
  open,
  onOpenChange,
}: {
  id: number | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: flight, isLoading } = useGetFlightById(id || 0, {
    query: { enabled: !!id && open },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="bg-card border-l border-border w-full sm:w-[480px] font-mono p-0">
        <SheetHeader className="border-b border-border px-4 py-4">
          <SheetTitle className="text-primary flex items-center font-bold font-mono text-sm">
            <Plane className="mr-2 h-4 w-4" />
            FLIGHT DOSSIER
          </SheetTitle>
          <SheetDescription className="text-muted-foreground font-mono text-xs">
            HISTORICAL DATABASE RECORD
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="flex justify-center items-center h-48">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : flight ? (
          <ScrollArea className="h-[calc(100dvh-100px)]">
            <div className="px-4 py-4 space-y-5 text-sm">
              <Section label="IDENTIFICATION">
                <Grid2>
                  <Cell label="CALLSIGN" value={flight.callsign || "UNKNOWN"} />
                  <Cell label="ICAO24" value={flight.icao24.toUpperCase()} />
                  <Cell label="REGISTRATION" value={flight.registration || "N/A"} />
                </Grid2>
              </Section>

              <Section label="OPERATIONAL">
                <Grid2>
                  <Cell label="AIRLINE" value={flight.airline || "UNKNOWN"} span2 />
                  <Cell label="AIRCRAFT TYPE" value={flight.aircraft_type || "UNKNOWN"} span2 />
                </Grid2>
              </Section>

              <Section label="FLIGHT METRICS">
                <Grid2>
                  <Cell
                    label="ALTITUDE"
                    value={
                      flight.altitude
                        ? `${Math.round(flight.altitude * 3.28084).toLocaleString()} FT`
                        : "N/A"
                    }
                  />
                  <Cell
                    label="SPEED"
                    value={
                      flight.velocity ? `${Math.round(flight.velocity * 1.94384)} KTS` : "N/A"
                    }
                  />
                  <Cell
                    label="HEADING"
                    value={flight.heading ? `${Math.round(flight.heading)}°` : "N/A"}
                  />
                  <Cell label="STATUS" value={flight.on_ground ? "ON GROUND" : "AIRBORNE"} />
                </Grid2>
              </Section>

              <Section label="TIMESTAMPS (UTC)">
                <div className="bg-background rounded border border-border p-3 space-y-2 text-xs">
                  <Row label="FIRST DETECTED" value={format(new Date(flight.first_seen), "yyyy-MM-dd HH:mm:ss")} />
                  <Row label="LAST CONTACT" value={format(new Date(flight.last_seen), "yyyy-MM-dd HH:mm:ss")} />
                  <Row
                    label="DURATION"
                    value={`${Math.round(
                      (new Date(flight.last_seen).getTime() - new Date(flight.first_seen).getTime()) / 60000
                    )} MINS`}
                  />
                </div>
              </Section>

              {(flight.origin_airport || flight.destination_airport) && (
                <Section label="ROUTING">
                  <div className="flex items-center gap-3 bg-background p-4 rounded border border-border">
                    <div className="flex-1 text-center font-bold text-lg">
                      {flight.origin_airport || "???"}
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 text-center font-bold text-lg">
                      {flight.destination_airport || "???"}
                    </div>
                  </div>
                </Section>
              )}
            </div>
          </ScrollArea>
        ) : (
          <div className="text-center text-muted-foreground py-8 text-sm font-mono">
            NO DOSSIER AVAILABLE
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-muted-foreground text-[10px] uppercase tracking-wider">{label}</div>
      {children}
    </div>
  );
}

function Grid2({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}

function Cell({
  label,
  value,
  span2,
}: {
  label: string;
  value: string;
  span2?: boolean;
}) {
  return (
    <div className={`bg-background p-2.5 rounded border border-border ${span2 ? "col-span-2" : ""}`}>
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="font-bold text-foreground text-xs mt-0.5">{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground font-medium">{value}</span>
    </div>
  );
}

function FlightCard({ flight, onClick }: { flight: TrackedFlight; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left p-3 border-b border-border hover:bg-white/5 transition-colors active:bg-white/10"
    >
      <div className="flex items-center justify-between mb-1">
        <span className="font-mono font-bold text-foreground text-sm">
          {flight.callsign?.trim() || flight.icao24.toUpperCase()}
        </span>
        <div className="flex items-center gap-1.5">
          {flight.origin_country && (
            <Badge variant="outline" className="text-[10px] text-muted-foreground px-1.5 py-0">
              {flight.origin_country}
            </Badge>
          )}
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </div>
      </div>
      <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
        <span>{format(new Date(flight.first_seen), "MMM dd HH:mm")}</span>
        {flight.altitude && (
          <span className="text-foreground/70">
            {Math.round(flight.altitude * 3.28084).toLocaleString()} FT
          </span>
        )}
        {flight.velocity && (
          <span className="text-foreground/70">{Math.round(flight.velocity * 1.94384)} KTS</span>
        )}
      </div>
      {(flight.airline || flight.aircraft_type) && (
        <div className="font-mono text-[11px] text-muted-foreground mt-0.5">
          {[flight.airline, flight.aircraft_type].filter(Boolean).join(" · ")}
        </div>
      )}
    </button>
  );
}

export default function FlightHistory() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selectedFlightId, setSelectedFlightId] = useState<number | null>(null);

  const { data, isLoading } = useGetFlightHistory({
    page,
    limit: 20,
    search: search || undefined,
  });

  const { refetch: fetchCsv } = useExportFlights({}, { query: { enabled: false } });

  const handleExport = async () => {
    try {
      const { data: csvData } = await fetchCsv();
      if (csvData) {
        const blob = new Blob([csvData], { type: "text/csv" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `flight-history-${new Date().toISOString().split("T")[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      }
    } catch (_) {}
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <FlightDetailSheet
        id={selectedFlightId}
        open={selectedFlightId !== null}
        onOpenChange={(open) => !open && setSelectedFlightId(null)}
      />

      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-border shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-mono font-bold text-primary flex items-center gap-2">
            <Plane className="h-4 w-4 shrink-0" />
            FLIGHT HISTORY
          </h1>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="font-mono text-xs h-8"
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            <span className="hidden sm:inline">EXPORT CSV</span>
            <span className="sm:hidden">CSV</span>
          </Button>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search callsign, ICAO..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-8 font-mono bg-card border-border text-sm h-9"
          />
        </div>
      </div>

      {/* Desktop table / Mobile card list */}
      <div className="flex-1 overflow-auto">
        {/* Desktop table — hidden on small screens */}
        <div className="hidden sm:block h-full">
          <Table>
            <TableHeader className="bg-muted/50 font-mono sticky top-0 z-10 backdrop-blur-sm">
              <TableRow className="border-border">
                <TableHead className="text-primary text-xs">DATE/TIME</TableHead>
                <TableHead className="text-primary text-xs">CALLSIGN</TableHead>
                <TableHead className="text-primary text-xs">TYPE</TableHead>
                <TableHead className="text-primary text-xs">AIRLINE</TableHead>
                <TableHead className="text-right text-primary text-xs">ALT (FT)</TableHead>
                <TableHead className="text-right text-primary text-xs">SPD (KTS)</TableHead>
                <TableHead className="text-right text-primary text-xs">ORIGIN</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="font-mono text-xs">
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    SCANNING DATABASE...
                  </TableCell>
                </TableRow>
              ) : data?.flights?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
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
                    <TableCell>{flight.aircraft_type || "-"}</TableCell>
                    <TableCell>{flight.airline || "-"}</TableCell>
                    <TableCell className="text-right">
                      {flight.altitude
                        ? Math.round(flight.altitude * 3.28084).toLocaleString()
                        : "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      {flight.velocity ? Math.round(flight.velocity * 1.94384) : "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      {flight.origin_country ? (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          {flight.origin_country}
                        </Badge>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Mobile card list */}
        <div className="sm:hidden">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground font-mono text-sm">
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              SCANNING...
            </div>
          ) : data?.flights?.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground font-mono text-sm">
              NO RECORDS FOUND
            </div>
          ) : (
            data?.flights?.map((flight) => (
              <FlightCard
                key={flight.id}
                flight={flight}
                onClick={() => setSelectedFlightId(flight.id)}
              />
            ))
          )}
        </div>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-4 py-3 border-t border-border shrink-0">
        <span className="text-xs font-mono text-muted-foreground">
          {data?.total || 0} RECORDS
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            className="font-mono h-8 text-xs"
          >
            PREV
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!data || data.flights.length < data.limit}
            onClick={() => setPage((p) => p + 1)}
            className="font-mono h-8 text-xs"
          >
            NEXT
          </Button>
        </div>
      </div>
    </div>
  );
}
