import { useState } from "react";
import { href } from "../router";

const I = (d: string) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const NAV = [
  { path: "/", label: "Dashboard", icon: I("M3 12h4l3-8 4 16 3-8h4") },
  { path: "/forecast", label: "Forecast", icon: I("M4 5h16v15H4zM4 10h16M9 3v4M15 3v4") },
  { path: "/map", label: "Map", icon: I("M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14") },
  { path: "/history", label: "History", icon: I("M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2") },
  { path: "/reports", label: "Reports", icon: I("M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7") },
  { path: "/settings", label: "Settings", icon: I("M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4") },
];
const MORE_ICON = I("M5 12h.01M12 12h.01M19 12h.01");

const section = (path: string) => "/" + (path.split("/")[1] ?? "");

export function AppShell({ path, children }: { path: string; children: React.ReactNode }) {
  const [more, setMore] = useState(false);
  const cur = section(path === "/" ? "/" : path.startsWith("/day") ? "/history" : path);
  const isCur = (p: string) => (p === "/" ? cur === "/" : cur === p);
  const moreActive = isCur("/reports") || isCur("/settings");

  return (
    <div className="shell">
      {/* hash routing: a "#main" href would change page, so move focus instead */}
      <a className="skip" href="#" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <nav className="rail" aria-label="Main">
        <div className="brand">
          <span className="brand-mark" aria-hidden>F</span>
          <span className="brand-text">Farasan</span>
        </div>
        {NAV.map((n) => (
          <a key={n.path} href={href(n.path)} className="rail-item" aria-current={isCur(n.path) ? "page" : undefined}>
            {n.icon}
            <span>{n.label}</span>
          </a>
        ))}
      </nav>

      <main className="main" id="main" tabIndex={-1}>{children}</main>

      <nav className="bottombar" aria-label="Main">
        {NAV.slice(0, 4).map((n) => (
          <a key={n.path} href={href(n.path)} className="bottom-item" aria-current={isCur(n.path) ? "page" : undefined} onClick={() => setMore(false)}>
            {n.icon}
            <span>{n.label}</span>
          </a>
        ))}
        <button className="bottom-item" aria-expanded={more} aria-current={moreActive ? "page" : undefined} onClick={() => setMore(!more)}>
          {MORE_ICON}
          <span>More</span>
        </button>
      </nav>

      {more && (
        <div className="sheet-backdrop" onClick={() => setMore(false)}>
          <div className="sheet" role="dialog" aria-label="More" onClick={(e) => e.stopPropagation()}>
            {NAV.slice(4).map((n) => (
              <a key={n.path} href={href(n.path)} className="sheet-item" onClick={() => setMore(false)}>
                {n.icon}
                <span>{n.label}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
