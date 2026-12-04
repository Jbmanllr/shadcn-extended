# Recherche : limites de `react-day-picker` v10, `TZDate`, transitions DST et prérequis d'extraction pour `DateTimePicker`

- **Ticket :** [#154](https://github.com/Jbmanllr/shadcn-extended/issues/154) (sous la Wayfinder Map [#152](https://github.com/Jbmanllr/shadcn-extended/issues/152))
- **Date :** 2026-12-04
- **Environnement vérifié :** `react-day-picker@10.0.2`, `date-fns@4.4.0`, `@date-fns/tz@1.5.0` (dépendance transitive de `react-day-picker`), Node `v26.13.1`, dépôt `origin/main` (`1175592`) et branche active `fix/qa-remediation-146-151` (`65e20af`).

---

## Synthèse décisionnelle

| Sujet                                              | Constat vérifié (sources primaires + Node 26)                                                                                                                                                                                                                                                                                                                                                   | Impact / Garde-fou pour la spec `DateTimePicker`                                                                                                                                                                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`useSingle` (`react-day-picker@10.0.2`)**        | `select()` renvoie toujours `day.date` (`00:00:00.000`, `01:00:00.000` sur un saut DST à minuit, ou `12:00:00.000` avec `noonSafe`), ce qui **efface l'heure**. Sur re-clic du jour déjà sélectionné : `undefined` si `required` est faux (efface tout), ou `triggerDate` sans heure si `required: true`. `DatePickerCalendarAdapter` jette `triggerDate`/`modifiers`/`e`.                      | Ne jamais propager `next` brut dans le **Staged Draft**. Extraire uniquement `(year, month, day)` et recomposer avec l'heure courante (ou `defaultTime`). Court-circuiter si re-clic du même jour avec conservation d'heure ; exposer `triggerDate` dans l'adaptateur calendrier. |
| **`timeZone` & `TZDate`**                          | `timeZone`, `noonSafe` et `dateLib` sont marqués **`experimental`** dans `props.d.ts`. Seul `TZDate` est ré-exporté par `react-day-picker` (`@date-fns/tz` n'est pas dans `package.json`). `"UTC+2"` / `"GMT+2"` sont rejetés par `TZDate` et `Intl.DateTimeFormat`. Bug local découvert : `uncontrolledMonth` (`date-picker-base.tsx:527-536`) appelle `startOfMonth` sans re-zonage `TZDate`. | N'importer que `TZDate` depuis `"react-day-picker"` et les sous-chemins `"date-fns/*"`. Valider `timeZone` en amont (IANA ou offset ISO `±HH[:MM]`). Toujours re-zoner `defaultMonth`/`value`/`month` avant `startOfMonth`.                                                       |
| **DST spring-forward (heure inexistante)**         | `new TZDate(...)`, `date-fns/set` et `setHours` décalent tous en avant de la durée du saut (`02:30 → 03:30` à Paris/NY ; `02:15 → 02:45` à Lord Howe +30 min ; `00:30 → 01:30` à La Havane).                                                                                                                                                                                                    | Prévoir un résolveur mural classifiant `exact` / `nonexistent` / `ambiguous` (sémantique TC39 Temporal `"compatible"` par défaut : décalage avant ou créneau désactivé selon choix UX en grilling).                                                                               |
| **DST fall-back (heure ambiguë) — piège critique** | **`new TZDate(y, m, d, h, m, ..., tz)` et `date-fns/set` dépendent du fuseau système hôte** dans `@date-fns/tz@1.5.0` : `Europe/Paris 2027-10-31 02:30` renvoie `+01:00` sous hôte `UTC`/`America/New_York`/`America/Los_Angeles` mais `+02:00` sous hôte `Europe/Paris`/`Asia/Tokyo`.                                                                                                          | **Interdire** `new TZDate(y, m, d, h, m, ..., tz)` et `date-fns/set` pour la recomposition date+heure. Utiliser un résolveur déterministe à sonde `±24h` (zéro nouvelle dépendance npm), vérifié identique bit-à-bit sur 5 fuseaux hôtes.                                         |
| **Presets relatifs traversant minuit**             | `getTodayInTimeZone` tronque via `startOfDay`, ce qui casse les presets relatifs (`"Dans 2 h"` à `23:00`). En `captionLayout="dropdown"`, un preset franchissant le 31 déc. (`2026-12-31 23:00 + 2h → 2027-01-01`) dépasse `endMonth` par défaut de `react-day-picker` (`2026-12-31`).                                                                                                          | Fournir un ancrage `now` non tronqué aux presets `DateTimePicker` (et aligner `month` via `startOfMonth` dans le fuseau cible). Dépendre du correctif `#150` (`endMonth` futur-sûr).                                                                                              |
| **`Date` invalide (`new Date(NaN)`)**              | `formatDateValue`, `formatDateRangeValue`, `date-fns/format`, `CalendarDay` et **`TZDate.prototype.toString()`** lèvent `RangeError: Invalid time value` (ECMA-402 `PartitionDateTimePattern` / `TimeClip`). `areDatesEqual(NaN, NaN)` renvoie `true` mais `hasSingleDateValue` accepte `new Date(NaN)`.                                                                                        | Introduire `isValidDate(d)` + `isValidTimeZone(tz)` aux frontières (formatage, détection vide, validation de brouillon, calcul de mois, `getTodayInTimeZone`).                                                                                                                    |
| **Prérequis `#146`, `#150` & extraction coque**    | `#146` est commité (`e496ab0`) sur `fix/qa-remediation-146-151` (non mergé) et ajoute `[picker-zone-no-inset-override]`. `#150` est ouvert et non encore commité au `65e20af` ; il modifie `DatePickerCalendarAdapter`. `validateLayerImport` interdit à `ui/foundation/` d'importer `responsive-popover` (`ui/overlays/`).                                                                     | Attendre le merge de `#146` + `#150`. Placer la coque overlay partagée dans `registry/base/ui/pickers/` (après sous-groupement des dossiers saturés 15/15), sans aucun import `date-fns`/`react-day-picker`, et garder les zones internes en design padding pur.                  |

---

## 1. Comportement de `useSingle` dans `react-day-picker@10.0.2` et préservation de l'heure

### 1.1 Source exacte de `useSingle` et d'origine de `day.date`

Dans `node_modules/react-day-picker/dist/esm/selection/useSingle.js:11-41` :

- `isSelected(compareDate)` (`L16-18`) compare uniquement le jour calendaire via `dateLib.isSameDay(selected, compareDate)`, ignorant complètement l'heure.
- Au clic sur une cellule (`DayPicker.js:156-165`), `handleDayClick` appelle `select?.(day.date, m, e)` puis `onDayClick?.(day.date, m, e)`.
- Dans `useSingle.js:19-35` :
  ```js
  const select = (triggerDate, modifiers, e) => {
    let newDate = triggerDate
    if (!required && selected && selected && isSameDay(triggerDate, selected)) {
      // If the date is the same, clear the selection.
      newDate = undefined
    }
    if (!onSelect) {
      setSelected(newDate)
    }
    onSelect?.(newDate, triggerDate, modifiers, e)
    return newDate
  }
  ```
- **Quelle heure porte `day.date` (`triggerDate`) ?**
  - Les dates de la grille sont construites par `getDates()` (`node_modules/react-day-picker/dist/esm/helpers/getDates.js:18-45`) à partir de `firstMonth = startOfMonth(...)` (`getInitialMonth.js:24`) via `startOfWeek(firstMonth)` puis `addDays(startWeekFirstDate, i)`.
  - Par défaut, `day.date` est donc ancré à **`00:00:00.000`** (minuit local ou minuit dans `timeZone` sous forme de `TZDate`).
  - **Exception 1 (saut DST à minuit, vérifié en Node 26) :** dans un fuseau où le passage à l'heure d'été a lieu à `00:00 → 01:00` (ex. `America/Havana` le `2027-03-14`), `getDates` produit `2027-03-14T01:00:00.000-04:00` (**`01:00`**, pas `00:00`).
  - **Exception 2 (`noonSafe={true}` avec `timeZone`) :** `createNoonOverrides` (`node_modules/react-day-picker/dist/esm/noonDateLib.js:22, 36, 39, 105`) force toutes les dates générées à **`12:00:00.000`** dans le fuseau cible.

### 1.2 Matrice exacte des clics dans `mode="single"`

| Action utilisateur                       | `required`        | 1er arg `selected` passé à `onSelect`    | 2e arg `triggerDate` | Conséquence si transmis tel quel au draft                                     |
| ---------------------------------------- | ----------------- | ---------------------------------------- | -------------------- | ----------------------------------------------------------------------------- |
| Clic sur un **autre jour** (ex. 15 → 20) | `false` ou `true` | `day.date` (`00:00`, `01:00` ou `12:00`) | `day.date`           | **Écrase l'heure existante** (`14:30 → 00:00` ou `12:00`).                    |
| **Re-clic sur le jour déjà sélectionné** | `false` / omis    | **`undefined`**                          | `day.date`           | **Vide toute la sélection** (date **et** heure perdues !).                    |
| **Re-clic sur le jour déjà sélectionné** | `true`            | `day.date` (`00:00`, `01:00` ou `12:00`) | `day.date`           | **Réinitialise silencieusement l'heure** à minuit (ou midi avec `noonSafe`) ! |

### 1.3 Couplage actuel dans `DatePickerCalendarAdapter`

Dans `registry/base/ui/pickers/date-picker-base.tsx:1246-1289`, `buildCalendarSelectionProps` encapsule `onSelect` en :

```ts
const onSelect = (next: Date | undefined) => {
  selection.onSelect(next)
}
```

Les arguments `triggerDate`, `modifiers` et `e` de `OnSelectHandler<T>` (`node_modules/react-day-picker/dist/esm/types/props.d.ts:485`) sont **abandonnés**.

### 1.4 Méthode la plus sûre pour préserver l'heure dans `DateTimePicker`

1. **Ne jamais traiter `next` comme une valeur date+heure prête à l'emploi.** Le calendrier est strictement un sélecteur de triplet calendaire `(year, month, day)`.
2. **Traiter explicitement le re-clic sur le jour déjà sélectionné :**
   - Étendre `DatePickerCalendarSelectionProps` (ou l'adaptateur utilisé par `DateTimePicker`) pour relayer `(next, triggerDate)` de `OnSelectHandler`.
   - Si le re-clic sur le même jour ne doit **pas** vider la sélection d'un `DateTimePicker` (où **Clear** gère le vidage explicite), passer `required={true}` à `<Calendar>` (ou utiliser `triggerDate` quand `next === undefined`) **et** court-circuiter immédiatement quand un draft valide existe déjà sur le même jour (`isSameDay(zonedTrigger, zonedCurrent)`). Ce court-circuit évite également de ré-exécuter une résolution DST sur un instant fall-back déjà choisi (ex. seconde occurrence `02:30+01:00` qui rebasculerait sur la première occurrence `02:30+02:00`).
   - Si le re-clic en mode `required={false}` doit au contraire désélectionner, tester `next === undefined` **avant** toute recomposition horaire.
3. **Recomposer à partir des champs muraux explicites :**
   - Extraire `(year, month, day)` depuis `next` (déjà un `TZDate` dans `timeZone` quand `timeZone` est actif, voir `DayPicker.js:56-58` et `DateLib.js:79-87`).
   - Extraire `(hours, minutes, seconds, milliseconds)` depuis :
     1. le **Staged Draft** courant (s'il est une `Date` valide, converti en `TZDate(draft, timeZone)` si `timeZone` est défini),
     2. sinon une éventuelle composante horaire saisie avant la date (brouillon partiel date/heure),
     3. sinon un `defaultTime` configuré explicitement (ex. `"09:00"` ou `"00:00"`).
   - Combiner `(year, month, day, hours, minutes, seconds, 0)` via le **résolveur DST déterministe** décrit en §3.3 (et jamais via `new TZDate(y, m, d, h, min, ..., tz)` ni `date-fns/set`).

---

## 2. Statut réel et limites de `timeZone`, `noonSafe`, `TZDate` et des bornes de navigation (`react-day-picker@10.0.2`)

### 2.1 Statut contractuel dans `props.d.ts` et surface exportée

D'après `node_modules/react-day-picker/dist/esm/types/props.d.ts` et `index.d.ts` (confirmé par la documentation officielle [daypicker.dev/localization/setting-time-zone](https://daypicker.dev/localization/setting-time-zone)) :

- `timeZone?: string | undefined` (`props.d.ts:228-237`) : JSDoc explicite **`The time zone (IANA or UTC offset) to use in the calendar (experimental).`** (`@since 9.1.1`).
- `noonSafe?: boolean | undefined` (`props.d.ts:239-248`) : tag **`@experimental`** (`@since 9.13.0`), ancre les calculs internes à `12:00` via `createNoonOverrides` (`noonDateLib.js:11-159`) pour éviter que des décalages historiques à la seconde près (ex. `Asia/Dubai` `+03:41:12`) ne fassent glisser minuit au jour précédent.
- `dateLib?: Partial<typeof DateLib.prototype>` (`props.d.ts:455-461`) : tag **`@experimental`** (_« not guaranteed to be stable (may not respect semver) »_).
- `utc.js:4-11` : le wrapper `DayPicker` UTC est `@deprecated` au profit de `timeZone="utc"`.
- **Surface exportée à la racine (`index.d.ts:1-11`, vérifiée par inspection `Object.keys(rdp)` en Node 26) :**
  - `react-day-picker@10.0.2` ré-exporte **`TZDate`** (`export { TZDate } from "@date-fns/tz"`), `DateLib`, `defaultDateLib`, `dateMatchModifiers`, `rangeIncludesDate`, etc.
  - Il ne ré-exporte **pas** `TZDateMini`, `tz`, `tzOffset`, `tzScan`, `tzName`, `toTimeZone`, `createNoonOverrides`, ni `getNavMonths`.
  - Dans `package.json:38-48`, `@date-fns/tz` n'est **pas** une dépendance directe (seulement transitive via `react-day-picker`). Or la Map `#152` impose **zéro nouvelle dépendance npm** et `scripts/check-registry-invariants.mjs` bloque les dépendances hôtes inconnues ainsi que l'import barrel racine `"date-fns"` (`scripts/check-registry-invariants.mjs:112-114`). Le code registre doit donc importer uniquement `TZDate` depuis `"react-day-picker"` et les fonctions unitaires depuis `"date-fns/*"`.
- **Intégration `date-fns@4.4.0` :** `node_modules/date-fns/constructFrom.js:38-47` délègue à `date[Symbol.for("constructDateFrom")](value)`, implémenté par `TZDate` (`@date-fns/tz/date/index.js:75-77`). Toute fonction `date-fns/*` (`addDays`, `addHours`, `startOfDay`, `startOfMonth`, `set`) préserve donc la classe `TZDate` et son `.timeZone` **si et seulement si** l'argument d'entrée est déjà un `TZDate`.

### 2.2 Formats de `timeZone` acceptés vs rejetés (vérifiés en Node `v26.13.1`)

Dans `@date-fns/tz@1.5.0`, `tzOffset` (`tzOffset/index.js:21-47`) tente d'abord `new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })`, puis retombe sur l'expression régulière `/([+-]\d\d):?(\d\d)?/`. Vérification reproduite en Node `v26.13.1` :

| Valeur `timeZone`                    | `new TZDate(2027, 0, 1, 12, 0, 0, 0, tz)`  | `new Intl.DateTimeFormat("en-US", { timeZone: tz })`  | Remarque                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"UTC"` / `"utc"` / `"Etc/GMT-2"`    | Valide (`+00:00` / `+02:00`)               | Valide                                                | IANA canonique ou alias                                                                                                                                                   |
| `"+02:00"` / `"+0200"` / `"+02"`     | Valide (`2027-01-01T12:00:00.000+02:00`)   | Valide (Node 26 / ICU accepte les offsets ISO)        | Attention : sur anciens runtimes/Node < 22 sans support `±HH:MM` dans `Intl`, `TZDate` bascule sur son fallback regex mais `Intl.DateTimeFormat` peut lever `RangeError`. |
| `"UTC+2"` / `"GMT+2"`                | **`Invalid Date` (`NaN`)**                 | **Lève `RangeError`** (`Invalid time zone specified`) | Rejeté par `TZDate` ET `Intl` malgré certains exemples informels de documentation.                                                                                        |
| `"Invalid/Zone"`                     | **`Invalid Date` (`NaN`)**                 | **Lève `RangeError`** (`Invalid time zone specified`) | `TZDate` ne lève pas à la construction (`date/mini.js:42-43`), mais crashe au formatage.                                                                                  |
| `new TZDate("Europe/Paris")` (1 arg) | **`Invalid Date` (`timeZone: undefined`)** | n/a                                                   | Piège documenté dans `@date-fns/tz/README.md:123-125` : utiliser `TZDate.tz("Europe/Paris")` ou `new TZDate(ts, "Europe/Paris")`.                                         |

### 2.3 Limites internes de `react-day-picker@10.0.2` et bug existant dans `date-picker-base.tsx`

1. **`convertMatchersToTimeZone` sans `noonSafe` (`DayPicker.js:72-84`) :** `DayPicker` convertit `disabled`, `hidden` et `modifiers` via `convertMatchersToTimeZone(matcher, timeZone)` **sans passer `props.noonSafe`** (pourtant prévu comme 3e paramètre dans `convertMatchersToTimeZone.js:54`).
2. **Reconstruction hors-zone dans `eachYearOfInterval` (`DateLib.js:189-193`) :** lors de la déduplication d'années dupliquées sur des fuseaux à transition DST (ex. `America/Sao_Paulo`, ref. `date-fns/tz#72`), `DateLib` reconstruit le tableau avec `new Date(y, 0, 1)` (un `Date` hôte local, non `TZDate`).
3. **Verrouillage de `endMonth` sur `captionLayout="dropdown"` / `"dropdown-years"` (`getNavMonth.js:11-24`, `getInitialMonth.js:16-23`, `props.d.ts:143-146`) :**
   - Si `endMonth` n'est pas fourni avec un dropdown d'années, `getNavMonths` force `endMonth = endOfYear(props.today ?? dateLib.today())` (et `startMonth = startOfYear(addYears(today, -100))`).
   - Ensuite `getInitialMonth` **clampe silencieusement `props.month` et `props.defaultMonth`** dans `[navStart, navEnd]` (`getInitialMonth.js:16-23`), rendant toute date de l'année suivante invisible et la flèche `>` désactivée (bug suivi en [#150](https://github.com/Jbmanllr/shadcn-extended/issues/150)).
4. **Dépendance implicite à `TZDate.prototype.toLocaleString` dans `Calendar` stock (`src/components/ui/calendar.tsx:40-41`) :**
   - Le composant stock définit `formatMonthDropdown: (date) => date.toLocaleString(locale?.code, { month: "short" })` sans passer `timeZone`, et `StableCalendarDayButton` (`date-picker-base.tsx:179`) utilise `day.date.toLocaleDateString(locale?.code)`.
   - Vérifié en Node 26 sous `TZ=America/New_York` pour `timeZone="Asia/Tokyo"` (`2026-12-01T00:00:00+09:00` = `2026-11-30T15:00:00Z`) : sur un `TZDate`, `toLocaleString` renvoie bien `"Dec"` car `@date-fns/tz/date/index.js:36-47` réinjecte `timeZone: options?.timeZone || this.timeZone` ; sur un `Date` natif de même epoch, `toLocaleString` renvoie **`"Nov"`** ! Il est donc impératif que toute date injectée dans `Calendar` lorsque `timeZone` est actif soit un `TZDate`.
5. **Bug local découvert dans `registry/base/ui/pickers/date-picker-base.tsx:527-536` (`uncontrolledMonth`) :**
   - Alors que `controlledMonth` (`L514-521`) convertit bien `monthPropTime` en `new TZDate(monthPropTime, timeZone)` avant d'appeler `startOfMonth`, l'initialiseur `useState` d'`uncontrolledMonth` appelle directement `startOfMonth(defaultMonth)` (`L529`) et `startOfMonth(seedDate)` (`L533`) sans conversion préalable.
   - Reproduit en Node 26 (`TZ=America/New_York`, `timeZone="Asia/Tokyo"`, `value = new Date("2026-12-01T00:00:00Z")`, soit le 1er décembre `09:00` à Tokyo) :
     - `startOfMonth(plainDate)` → `2026-11-01T04:00:00.000Z` (**novembre 2026**, faux mois !).
     - `startOfMonth(new TZDate(plainDate, "Asia/Tokyo"))` → `2026-12-01T00:00:00.000+09:00` (**décembre 2026**, exact).
   - `handleMonthChange` (`L565`) souffre du même oubli si un appelant lui passe un `Date` natif alors que `timeZone` est défini.

---

## 3. Cas limites DST, presets relatifs et garde-fous contre les `Date` invalides

Toutes les observations ci-dessous ont été reproduites localement en Node `v26.13.1` contre `react-day-picker@10.0.2` (`@date-fns/tz@1.5.0`) et `date-fns@4.4.0` sur cinq fuseaux hôtes (`TZ=UTC`, `Europe/Paris`, `America/New_York`, `America/Los_Angeles`, `Asia/Tokyo`).

### 3.1 Passage heure d'été (spring-forward — heures murales inexistantes)

| Cas testé (heure murale demandée)        | Saut DST                       | Résultat `new TZDate(...)`, `date-fns/set`, `setMinutes(setHours(...))` et `proto.setHours` | Identique sur les 5 `TZ` hôtes ? |
| ---------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------- | -------------------------------- |
| `Europe/Paris` `2027-03-28 02:30`        | `02:00 → 03:00` (+60 min)      | `2027-03-28T03:30:00.000+02:00`                                                             | Oui                              |
| `Europe/Paris` `2027-03-28 02:00`        | `02:00 → 03:00` (+60 min)      | `2027-03-28T03:00:00.000+02:00`                                                             | Oui                              |
| `America/New_York` `2027-03-14 02:30`    | `02:00 → 03:00` (+60 min)      | `2027-03-14T03:30:00.000-04:00`                                                             | Oui                              |
| `America/New_York` `2027-03-14 02:00`    | `02:00 → 03:00` (+60 min)      | `2027-03-14T03:00:00.000-04:00`                                                             | Oui                              |
| `Australia/Lord_Howe` `2027-10-03 02:15` | `02:00 → 02:30` (**+30 min**)  | `2027-10-03T02:45:00.000+11:00`                                                             | Oui                              |
| `America/Havana` `2027-03-14 00:30`      | `00:00 → 01:00` (**à minuit**) | `2027-03-14T01:30:00.000-04:00`                                                             | Oui                              |

- `date-fns/addDays` sur `TZDate` préserve l'heure murale hors gap (`2027-03-27T14:30+01:00 → 2027-03-28T14:30+02:00`), et décale en avant si l'heure murale tombe dans le gap (`2027-03-27T02:30+01:00 → 2027-03-28T03:30+02:00`).
- **Conséquence UI :** ne jamais supposer un saut fixe de +60 min (Lord Howe = +30 min, Chatham = `+12:45 → +13:45`) ni que `00:00` existe toujours (`America/Havana` saute `00:00 → 01:00`). Quand l'utilisateur choisit un jour de spring-forward avec une heure qui n'existe pas, l'heure stockée dans le `Date`/`TZDate` est décalée (`02:30 → 03:30`) : le composant doit refléter l'heure réellement résolue (ou empêcher/marquer les créneaux inexistants dans `TimeGrid` selon la politique retenue en grilling).

### 3.2 Passage heure d'hiver (fall-back — heures murales ambiguës / doublées) : non-déterminisme de `TZDate`

Les tests multi-fuseaux hôtes révèlent une **fuite du fuseau système hôte** dans `@date-fns/tz@1.5.0` (`node_modules/.pnpm/@date-fns+tz@1.5.0/node_modules/@date-fns/tz/date/mini.js:61-65, 171-297`, phénomène apparenté aux tickets amont [date-fns#4124](https://github.com/date-fns/date-fns/issues/4124) et [date-fns#4452](https://github.com/date-fns/date-fns/issues/4452)) :

| Fuseau hôte (`TZ=...`)   | `new TZDate(2027, 9, 31, 2, 30, 0, 0, "Europe/Paris")` (et `date-fns/set`) | `new TZDate(2027, 10, 7, 1, 30, 0, 0, "America/New_York")` (et `date-fns/set`) |
| ------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `TZ=UTC`                 | `2027-10-31T02:30:00.000+01:00` (**2e occ., CET**)                         | `2027-11-07T01:30:00.000-04:00` (**1re occ., EDT**)                            |
| `TZ=Europe/Paris`        | `2027-10-31T02:30:00.000+02:00` (**1re occ., CEST**)                       | `2027-11-07T01:30:00.000-04:00` (**1re occ., EDT**)                            |
| `TZ=America/New_York`    | `2027-10-31T02:30:00.000+01:00` (**2e occ., CET**)                         | `2027-11-07T01:30:00.000-04:00` (**1re occ., EDT**)                            |
| `TZ=America/Los_Angeles` | `2027-10-31T02:30:00.000+01:00` (**2e occ., CET**)                         | `2027-11-07T01:30:00.000-05:00` (**2e occ., EST**)                             |
| `TZ=Asia/Tokyo`          | `2027-10-31T02:30:00.000+02:00` (**1re occ., CEST**)                       | `2027-11-07T01:30:00.000-04:00` (**1re occ., EDT**)                            |

**Cause racine vérifiée (`date/mini.js:61, 175-176, 201, 284-296`) :** `TZDateMini` construit d'abord un `Date` natif interprété dans le fuseau de la machine hôte (`new Date(2027, 9, 31, 2, 30)`), puis lit `tzOffset(targetTimeZone, date)` à **cet instant hôte**. Selon que l'horloge hôte tombe avant ou après la seconde de bascule UTC du fuseau cible (`01:00Z` pour Paris, `06:00Z` pour New York), `TZDate` verrouille l'offset pré-bascule ou post-bascule — produisant des timestamps qui divergent d'une heure entre un serveur SSR en `UTC` et un navigateur client en `Europe/Paris` ou `America/Los_Angeles`.

### 3.3 Résolveur mural déterministe (zéro nouvelle dépendance npm, aligné TC39 Temporal)

La spécification [TC39 Temporal (`DisambiguatePossibleEpochNanoseconds`)](https://tc39.es/proposal-temporal/#sec-temporal-disambiguatepossibleepochnanoseconds) définit quatre politiques canoniques : `"compatible"` (défaut : 1re occurrence en fall-back / décalage avant en spring-forward), `"earlier"`, `"later"` et `"reject"`.

En utilisant uniquement `TZDate` (déjà ré-exporté par `react-day-picker`) — ou `Date` natif lorsque `timeZone` est omis — on obtient un résolveur pur 100 % indépendant du fuseau hôte par sonde d'offsets à `±24h` autour de `targetWallMs = Date.UTC(year, month, day, hour, minute, second, ms)` :

1. Calculer `beforeOffset = offsetAt(targetWallMs - 24h)` et `afterOffset = offsetAt(targetWallMs + 24h)` où `offsetAt(epochMs) = wallClockUtcMs(makeInstant(epochMs, timeZone)) - epochMs`.
2. Tester `candBefore = targetWallMs - beforeOffset` (et `candAfter = targetWallMs - afterOffset` si `afterOffset !== beforeOffset`) par aller-retour `wallClockUtcMs(makeInstant(cand, timeZone)) === targetWallMs`, puis trier `candidates` par ordre croissant :
   - `candidates.length === 1` → `status: "exact"` (heure murale univoque).
   - `candidates.length === 2` → `status: "ambiguous"` (`candidates[0]` = 1re occurrence / `"earlier"` & `"compatible"` ; `candidates[1]` = 2e occurrence / `"later"`).
   - `candidates.length === 0` → `status: "nonexistent"` (`targetWallMs - beforeOffset` = décalage avant / `"compatible"` & `"later"` ; `targetWallMs - afterOffset` = décalage arrière / `"earlier"`).

**Vérification Node `v26.13.1` :** résultats **strictement identiques bit-à-bit sur les 5 fuseaux hôtes** (`UTC`, `Europe/Paris`, `America/New_York`, `America/Los_Angeles`, `Asia/Tokyo`), ainsi que sur `Date` local (`timeZone = undefined`), `Pacific/Chatham` (`+12:45 ↔ +13:45`), `America/Havana` (saut à minuit), `Pacific/Kiritimati` (`+14:00`) et `Pacific/Pago_Pago` (`-11:00`) :

- `Europe/Paris 2027-03-28 02:30` → `status: "nonexistent"`, `compatible = 2027-03-28T03:30:00.000+02:00`
- `America/New_York 2027-03-14 02:30` → `status: "nonexistent"`, `compatible = 2027-03-14T03:30:00.000-04:00`
- `Australia/Lord_Howe 2027-10-03 02:15` → `status: "nonexistent"`, `compatible = 2027-10-03T02:45:00.000+11:00`
- `Europe/Paris 2027-10-31 02:30` → `status: "ambiguous"`, `compatible = 2027-10-31T02:30:00.000+02:00`, `later = 2027-10-31T02:30:00.000+01:00`
- `America/New_York 2027-11-07 01:30` → `status: "ambiguous"`, `compatible = 2027-11-07T01:30:00.000-04:00`, `later = 2027-11-07T01:30:00.000-05:00`

### 3.4 Presets relatifs traversant minuit, fin d'année et DST

Trois pièges concrets vérifiés dans le code local et en Node `v26.13.1` :

1. **Troncature `startOfDay` dans `getTodayInTimeZone` (`date-picker-helpers.ts:66-82` + `date-picker-base.tsx:503-511, 674-677`) :**
   - `getTodayInTimeZone` renvoie `startOfDay(zoned)`. Si un preset `DateTimePicker` comme `"Dans 2 heures"` (`(now) => addHours(now, 2)`) reçoit `today`, il calcule `02:00` du même jour au lieu de `now + 2h` !
   - De plus, `DatePickerPresetBase` (`date-picker-base.tsx:1190-1193`) ré-évalue `value(state.resolvedToday)` au rendu pour calculer `isActive` / `aria-current="true"`. Pour `DateTimePicker`, il faut distinguer l'ancre calendaire (`today` = `startOfDay`) de l'ancre instantanée (`now`, non tronquée, résolue au clic pour les presets relatifs, avec comparaison `isActive` opt-in ou alignée sur la granularité minute/seconde plutôt qu'à la milliseconde).
2. **Traversée minuit / fin d'année + interaction `endMonth` :**
   - Reproduit en Node 26 : `paris2300 = new TZDate(2026, 11, 31, 23, 0, 0, 0, "Europe/Paris")`, `addHours(paris2300, 2)` → **`2027-01-01T01:00:00.000+01:00`** (`instanceof TZDate === true`, `timeZone === "Europe/Paris"`).
   - `startOfMonth(plus2h)` vaut `2027-01-01T00:00:00.000+01:00`, qui **dépasse** `navEnd` calculé par `getNavMonths({ captionLayout: "dropdown", today: paris2300 }, dateLibParis)` = **`2026-12-31T00:00:00.000+01:00`** (`presetExceedsNavEnd === true`). Sans le correctif `#150` sur `endMonth`, le calendrier reste bloqué sur décembre 2026 et masque le `1er janvier 2027` sélectionné !
3. **Temps écoulé (`addHours`) vs heure murale à travers une nuit DST :**
   - `addHours(2027-03-28T01:30+01:00, 2)` → `2027-03-28T04:30:00.000+02:00` (+2 h réelles écoulées, saute `02:xx`).
   - `addHours(2027-10-31T01:30+02:00, 1)` → `2027-10-31T02:30:00.000+02:00` (1re occ.) ; `+2h` → `2027-10-31T02:30:00.000+01:00` (2e occ.).
   - `addHours(2027-03-13T23:00-05:00 ["America/Havana"], 1)` → `2027-03-14T01:00:00.000-04:00` (saute le minuit inexistant).
   - Ce comportement en temps écoulé est exact pour un preset relatif (« dans N heures/minutes ») et ne doit pas être confondu avec un preset d'heure murale (« Demain à 09:00 »), qui lui doit passer par le résolveur mural §3.3.

### 3.5 Comportement des `Date` invalides (`new Date(NaN)`) et `timeZone` invalides

Selon la spécification [ECMA-402 (`FormatDateTime` / `PartitionDateTimePattern`)](https://tc39.es/ecma402/#sec-formatdatetime), `PartitionDateTimePattern` applique `TimeClip(x)` et **lève `RangeError`** dès que le timestamp vaut `NaN` ou sort de `±8.64e15` ms. Reproduit en Node `v26.13.1` :

| Opération / Fonction                                                                              | Entrée invalide                                      | Résultat reproduit                                                                                                                                                                                              | Risque dans le code actuel                                                                                                                               |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Intl.DateTimeFormat#format(d)` (utilisé par `formatDateValue`, `date-picker-helpers.ts:218-228`) | `new Date(NaN)` ou `new TZDate(NaN, "Europe/Paris")` | **Lève `RangeError: Invalid time value`**                                                                                                                                                                       | Crash React au rendu de `DatePickerValueBase` (`date-picker-base.tsx:949-957`).                                                                          |
| `Intl.DateTimeFormat#formatRange(a, b)` (utilisé par `formatDateRangeValue`, `L230-246`)          | `from = new Date(NaN)`                               | **Lève `RangeError: Invalid time value`**                                                                                                                                                                       | Crash React en mode plage.                                                                                                                               |
| `new Intl.DateTimeFormat(loc, { timeZone })` (`getCachedDateTimeFormat`, `L199`)                  | `timeZone = "Invalid/Zone"` ou `"UTC+2"`             | **Lève `RangeError: Invalid time zone specified`**                                                                                                                                                              | Crash React si `timeZone` invalide.                                                                                                                      |
| `date-fns/format(d, "PPPP" \| "yyyy-MM-dd")`                                                      | `new Date(NaN)`                                      | **Lève `RangeError: Invalid time value`**                                                                                                                                                                       | Crash `CalendarDay` (`CalendarDay.js:15`) et `mergedDateLib.format` (`date-picker-base.tsx:1450-1459`).                                                  |
| `new TZDate(new Date(NaN), tz)` / `new TZDate(2027, 0, 1, "Invalid/Zone")`                        | `NaN` / zone invalide                                | Ne lève pas à la construction (`getTime() === NaN`), **MAIS `tzDate.toString()` et `toISOString()` lèvent `RangeError: Invalid time value`** (contrairement à `new Date(NaN).toString() === "Invalid Date"` !). | Piège de debug/logging et `toTimeZone(invalid, tz).toString()` lève `RangeError`.                                                                        |
| `areDatesEqual(a, b)` (`selection-commit-core.ts:190-201`)                                        | `new Date(NaN)` vs `new Date("bad")`                 | Renvoie **`true`** (`Object.is(NaN, NaN) === true`) ; `invalid` vs `undefined` renvoie **`false`**.                                                                                                             | `hasSingleDateValue` (`responsive-date-picker.tsx:56-58`) ne vérifie que `value !== undefined` et laisse passer `new Date(NaN)` vers `formatDateValue` ! |
| `startOfMonth(new Date(NaN))` (`date-picker-base.tsx:518, 529, 533, 565`)                         | `new Date(NaN)`                                      | Renvoie `Invalid Date` (silencieux), qui crashe ensuite `DayPicker`.                                                                                                                                            | Propagation d'`Invalid Date` vers `month`.                                                                                                               |
| `isSameDay(new Date(NaN), new Date())`                                                            | `new Date(NaN)`                                      | Renvoie `false` (sûr).                                                                                                                                                                                          | Sûr mais ne protège pas le rendu.                                                                                                                        |

**Garde-fous à inscrire au contrat :**

- Ajouter un prédicat pur `isValidDate(value: unknown): value is Date` (`value instanceof Date && Number.isFinite(value.getTime())`) et l'appliquer en entrée de :
  - `formatDateValue` / `formatDateRangeValue` (retourner `""` au lieu de lever `RangeError`),
  - `hasSingleDateValue` / `isSingleDateEmpty` / `isDraftValid` (traiter un `Invalid Date` comme vide/invalide plutôt que de tenter le formatage),
  - `getInitialMonthDate`, `controlledMonth`, `uncontrolledMonth`, `handleMonthChange`, et `getTodayInTimeZone` (ignorer une `referenceDate` / `month` invalide et retomber sur `now` valide).
- Ajouter un validateur mis en cache `normalizeTimeZone(timeZone?: string): string | undefined` (testant `Intl.DateTimeFormat` une fois par chaîne) avec avertissement `warnDevOnce` en dev et repli sûr vers `undefined` (fuseau hôte) si invalide.
- Garder `Object.is(a.getTime(), b.getTime())` dans `areDatesEqual` (évite de marquer indéfiniment `isDirty = true` si deux `Invalid Date` sont comparés), la normalisation aux frontières empêchant `Invalid Date` d'être traité comme valeur valide.

---

## 4. Impact de `#146` & `#150` et cartographie de couplage de `date-picker-base.tsx`

### 4.1 État exact de la branche active `fix/qa-remediation-146-151` (vs `origin/main` `1175592`)

1. **Issue [#146](https://github.com/Jbmanllr/shadcn-extended/issues/146) (_Picker Frame Bottom Inset Ownership & Safe-Area Hygiene_) — OPEN sur GitHub, déjà commité en `e496ab0` sur `fix/qa-remediation-146-151` (non mergé dans `main`) :**
   - **`registry/base/ui/foundation/responsive-picker-frame.tsx:32-68` :** `<ResponsivePickerFrame>` devient le propriétaire unique du padding bas `safe-area-inset-bottom` / `--drawer-keyboard-inset` via `--picker-bottom-inset` (`pb-(--picker-bottom-inset)` à spécificité `(0,1,0)`) sur **Drawer** (`bottom`, `left`, `right`) et **Sheet** (sauf `top`), avec déduplication imbriquée (`--picker-nested-bottom-inset: 0px`). `PICKER_SCROLL_BODY_CLASS` devient purement `"min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain"` et `PICKER_FOOTER_CLASS` devient `"shrink-0"`.
   - **`registry/base/ui/foundation/selection-commit.tsx:801-806` :** supprime les deux règles `data-[surface=drawer]/data-[surface=sheet]:pb-[calc(...)]` de `SelectionCommitFooter`, ne gardant que le design padding `px-3 py-2.5`.
   - **`registry/base/ui/foundation/responsive-overlay.tsx:1098, 1307` :** aligne `--responsive-overlay-default-bottom-inset` sur les bords latéraux `left`/`right` de **Drawer** et **Sheet** tout en conservant `[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]`.
   - **`scripts/lib/css-invariants.mjs` :** ajoute l'invariant AST **`[picker-zone-no-inset-override]`** (`validatePickerZoneNoInsetOverride`), interdisant toute règle `pb-[...]`/`pb-(...)` d'inset safe-area/clavier dans `PICKER_*CLASS`, `*Footer`, `*List`, `SelectionCommitFooter` ou via `group-.../picker-frame:pb-...`.
   - **Impact sur `date-picker-base.tsx` et nos futurs pickers :** `date-picker-base.tsx` n'est pas modifié par `e496ab0`, mais `DatePickerCalendarAdapter` (`px-2 py-2`) retrouve ses `8px` de padding bas sur **Drawer** sans footer (assertions mises à jour dans `tests/components/pickers/responsive-date-picker.test.tsx` et `responsive-date-range-picker.test.tsx`). Tous nos futurs composants Time/TimeRange/DateTime hériteront automatiquement de l'inset du frame et devront n'appliquer que du design padding pur sur leurs zones internes sous peine d'échouer `[picker-zone-no-inset-override]`.

2. **Issue [#150](https://github.com/Jbmanllr/shadcn-extended/issues/150) (_Picker Viewport Clamping, DatePicker Future Dropdown Years & Virtualized Row Height_) — OPEN sur GitHub, NON encore commité sur `fix/qa-remediation-146-151` au commit `65e20af` :**
   - Modifie directement **`registry/base/ui/pickers/date-picker-base.tsx` (`DatePickerCalendarAdapter`)** et `registry/base/examples/pickers/responsive-date-picker-demo.tsx` pour fournir un `endMonth` futur-sûr (ex. `today.getFullYear() + 10`, décembre) lorsque `captionLayout` vaut `"dropdown"` ou `"dropdown-years"` et que `endMonth` n'est pas spécifié par le consommateur.
   - Impose aussi le clamping viewport `max-h-[min(20rem,var(--available-height))]` sur les popovers de liste (`FacetedFilter` / `ResponsiveFacetedFilter`, patron à appliquer d'emblée aux popovers `TimePicker` / `DateTimePicker`) et la hauteur virtualisée sensible à la **Surface** (`32px` Popover vs `44px` **Drawer**/**Sheet**).
   - **Impact direct :** fusionner `#150` avant de découper `date-picker-base.tsx` évite un conflit de merge sur `DatePickerCalendarAdapter` et garantit que `DateTimePicker` hérite nativement d'un `endMonth` futur-sûr lors des presets traversant le 31 décembre.

### 4.2 Cartographie des couplages de `date-picker-base.tsx` (1 613 lignes) avant extraction

#### A. Bloc agnostique extractible (zéro dépendance `date-fns`, `react-day-picker` ou `Calendar`)

| Zone dans `date-picker-base.tsx`                           | Responsabilité                                                                                                                                                                                             | Ajustement requis pour devenir une coque partagée Time / TimeRange / Date / DateTime                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `L494-502`, `L539-545`, `L549-656`, `L719-733`, `L832-865` | Contrôle `open` + `useResponsiveSurface` + `useSelectionCommit` + `commitSnapshotRef` + `ResponsivePopover` + région unique `aria-live="polite"` (`CODING_STANDARDS.md` §3).                               | Remplacer le câblage manuel par `useSelectionCommitOpenChangeBridge` (`selection-commit.tsx:140-197`) ; découpler le moteur **Selection Commit** + annonces du conteneur overlay pour permettre aussi les variants non-responsive (`Popover` stock et `Panel` inline) ; paramétrer `data-slot` de la région live. |
| `L868-1100`, `L1509-1613`                                  | Chrome composé (`Trigger`, `Value`, `Content`, `Header`, `Title`, `Description`, `Close`, `Footer`, `Apply`, `Clear`, `Reset`, `Cancel`).                                                                  | Supprimer le discriminant fermé `mode: "single" \| "range"` et `getDatePickerPartAttr` (`L872-879`) au profit d'un préfixe/contrat injecté (`dataPartPrefix` / `scopeId`) ; `Value` est déjà générique en `<TValue, TFormatted>` si on sort `DatePickerFormatOptions` du type de base.                            |
| `L1101-1235` + `date-picker-helpers.ts:254-278`            | `Presets` adaptatifs (`resolveDatePickerPresetsLayout`: `side` / `bottom` / `rail` / `wrap`, `data-base-ui-swipe-ignore="x"` sur `rail`, grille `grid-cols-[auto_1fr]` sur `Content`, boutons `min-h-11`). | Généraliser le nom (`resolvePickerPresetsLayout`), paramétrer le `aria-label` par défaut (actuellement hardcodé `"Date presets"` en `L1132`), et rendre la fonction résolveur agnostique (`TValue \| ((anchor: TAnchor) => TValue)` ou valeurs statiques pour Time).                                              |

#### B. Bloc strictement Date / `react-day-picker` (doit rester isolé de la coque agnostique)

| Zone dans `date-picker-base.tsx`                 | Couplage bloquant pour Time / TimeRange                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `L17-45` & `date-picker-base.manifest.json:6-14` | Imports directs de `date-fns/format`, `date-fns/startOfMonth`, `react-day-picker` (`TZDate`, `getDefaultClassNames`, `useDayPicker`, types `DateRange`/`Locale`/`Props*`) et `@/components/ui/calendar`. La famille Time/TimeRange doit rester **sans** `date-fns` ni `react-day-picker` (Map `#152` + `scripts/lib/capability-isolation.mjs`). |
| `L260-361`, `date-picker-helpers.ts:11-16`       | `DatePickerMode = "single" \| "range"`, `DatePickerModeValueMap`, `DatePickerBaseState` (`month`, `locale`, `timeZone`, `today`, `resolvedToday`) et messages d'erreur couplés à `ResponsiveDatePicker`/`ResponsiveDateRangePicker`.                                                                                                            |
| `L503-537`, `L563-572`, `L672-717`               | Cycle de vie `todayAnchor` (`getTodayInTimeZone` avec `startOfDay`), `controlledMonth`/`uncontrolledMonth`, `numberOfMonthsRef`, `applyPreset` appelant `resolvePresetMonth`.                                                                                                                                                                   |
| `L657-670`                                       | `getCalendarInitialFocusTarget` hardcode le sélecteur DOM `'[data-slot="calendar"] button[tabindex="0"]'` → doit devenir une stratégie `getInitialFocusTarget` injectable par famille de picker.                                                                                                                                                |
| `L118-258`, `L1237-1507`                         | `STABLE_CALENDAR_COMPONENTS` + `DatePickerCalendarAdapter` (spécifique `Calendar` / `react-day-picker` v10 ; réutilisé par `DatePicker`, `DateRangePicker` et `DateTimePicker` via extension de `onSelect` pour relayer `triggerDate` + support `#150` `endMonth`).                                                                             |

#### C. Contraintes d'architecture vérifiées pour l'emplacement de la coque extraite

1. **Règle de direction de couches (`scripts/check-registry-invariants.mjs:152-167`, `docs/agents/domain.md:24-28`) :**
   `validateLayerImport` interdit formellement à tout fichier sous `registry/base/ui/foundation/` d'importer un composant de couche supérieure comme `@/components/ui/responsive-popover` (qui vit dans `registry/base/ui/overlays/responsive-popover.tsx`). Par conséquent :
   - Une coque overlay qui compose `<ResponsivePopover>` **doit** vivre dans `registry/base/ui/pickers/` (pas dans `ui/foundation/`).
   - Seules des primitives ne dépendant que de `selection-commit`, `responsive-picker-frame`, `hooks/`, `lib/` et des primitives stock `src/components/ui/` (ex. `popover`, `button`) peuvent résider dans `registry/base/ui/foundation/`.
2. **Plafonds structurels `deslop-please` (`docs/agents/domain.md:36-38`) :**
   - `registry/base/ui/pickers/` compte actuellement **15/15** fichiers `.tsx` (plein) et `registry/base/lib/` compte **15/15** membres (`14` `.ts` + `navigation/`, plein).
   - Avant d'ajouter la coque agnostique ou tout module Time/DateTime, un sous-groupement préalable (ex. `registry/base/ui/pickers/{shared,date,facets,time}/` et `registry/base/lib/pickers/` avec mise à jour des `paths` dans `tsconfig.json`, sans changer les cibles manifestes `@ui/`/`@lib/`) est obligatoire.
3. **Isolation des capacités (`scripts/lib/capability-isolation.mjs:133-192`) :**
   - `selection-commit-core` (`registry:lib`) et le futur moteur `TimeGrid` (`registry:lib`) restent `forbidAllNonReactPackages: true` / zéro `registry:ui`.
   - Les items `TimePicker` / `ResponsiveTimePicker` / `TimeRangePicker` / `ResponsiveTimeRangePicker` doivent enregistrer dans `TIER2_CAPABILITY_ISOLATION_RULES` l'interdiction transitive de `date-fns`, `react-day-picker`, `calendar` et `date-picker-base`, tandis que `DateTimePicker` / `ResponsiveDateTimePicker` composeront `date-picker-base` (ou la coque partagée + l'adaptateur `Calendar`) et les vues temps.

---

## 5. Sources primaires

- **Code installé :**
  - `node_modules/react-day-picker/dist/esm/selection/useSingle.js` (`L11-41`)
  - `node_modules/react-day-picker/dist/esm/DayPicker.js` (`L33-165, 271-293`)
  - `node_modules/react-day-picker/dist/esm/types/props.d.ts` (`L136-150, 228-248, 455-513`)
  - `node_modules/react-day-picker/dist/esm/index.d.ts` (`L1-11`)
  - `node_modules/react-day-picker/dist/esm/classes/DateLib.js` (`L60-87, 177-194`)
  - `node_modules/react-day-picker/dist/esm/classes/CalendarDay.js` (`L9-18`)
  - `node_modules/react-day-picker/dist/esm/noonDateLib.js` (`L11-159`)
  - `node_modules/react-day-picker/dist/esm/useCalendar.js` (`L21-90`)
  - `node_modules/react-day-picker/dist/esm/helpers/getNavMonth.js` (`L8-29`), `getInitialMonth.js` (`L12-25`), `getDates.js` (`L13-57`)
  - `node_modules/react-day-picker/dist/esm/utils/toTimeZone.js` (`L7-12`), `convertMatchersToTimeZone.js` (`L4-62`), `utc.js` (`L4-11`)
  - `node_modules/.pnpm/@date-fns+tz@1.5.0/node_modules/@date-fns/tz/date/index.js` (`L3-80`), `date/mini.js` (`L28-448`), `tzOffset/index.js` (`L21-54`), `README.md` (`L115-136`)
  - `node_modules/date-fns/constructFrom.js` (`L38-47`), `set.js` (`L43-58`), `startOfDay.js` (`L29-33`), `isValid.js` (`L35-37`)
- **Code et gouvernance du dépôt :**
  - `registry/base/ui/pickers/date-picker-base.tsx` (`L17-45, 118-258, 260-361, 494-866, 868-1613`)
  - `registry/base/ui/pickers/responsive-date-picker.tsx` (`L52-91, 183-210`)
  - `registry/base/ui/pickers/responsive-date-range-picker.tsx` (`L54-110, 209-244`)
  - `registry/base/lib/date-picker-helpers.ts` (`L11-16, 66-82, 170-278`)
  - `registry/base/lib/selection-commit-core.ts` (`L190-214`)
  - `registry/base/ui/foundation/selection-commit.tsx` (`L140-197, 781-817`)
  - `registry/base/ui/foundation/responsive-picker-frame.tsx` (`L32-120`) et commit `e496ab0` sur `fix/qa-remediation-146-151`
  - `src/components/ui/calendar.tsx` (`L39-43`)
  - `scripts/check-registry-invariants.mjs` (`L106-178`), `scripts/lib/capability-isolation.mjs` (`L133-192`), `scripts/lib/css-invariants.mjs` (`e496ab0` : `validatePickerZoneNoInsetOverride`)
  - Issues GitHub [#146](https://github.com/Jbmanllr/shadcn-extended/issues/146), [#150](https://github.com/Jbmanllr/shadcn-extended/issues/150), [#152](https://github.com/Jbmanllr/shadcn-extended/issues/152), [#154](https://github.com/Jbmanllr/shadcn-extended/issues/154)
- **Spécifications & documentations officielles :**
  - React DayPicker v10 — Time Zone & `noonSafe` : https://daypicker.dev/localization/setting-time-zone
  - React DayPicker v10 — Selection modes : https://daypicker.dev/docs/selection-modes
  - TC39 ECMA-402 — `FormatDateTime` & `PartitionDateTimePattern` (`TimeClip` → `RangeError`) : https://tc39.es/ecma402/#sec-formatdatetime
  - TC39 Temporal — `DisambiguatePossibleEpochNanoseconds` (`"compatible" | "earlier" | "later" | "reject"`) : https://tc39.es/proposal-temporal/#sec-temporal-disambiguatepossibleepochnanoseconds
  - `@date-fns/tz` & issues amont DST : https://github.com/date-fns/tz, https://github.com/date-fns/date-fns/issues/4124, https://github.com/date-fns/date-fns/issues/4452
