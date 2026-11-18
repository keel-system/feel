import { defineConfig } from "vite"
import tailwindcss from "@tailwindcss/vite"
import { readdirSync } from "node:fs"
import { resolve } from "node:path"

// Cada página .html en components/ es una entrada de la app multi-página
const pages = Object.fromEntries(
  readdirSync(resolve(import.meta.dirname, "components"))
    .filter((file) => file.endsWith(".html"))
    .map((file) => [file.replace(".html", ""), resolve(import.meta.dirname, "components", file)]),
)

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: { index: resolve(import.meta.dirname, "index.html"), ...pages },
    },
  },
})
