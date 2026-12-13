import {
  DEFAULT_SIDEBAR_VARIANT,
  DEFAULT_THEME,
  SIDEBAR_VARIANT_STORAGE_KEY,
  SIDEBAR_VARIANTS,
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
} from "./preferences"

// This runs synchronously before CSS or the React bundle can load.
export function buildAntiFoucBootScript(): string {
  const config = JSON.stringify({
    themes: THEME_OPTIONS,
    sidebarVariants: SIDEBAR_VARIANTS,
    defaultSidebarVariant: DEFAULT_SIDEBAR_VARIANT,
    defaultTheme: DEFAULT_THEME,
    sidebarVariantKey: SIDEBAR_VARIANT_STORAGE_KEY,
    themeKey: THEME_STORAGE_KEY,
  })

  return `(function () {
    var config = ${config};
    var root = document.documentElement;
    var location = window.location;
    var path = location.pathname;
    var preview = path === "/preview" || path.startsWith("/preview/");
    var params = new URLSearchParams(location.search);
    var changed = false;

    function normalize(value, choices) {
      var normalized = (value || "").trim().toLowerCase();
      return choices.includes(normalized) ? normalized : null;
    }

    function preference(name, key, choices, fallback) {
      var raw = params.get(name);
      var query = normalize(raw, choices);
      if (query && !preview) {
        if (raw !== query) {
          params.set(name, query);
          changed = true;
        }
        try { localStorage.setItem(key, query); } catch { /* Storage may be blocked. */ }
      }
      if (query) return query;
      try {
        return normalize(localStorage.getItem(key), choices) || fallback;
      } catch {
        return fallback;
      }
    }

    var theme = preference("theme", config.themeKey, config.themes, config.defaultTheme);
    var sidebar = preference("sidebar", config.sidebarVariantKey, config.sidebarVariants, config.defaultSidebarVariant);
    var dir = normalize(params.get("dir"), ["ltr", "rtl"]);
    if (dir) root.setAttribute("dir", dir);
    if (theme === "system") {
      theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
    root.setAttribute("data-sidebar-variant", sidebar);
    if (changed) {
      window.history.replaceState(window.history.state, "", path + "?" + params + (location.hash || ""));
    }
  })();`
}
