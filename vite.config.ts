import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/EndBalloonPuzzle/",
  plugins: [react()],
  build: {
    target: "es2022",
  },
});
