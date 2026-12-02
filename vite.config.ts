import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// One self-contained index.html: works from GitHub Pages and by double-click.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: "./",
  test: { globals: true },
});
