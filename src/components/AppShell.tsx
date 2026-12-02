import { useState } from "react";
import { href } from "../router";
import { useSettings, useUpdateSettings } from "../state/settings";
import { THEMES, type Theme } from "../lib/settingsStore";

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
const THEME_UI: Record<Theme, { label: string; icon: React.ReactNode }> = {
  system: { label: "Theme: Auto", icon: I("M4 5h16v11H4zM8 20h8M12 16v4") },
  light: { label: "Theme: Light", icon: I("M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z") },
  dark: { label: "Theme: Dark", icon: I("M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z") },
};

/** Cycles Auto (follow device) → Light → Dark. Saved per device with the other settings. */
function ThemeButton({ className }: { className: string }) {
  const s = useSettings();
  const save = useUpdateSettings();
  const next = THEMES[(THEMES.indexOf(s.theme) + 1) % THEMES.length];
  const ui = THEME_UI[s.theme];
  return (
    <button className={className} onClick={() => save({ ...s, theme: next })} aria-label={`${ui.label}. Switch to ${THEME_UI[next].label.replace("Theme: ", "")}`}>
      {ui.icon}
      <span>{ui.label.replace("Theme: ", "")}</span>
    </button>
  );
}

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
        <ThemeButton className="rail-item rail-theme" />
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
            <ThemeButton className="sheet-item" />
          </div>
        </div>
      )}
    </div>
  );
}
