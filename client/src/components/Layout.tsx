import { Link, Outlet } from "react-router-dom";

const nav = [
  { to: "/", label: "Interactions" },
  { to: "/scheduler", label: "Scheduler" },
  { to: "/settings", label: "Settings" },
  { to: "/message", label: "Message" },
  { to: "/raw", label: "Raw GET" },
];

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center gap-4">
          <h1 className="text-lg font-semibold text-white tracking-tight">
            Discord control panel
          </h1>
          <nav className="flex flex-wrap gap-2">
            {nav.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="px-3 py-1.5 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
