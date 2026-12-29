import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig({
  plugins: [viteSingleFile()],
  server: { open: "/app.html" },
  build: {
    target: "safari16",
    outDir: "dist",
    rolldownOptions: { input: "app.html" },
  },
});
