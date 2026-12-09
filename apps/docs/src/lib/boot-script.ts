import {
  DEFAULT_SIDEBAR_VARIANT,
  DEFAULT_STYLE,
  DEFAULT_THEME,
  type LazyStyleStylesheetMap,
  SIDEBAR_VARIANT_STORAGE_KEY,
  SIDEBAR_VARIANTS,
  STYLE_NAMES,
  STYLE_PRESETS,
  STYLE_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from "./style-preference"

export function buildAntiFoucBootScript(
  stylesheetUrls: LazyStyleStylesheetMap = {},
): string {
  const payload = JSON.stringify({
    styles: STYLE_NAMES,
    sidebarVariants: SIDEBAR_VARIANTS,
    presets: Object.fromEntries(
      STYLE_NAMES.map((name) => [
        name,
        {
          fontFamily: STYLE_PRESETS[name].fontFamily,
          radius: STYLE_PRESETS[name].radius,
        },
      ]),
    ),
    defaultStyle: DEFAULT_STYLE,
    defaultSidebarVariant: DEFAULT_SIDEBAR_VARIANT,
    defaultTheme: DEFAULT_THEME,
    styleKey: STYLE_STORAGE_KEY,
    sidebarVariantKey: SIDEBAR_VARIANT_STORAGE_KEY,
    themeKey: THEME_STORAGE_KEY,
    stylesheetUrls,
  })

  return `(function(){try{var c=${payload};var d=document;var r=d.documentElement;var p=window.location.pathname||"/";var isPreview=p==="/preview"||p.indexOf("/preview/")===0;var isRootScope=isPreview||p==="/playgrounds"||p.indexOf("/playgrounds/")===0;r.setAttribute("data-docs-scope",isRootScope?"root":"host");var q=new URLSearchParams(window.location.search);var rawS=q.get("style");var rawT=q.get("theme");var rawSv=q.get("sidebar");var rawD=q.get("dir");function normS(v){if(!v)return null;var n=String(v).trim().toLowerCase().replace(/^base-/,"");return c.styles.indexOf(n)>=0?n:null;}function normT(v){if(!v)return null;var n=String(v).trim().toLowerCase();return n==="light"||n==="dark"||n==="system"?n:null;}function normSv(v){if(!v)return null;var n=String(v).trim().toLowerCase();return c.sidebarVariants.indexOf(n)>=0?n:null;}var qs=normS(rawS);var qt=normT(rawT);var qsv=normSv(rawSv);var ss=null;var st=null;var ssv=null;try{ss=normS(localStorage.getItem(c.styleKey));st=normT(localStorage.getItem(c.themeKey));ssv=normSv(localStorage.getItem(c.sidebarVariantKey));}catch(e){}var s=qs||ss||c.defaultStyle;var t=qt||st||c.defaultTheme;var sv=qsv||ssv||c.defaultSidebarVariant;if(!isPreview){try{if(qs)localStorage.setItem(c.styleKey,s);if(qt)localStorage.setItem(c.themeKey,t);if(qsv)localStorage.setItem(c.sidebarVariantKey,sv);}catch(e){}var changed=false;if(qs&&rawS!==s){q.set("style",s);changed=true;}if(qt&&rawT!==t){q.set("theme",t);changed=true;}if(qsv&&rawSv!==sv){q.set("sidebar",sv);changed=true;}if(changed&&window.history&&window.history.replaceState){var ns=q.toString();window.history.replaceState(window.history.state,"",p+(ns?"?"+ns:"")+(window.location.hash||""));}}if(rawD){var dir=String(rawD).trim().toLowerCase();if(dir==="rtl"||dir==="ltr"){r.setAttribute("dir",dir);}}var resolvedT=t==="system"?(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):t;r.classList.remove("light","dark");r.classList.add(resolvedT);r.style.colorScheme=resolvedT;for(var i=0;i<c.styles.length;i++){if(c.styles[i]!==s)r.classList.remove("style-"+c.styles[i]);}r.classList.add("style-"+s);r.setAttribute("data-style",s);r.setAttribute("data-sidebar-variant",sv);var meta=c.presets[s];if(meta){r.style.setProperty("--docs-style-font-sans",meta.fontFamily);r.style.setProperty("--docs-style-font-heading",meta.fontFamily);r.style.setProperty("--docs-style-radius",meta.radius);}if(s!=="nova"&&c.stylesheetUrls&&c.stylesheetUrls[s]&&d.head){var existing=d.head.querySelector('link[data-docs-style-sheet="'+s+'"]');if(!existing){var l=d.createElement("link");l.rel="stylesheet";l.href=c.stylesheetUrls[s];l.setAttribute("data-docs-style-sheet",s);l.onload=function(){l.setAttribute("data-loaded","true");};l.onerror=function(){l.setAttribute("data-load-error","true");l.remove();};d.head.appendChild(l);}}}catch(e){}})();`
}
