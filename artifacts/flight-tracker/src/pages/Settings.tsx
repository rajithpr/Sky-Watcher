import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useGetHomeLocation, useSaveHomeLocation } from "@workspace/api-client-react";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Settings as SettingsIcon, Navigation, Database, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Separator } from "@/components/ui/separator";

const formSchema = z.object({
  label: z.string().min(1, "Label is required"),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  radius_km: z.coerce.number().min(1).max(500),
});

type FormValues = z.infer<typeof formSchema>;

export default function Settings() {
  const { data: homeLocation, isLoading } = useGetHomeLocation();
  const saveLocation = useSaveHomeLocation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { label: "Home Base", latitude: 0, longitude: 0, radius_km: 50 },
  });

  useEffect(() => {
    if (homeLocation) {
      form.reset({
        label: homeLocation.label,
        latitude: homeLocation.latitude,
        longitude: homeLocation.longitude,
        radius_km: homeLocation.radius_km,
      });
    }
  }, [homeLocation, form]);

  const onSubmit = (data: FormValues) => {
    saveLocation.mutate(
      { data },
      {
        onSuccess: () => toast.success("RADAR CALIBRATION SAVED"),
        onError: () => toast.error("FAILED TO SAVE CALIBRATION"),
      }
    );
  };

  const requestGps = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          form.setValue("latitude", Number(pos.coords.latitude.toFixed(6)));
          form.setValue("longitude", Number(pos.coords.longitude.toFixed(6)));
          toast.success("GPS COORDINATES ACQUIRED");
        },
        (err) => toast.error(`GPS FAILED: ${err.message}`)
      );
    } else {
      toast.error("GEOLOCATION UNAVAILABLE");
    }
  };

  return (
    <div className="p-3 sm:p-5 max-w-2xl mx-auto space-y-4 sm:space-y-6 h-full overflow-y-auto">
      <div>
        <h1 className="text-base sm:text-xl font-mono font-bold text-primary flex items-center gap-2">
          <SettingsIcon className="h-5 w-5 shrink-0" />
          SYSTEM CONFIGURATION
        </h1>
        <p className="text-muted-foreground font-mono text-xs mt-0.5 hidden sm:block">
          CONFIGURE RADAR PARAMETERS AND DATA SOURCES
        </p>
      </div>

      {/* Radar origin form */}
      <Card className="bg-card border-border">
        <CardHeader className="px-4 pt-4 pb-3">
          <CardTitle className="font-mono text-primary flex items-center text-sm gap-2">
            <Navigation className="h-4 w-4" />
            RADAR ORIGIN
          </CardTitle>
          <CardDescription className="font-mono text-xs uppercase">
            Set the center point for airspace scanning
          </CardDescription>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="label"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-mono text-xs text-muted-foreground">
                      LOCATION IDENTIFIER
                    </FormLabel>
                    <FormControl>
                      <Input {...field} className="font-mono bg-background border-border" />
                    </FormControl>
                    <FormMessage className="font-mono text-xs" />
                  </FormItem>
                )}
              />

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={requestGps}
                className="w-full font-mono text-xs bg-muted hover:bg-muted/80 text-muted-foreground"
              >
                <Navigation className="mr-2 h-3 w-3" />
                AUTO-DETECT VIA GPS
              </Button>

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="latitude"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs text-muted-foreground">
                        LATITUDE
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="any"
                          {...field}
                          className="font-mono bg-background border-border"
                        />
                      </FormControl>
                      <FormMessage className="font-mono text-xs" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="longitude"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="font-mono text-xs text-muted-foreground">
                        LONGITUDE
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="any"
                          {...field}
                          className="font-mono bg-background border-border"
                        />
                      </FormControl>
                      <FormMessage className="font-mono text-xs" />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="radius_km"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="font-mono text-xs text-muted-foreground">
                      SCAN RADIUS (KM)
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        {...field}
                        className="font-mono bg-background border-border"
                      />
                    </FormControl>
                    <FormDescription className="font-mono text-[10px] uppercase">
                      Maximum range: 500 km
                    </FormDescription>
                    <FormMessage className="font-mono text-xs" />
                  </FormItem>
                )}
              />

              <Button
                type="submit"
                className="w-full font-mono font-bold"
                disabled={saveLocation.isPending || isLoading}
              >
                {saveLocation.isPending ? "SAVING..." : "COMMIT CALIBRATION"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Data sources */}
      <Card className="bg-card border-border">
        <CardHeader className="px-4 pt-4 pb-3">
          <CardTitle className="font-mono text-primary flex items-center text-sm gap-2">
            <Database className="h-4 w-4" />
            DATA SOURCES
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 space-y-3 text-xs font-mono text-muted-foreground">
          <p>
            Live flight data is provided by the{" "}
            <span className="text-foreground font-bold">OpenSky Network</span>.
          </p>
          <Separator className="bg-border" />
          <div className="space-y-2">
            <div className="flex justify-between">
              <span>API STATUS</span>
              <span className="text-primary">OPERATIONAL</span>
            </div>
            <div className="flex justify-between">
              <span>UPDATE FREQ</span>
              <span className="text-foreground">15 SECONDS</span>
            </div>
            <div className="flex justify-between">
              <span>ATTRIBUTION</span>
              <a
                href="https://opensky-network.org"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                OPENSKY-NETWORK.ORG
              </a>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Privacy */}
      <Card className="bg-card border-border">
        <CardHeader className="px-4 pt-4 pb-3">
          <CardTitle className="font-mono text-primary flex items-center text-sm gap-2">
            <ShieldAlert className="h-4 w-4" />
            PRIVACY NOTICE
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4 text-xs font-mono text-muted-foreground space-y-2 uppercase leading-relaxed">
          <p>Location data (Radar Origin) is stored locally in your database instance.</p>
          <p>GPS coordinates are transmitted to OpenSky Network to retrieve nearby flights.</p>
          <p>Flight history is stored persistently to build your personal airspace analytics.</p>
        </CardContent>
      </Card>
    </div>
  );
}
