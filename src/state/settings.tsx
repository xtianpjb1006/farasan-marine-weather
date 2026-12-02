import { createContext, useContext, useLayoutEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, sanitizeSettings, saveSettings, type Settings } from "../lib/settingsStore";

export { DEFAULT_SETTINGS, type Settings };

export const SettingsContext = createContext<Settings>(DEFAULT_SETTINGS);
const UpdateContext = createContext<(s: Settings) => boolean>(() => false);

/** Per-device settings (localStorage). Every view reads them here, so changes apply everywhere at once. */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState(loadSettings);
  // Tokens switch on <html data-theme>; "system" removes it so prefers-color-scheme decides.
  useLayoutEffect(() => {
    if (s.theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = s.theme;
  }, [s.theme]);
  const update = (next: Settings) => {
    const clean = sanitizeSettings(next);
    setS(clean);
    return saveSettings(clean);
  };
  return (
    <SettingsContext.Provider value={s}>
      <UpdateContext.Provider value={update}>{children}</UpdateContext.Provider>
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);
export const useUpdateSettings = () => useContext(UpdateContext);
export const enabledPoints = (s: Settings) => s.points.filter((p) => p.enabled);
