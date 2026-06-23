import { useGetAnalyticsSummary, useGetTopAirlines, useGetTopAircraftTypes, useGetHourlyActivity, useGetDailyActivity } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, AreaChart, Area } from "recharts";
import { Plane, Calendar, Clock, Activity } from "lucide-react";
import { GetDailyActivityPeriod } from "@workspace/api-client-react/src/generated/api.schemas";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function StatCard({ title, value, subtitle, icon: Icon }: { title: string, value: string | number, subtitle?: string, icon: any }) {
  return (
    <Card className="bg-card border-border rounded-xl">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-mono font-medium text-muted-foreground uppercase">{title}</CardTitle>
        <Icon className="h-4 w-4 text-primary opacity-70" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold font-mono text-foreground">{value}</div>
        {subtitle && <p className="text-xs font-mono text-muted-foreground mt-1">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border p-3 rounded-lg shadow-lg font-mono text-sm">
        <p className="text-muted-foreground mb-1">{label}</p>
        <p className="text-primary font-bold">
          {payload[0].value} FLIGHTS
        </p>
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
    <div className="p-6 space-y-6 h-full overflow-y-auto">
      <div>
        <h1 className="text-2xl font-mono font-bold text-primary flex items-center">
          <Activity className="mr-3 h-6 w-6" />
          AIRSPACE ANALYTICS
        </h1>
        <p className="text-muted-foreground font-mono text-sm mt-1">STATISTICAL OVERVIEW OF TRACKED TARGETS</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title="Total Flights" 
          value={summary?.total_flights || 0} 
          icon={Plane} 
        />
        <StatCard 
          title="Today" 
          value={summary?.flights_today || 0} 
          icon={Calendar} 
        />
        <StatCard 
          title="Unique Airlines" 
          value={summary?.unique_airlines || 0} 
          icon={Activity} 
        />
        <StatCard 
          title="Avg Altitude" 
          value={summary?.avg_altitude ? `${Math.round(summary.avg_altitude * 3.28084).toLocaleString()} FT` : 'N/A'} 
          subtitle={`Avg Spd: ${summary?.avg_velocity ? Math.round(summary.avg_velocity * 1.94384) + ' KTS' : 'N/A'}`}
          icon={Activity} 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono text-primary uppercase">HOURLY ACTIVITY (UTC)</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourly || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="hour" tickFormatter={(tick) => `${tick}:00`} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="count" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorCount)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-mono text-primary uppercase">DAILY TREND</CardTitle>
            <Select value={period} onValueChange={(v: GetDailyActivityPeriod) => setPeriod(v)}>
              <SelectTrigger className="w-32 h-8 font-mono text-xs bg-background border-border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="font-mono text-xs">
                <SelectItem value="week">PAST 7 DAYS</SelectItem>
                <SelectItem value="month">PAST 30 DAYS</SelectItem>
                <SelectItem value="year">PAST YEAR</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={daily || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(tick) => new Date(tick).toLocaleDateString(undefined, {month:'short', day:'numeric'})} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono text-primary uppercase">TOP CARRIERS</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topAirlines || []} layout="vertical" margin={{ top: 10, right: 10, left: 20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={true} vertical={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis dataKey="airline" type="category" width={100} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} cursor={{fill: 'hsl(var(--muted)/0.2)'}} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="bg-card border-border rounded-xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-mono text-primary uppercase">TOP AIRCRAFT TYPES</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topAircraft || []} layout="vertical" margin={{ top: 10, right: 10, left: 20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={true} vertical={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis dataKey="aircraft_type" type="category" width={80} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} cursor={{fill: 'hsl(var(--muted)/0.2)'}} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
