export const FORBIDDEN_PACKAGES = Object.freeze([
  "@radix-ui/",
  "vaul",
  "motion/react",
  "motion",
  "framer-motion",
  "cmdk",
])

export const ICON_LIBRARY_PACKAGES = Object.freeze([
  "lucide-react",
  "@tabler/icons-react",
  "hugeicons-react",
  "@hugeicons/react",
  "@hugeicons/core-free-icons",
  "@phosphor-icons/react",
  "react-icons",
  "remixicon",
  "@remixicon/react",
  "@heroicons/react",
])

const CORE_STYLE_HELPER_PACKAGES = Object.freeze([
  "cn",
  "clsx",
  "tailwind-merge",
  "class-variance-authority",
  "tailwindcss",
  "tw-animate-css",
])

export const CORE_FORBIDDEN_STYLE_ALIASES = Object.freeze(["@/lib/utils"])

export const CORE_ALWAYS_FORBIDDEN_PACKAGES = Object.freeze([
  "react-aria-components",
  ...CORE_STYLE_HELPER_PACKAGES,
  ...ICON_LIBRARY_PACKAGES,
  ...FORBIDDEN_PACKAGES,
])

export const CORE_FORBIDDEN_ROOT_BARRELS = Object.freeze(
  new Set(["@base-ui/react", "date-fns"]),
)

export const CORE_STYLESHEET_IMPORT_RE =
  /\.(?:css|scss|sass|less|styl)(?:\?.*)?$/i
