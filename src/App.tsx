import { AppShell } from "./components/AppShell";
import { Dashboard } from "./pages/Dashboard";
import { DayReport } from "./pages/DayReport";
import { MapPage } from "./pages/MapPage";
import { Forecast } from "./pages/Forecast";
import { HistoryCalendar } from "./pages/History";
import { HistoryTable } from "./pages/HistoryTable";
import { DailyLog } from "./pages/Reports";
import { ExportPage } from "./pages/Export";
import { SettingsPage } from "./pages/Settings";
import { SettingsProvider } from "./state/settings";
import { useRoute } from "./router";

export function App() {
  const { path, query } = useRoute();
  const section = "/" + (path.split("/")[1] ?? "");
  let page;
  if (section === "/day") page = <DayReport key={path} date={path.split("/")[2] ?? ""} />;
  else if (section === "/map") page = <MapPage query={query} />;
  else if (section === "/forecast") page = <Forecast />;
  else if (path === "/history") page = <HistoryCalendar query={query} />;
  else if (path === "/history/table") page = <HistoryTable query={query} />;
  else if (path === "/reports") page = <DailyLog query={query} />;
  else if (path === "/reports/export") page = <ExportPage key={query.toString()} query={query} />;
  else if (section === "/settings") page = <SettingsPage path={path} />;
  else page = <Dashboard query={query} />; // unknown route → Dashboard (IA)
  return (
    <SettingsProvider>
      <AppShell path={path}>{page}</AppShell>
    </SettingsProvider>
  );
}
