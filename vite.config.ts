import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/vector-balance-puzzle/",
  plugins: [react()],
  build: {
    target: "es2022",
  },
});
