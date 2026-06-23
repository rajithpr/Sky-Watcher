import {
  useGetAnalyticsSummary,
  useGetTopAirlines,
  useGetTopAircraftTypes,
  useGetHourlyActivity,
  useGetDailyActivity,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from "recharts";
import { Plane, Calendar, Activity } from "lucide-react";
import { GetDailyActivityPeriod } from "@workspace/api-client-react/src/generated/api.schemas";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ElementType;
}) {
  return (
    <Card className="bg-card border-border rounded-xl">
      <CardHeader className="flex flex-row items-center justify-between pb-1 px-4 pt-4">
        <CardTitle className="text-xs font-mono font-medium text-muted-foreground uppercase">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-primary opacity-70 shrink-0" />
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <div className="text-2xl font-bold font-mono text-foreground">{value}</div>
        {subtitle && <p className="text-xs font-mono text-muted-foreground mt-0.5">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border p-2.5 rounded-lg shadow-lg font-mono text-xs">
        <p className="text-muted-foreground mb-0.5">{label}</p>
        <p className="text-primary font-bold">{payload[0].value} FLIGHTS</p>
      </div>
    );
  }
  return null;
};

export default function AnalyticsDashboard() {
  const [period, setPeriod] = useState<GetDailyActivityPeriod>("week");

  const { data: summary } = useGetAnalyticsSummary();
  const { data: topAirlines } = useGetTopAirlines({ limit: 5 });
  const { data: topAircraft } = useGetTopAircraftTypes({ limit: 5 });
  const { data: hourly } = useGetHourlyActivity();
  const { data: daily } = useGetDailyActivity({ period });

  return (
    <div className="p-3 sm:p-5 space-y-4 sm:space-y-5 h-full overflow-y-auto">
      <div>
        <h1 className="text-base sm:text-xl font-mono font-bold text-primary flex items-center gap-2">
          <Activity className="h-5 w-5 shrink-0" />
          AIRSPACE ANALYTICS
        </h1>
        <p className="text-muted-foreground font-mono text-xs mt-0.5 hidden sm:block">
          STATISTICAL OVERVIEW OF TRACKED TARGETS
        </p>
      </div>

      {/* Stat cards — 2 col on mobile, 4 col on large */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard title="Total" value={summary?.total_flights || 0} icon={Plane} />
        <StatCard title="Today" value={summary?.flights_today || 0} icon={Calendar} />
        <StatCard
          title="Airlines"
          value={summary?.unique_airlines || 0}
          icon={Activity}
        />
        <StatCard
          title="Avg Altitude"
          value={
            summary?.avg_altitude
              ? `${Math.round(summary.avg_altitude * 3.28084).toLocaleString()} FT`
              : "N/A"
          }
          subtitle={
            summary?.avg_velocity
              ? `${Math.round(summary.avg_velocity * 1.94384)} KTS avg`
              : undefined
          }
          icon={Activity}
        />
      </div>

      {/* Charts — 1 col on mobile, 2 col on large */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Hourly activity */}
        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="pb-1 px-4 pt-4">
            <CardTitle className="text-xs font-mono text-primary uppercase">
              HOURLY ACTIVITY (UTC)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-52 sm:h-64 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourly || []} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tickFormatter={(t) => `${t}`}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  interval={3}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="hsl(var(--primary))"
                  fillOpacity={1}
                  fill="url(#colorCount)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Daily trend */}
        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-1 px-4 pt-4">
            <CardTitle className="text-xs font-mono text-primary uppercase">DAILY TREND</CardTitle>
            <Select value={period} onValueChange={(v: GetDailyActivityPeriod) => setPeriod(v)}>
              <SelectTrigger className="w-28 h-7 font-mono text-[11px] bg-background border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="font-mono text-xs">
                <SelectItem value="week">7 DAYS</SelectItem>
                <SelectItem value="month">30 DAYS</SelectItem>
                <SelectItem value="year">1 YEAR</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="h-52 sm:h-64 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily || []} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(t) =>
                    new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })
                  }
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Top carriers */}
        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="pb-1 px-4 pt-4">
            <CardTitle className="text-xs font-mono text-primary uppercase">TOP CARRIERS</CardTitle>
          </CardHeader>
          <CardContent className="h-48 sm:h-56 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topAirlines || []}
                layout="vertical"
                margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  horizontal={false}
                  vertical={true}
                />
                <XAxis
                  type="number"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  dataKey="airline"
                  type="category"
                  width={80}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted)/0.2)" }} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 3, 3, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Top aircraft types */}
        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="pb-1 px-4 pt-4">
            <CardTitle className="text-xs font-mono text-primary uppercase">
              TOP AIRCRAFT TYPES
            </CardTitle>
          </CardHeader>
          <CardContent className="h-48 sm:h-56 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topAircraft || []}
                layout="vertical"
                margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  horizontal={false}
                  vertical={true}
                />
                <XAxis
                  type="number"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  dataKey="aircraft_type"
                  type="category"
                  width={70}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted)/0.2)" }} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 3, 3, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
