// Dev-only: run with the Playwright MCP "run code" tool against `vite preview`.
// Injects axe-core into the test browser (never bundled) and reports WCAG A/AA violations per route and width.
async (page) => {
  const routes = [
    "/", "/forecast", "/map?day=2026-11-30", "/history?month=2026-11", "/history/table?from=2026-11-01&to=2026-11-30",
    "/day/2026-11-30", "/reports", "/reports/export", "/settings", "/settings/points",
  ];
  const out = {};
  for (const [w, h] of [[390, 844], [1280, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const r of routes) {
      await page.goto(`http://127.0.0.1:4173/?a=${Date.now()}#${r}`);
      await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && !/Loading/.test(document.querySelector(".statusbar")?.textContent ?? ""), null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(500);
      await page.addScriptTag({ url: "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js" });
      const v = await page.evaluate(async () => {
        const res = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
        return res.violations.map((x) => `${x.impact} ${x.id} ×${x.nodes.length}: ${x.nodes[0].target.join(" ")}`);
      });
      if (v.length) out[`${w} ${r}`] = v;
    }
  }
  return Object.keys(out).length ? out : "no violations";
}
