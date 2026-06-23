import { Link, useLocation } from "wouter";
import { Activity, History, BarChart3, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { name: "Radar", href: "/", icon: Activity },
  { name: "History", href: "/history", icon: History },
  { name: "Analytics", href: "/analytics", icon: BarChart3 },
  { name: "Settings", href: "/settings", icon: Settings },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Desktop sidebar — hidden on mobile */}
      <aside className="hidden md:flex w-56 border-r border-border bg-card flex-col z-20 shrink-0">
        <div className="h-14 flex items-center px-5 border-b border-border shrink-0">
          <Activity className="w-5 h-5 text-primary mr-2.5 shrink-0" />
          <span className="font-mono font-bold text-base tracking-widest text-primary truncate">OVERFLIGHT</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-3">
          <ul className="space-y-0.5 px-2">
            {navigation.map((item) => {
              const isActive = location === item.href;
              return (
                <li key={item.name}>
                  <Link href={item.href} className="block">
                    <div
                      className={cn(
                        "flex items-center px-3 py-2.5 rounded-md font-mono text-sm transition-colors duration-150 cursor-pointer",
                        isActive
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                      )}
                    >
                      <item.icon className={cn("w-4 h-4 mr-3 shrink-0", isActive ? "text-primary" : "")} />
                      {item.name}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 bg-background relative overflow-hidden">
        {/* Mobile top bar */}
        <div className="md:hidden flex items-center h-12 px-4 border-b border-border bg-card shrink-0 z-20">
          <Activity className="w-4 h-4 text-primary mr-2 shrink-0" />
          <span className="font-mono font-bold text-sm tracking-widest text-primary">OVERFLIGHT</span>
        </div>

        {/* Page content — takes all remaining height minus mobile bottom nav */}
        <div className="flex-1 min-h-0 overflow-hidden pb-14 md:pb-0">
          {children}
        </div>

        {/* Mobile bottom nav */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-card border-t border-border z-30 flex items-stretch">
          {navigation.map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.name} href={item.href} className="flex-1">
                <div
                  className={cn(
                    "flex flex-col items-center justify-center h-full gap-1 font-mono text-[10px] transition-colors duration-150",
                    isActive ? "text-primary" : "text-muted-foreground"
                  )}
                >
                  <item.icon className={cn("w-5 h-5", isActive ? "text-primary" : "")} />
                  <span>{item.name}</span>
                </div>
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}
