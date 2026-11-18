import "./app.css"

const components = [
  "button", "input", "select", "checkbox", "toggle", "card", "badge",
  "alert", "modal", "tabs", "menu", "navbar", "dropdown", "table",
]
const themes = ["feel-light", "feel-dark", "light", "dark"]

const current = location.pathname.split("/").pop().replace(".html", "") || "index"
const link = (href, label, name) =>
  `<li><a href="${href}" class="${current === name ? "menu-active" : ""}">${label}</a></li>`

const sidebar = document.querySelector("#sidebar")
if (sidebar) {
  sidebar.innerHTML = `
    <a href="/" class="block px-4 py-5 text-xl font-bold">feel<span class="text-primary">system</span></a>
    <ul class="menu w-full">
      <li class="menu-title">Foundations</li>
      ${link("/", "Colores y tokens", "index")}
      <li class="menu-title">Componentes</li>
      ${components.map((c) => link(`/components/${c}.html`, c[0].toUpperCase() + c.slice(1), c)).join("")}
    </ul>`
}

const switcher = document.querySelector("#theme-switcher")
if (switcher) {
  const saved = (() => {
    try { return localStorage.getItem("feel-theme") } catch { return null }
  })()
  if (saved) document.documentElement.dataset.theme = saved
  switcher.innerHTML = themes
    .map((t) => `<option value="${t}" ${saved === t ? "selected" : ""}>${t}</option>`)
    .join("")
  switcher.addEventListener("change", (e) => {
    document.documentElement.dataset.theme = e.target.value
    try { localStorage.setItem("feel-theme", e.target.value) } catch {}
  })
}
