import lyraStylesheetUrl from "../styles/style-lyra.css?url"
import maiaStylesheetUrl from "../styles/style-maia.css?url"
import miraStylesheetUrl from "../styles/style-mira.css?url"
import vegaStylesheetUrl from "../styles/style-vega.css?url"
import type { LazyStyleStylesheetMap } from "./style-preference"

export const LAZY_STYLE_STYLESHEET_URLS: LazyStyleStylesheetMap = {
  vega: vegaStylesheetUrl,
  maia: maiaStylesheetUrl,
  lyra: lyraStylesheetUrl,
  mira: miraStylesheetUrl,
}
