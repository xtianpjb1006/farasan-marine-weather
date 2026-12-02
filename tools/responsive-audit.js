// Dev-only: run with the Playwright MCP "run code" tool against `vite preview`.
// Reports horizontal overflow and interactive elements under 44×44 px per route and width.
async (page) => {
  const routes = [
    "/", "/?day=tomorrow", "/forecast", "/map?day=2026-11-30", "/history?month=2026-11",
    "/history/table?from=2026-11-01&to=2026-11-30", "/day/2026-11-30", "/reports", "/reports/export", "/settings", "/settings/points",
  ];
  const out = {};
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const r of routes) {
      await page.goto(`http://127.0.0.1:4173/?a=${Date.now()}#${r}`);
      await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && !/Loading/.test(document.querySelector(".statusbar")?.textContent ?? ""), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(400);
      out[`${w} ${r}`] = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const overflow = document.documentElement.scrollWidth - vw;
        const wide = [...document.querySelectorAll("body *")]
          .filter((e) => { const b = e.getBoundingClientRect(); return b.right > vw + 1 && b.width > 0 && !e.closest(".scroll-x, .strip, .leaflet-container, .recharts-wrapper, .tabs"); })
          .slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join(".")}`);
        const small = {};
        for (const e of document.querySelectorAll("a[href], button, input, select, [role=button]")) {
          if (e.closest(".leaflet-control-attribution, .recharts-wrapper")) continue;
          const b = e.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(e).visibility === "hidden") continue;
          const target = e.closest("label") ?? e; // a checkbox's label is its hit area
          const t = target.getBoundingClientRect();
          if (t.width < 44 || t.height < 44) {
            const k = `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""} ${Math.round(t.width)}×${Math.round(t.height)}`;
            small[k] = (small[k] ?? 0) + 1;
          }
        }
        return { overflow, wide, small };
      });
    }
  }
  return out;
}
