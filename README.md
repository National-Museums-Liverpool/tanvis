# tanvis

Browser-first visualisation library to display data and information from TanHub.

## Examples
An index of example pages demonstrating the visualisations can be found at [examples/examples-index.html](examples/examples-index.html).

## Architectural overview

- Plain JavaScript source code
- Rollup-built browser bundle
- Data-attribute driven container discovery
- Small adapter layer for third-party visualisation libraries

## Scripts

- `npm run build` - build the browser bundle
- `npm run build:wp` - build the WordPress bundle
- `npm run build:watch` - rebuild while developing
- `npm run test:unit` - run unit tests with Vitest
- `npm run test:e2e` - run browser tests with Playwright

## Public API

The IIFE build exposes a global `window.Tanvis` object.

### init()

Scans `document` for `.tanvis` elements and renders each one.

Returns: array of render results.

```js
window.Tanvis.init();
```

### version

Library version string.

```js
console.log(window.Tanvis.version);
```

### Configuration

Host pages can set configuration on `window.Tanvis.config`. Set `apiBase` to override the default API URL; `assetBase` optionally overrides the location used to load Tanvis data assets.

```js
window.Tanvis = window.Tanvis || {};
window.Tanvis.config = {
  apiBase: 'https://example.com/api/v1',
  assetBase: '/tanvis/'
};
```

Tanvis normally derives `assetBase` from the URL of its script. It’s configurable for hosts where those files are served from a different location. For example the WordPress plugin packages them under its own assets directory, so it sets `assetBase` to that directory's URL.

## Renderers

Tanvis registers the following renderer types. Add an element with class `tanvis` and `data-vis-type="<type>"` and call `Tanvis.init()`.

| Type | Purpose |
| --- | --- |
| `control-block` | A control block that allows users to set region (vice county), taxon group, language (vernacular or scientific) and species. Other visualisations can subscribe to this control and respond to user actions. |
| `species-identifier` | Hidden element that supplies a taxon id to other visualisations. This provides a place where the taxon id can be set once and all visualisations on a page that subscribe to it, will respond to the value set. |
| `species-map` | Distribution map for a single taxon. |
| `data-providers` | Data providers for a linked species map. |
| `grid-stats-map` | Map of grid-square statistics (species, records or rarity). |
| `temporal-year-chart` | Bar or line chart showing records / squares per year for a taxon. |
| `temporal-phenology-chart` | Bar or line chart showing records by week of year for a taxon. |
| `new-species-table` | Species recorded for the first time within a date range. |
| `increasing-species-table` | Top species by frequency trend. |
| `species-absent-table` | Species not recorded since a given year. |
| `taxonomy-checklist-table` | All species with occurrences for a taxon group, order or family, optionally filtered by region. |
| `records-table` | Occurrence records for a taxon (and optionally a given tetrad). |
| `species-name-block` | Scientific and/or vernacular names of a taxon. |
| `species-remarks-block` | Displays the remarks for a taxon that are stored in TabHub. |
| `species-info-block` | Conservation status and record summary for a taxon. |
| `species-image` | Image (with caption, attribution, licence) for a taxon. |
| `general-info-block` | Fixed information text describing the data sources. |
| `help-block` | Generated documentation of every renderer's data attributes, with example HTML and shortcodes. |

The authoritative list of attributes, defaults and descriptions for each renderer is defined in `src/config/visAttributeSchema.js` and is displayed by the `help-block` renderer (see `examples/help.html` and `examples/interactive.html`).

### Common behaviour

- **API base**: all renderers use `window.Tanvis.config.apiBase` if set, otherwise `https://tanhub.northwestinvertebrates.org.uk/api/v1`.
- **Region**: `data-vis-region` accepts `vc-58`, `vc-59`, `vc-60`, `vc-all`, `gmlrc`, `lern`, `mb` or `record` (default `vc-all`). The four named TanHub regions are normalized to uppercase in API requests.
- **Control block**: `data-vis-control="<id>"` subscribes a visualisation to a `control-block` element with that id. The control block's current selection takes precedence over the visualisation's own `data-vis-region`, `data-vis-groupid` and `data-vis-language`, both initially and on later changes. Controls communicate with `region-change`, `higher-taxon-change`, `language-change` and, when enabled, `year-range-change` events. `higher-taxon-change` includes the selected `taxonGroup`, `taxonOrder`, `taxonFamily` and displayed `taxonGroupName` values and is emitted once after an order/family selection cascade settles, including automatic single-option selections.
- **Taxon source**: `data-vis-taxon-id-source="<id>"` subscribes a taxon-based visualisation to `taxon-identified` events (`detail.speciesId`) raised by another element - a `species-identifier`, a table (on row click) or a control block species search. `data-vis-taxonid` sets the initial taxon.
- **Sizing**: `data-vis-expand` (`true`/`false`), `data-vis-width` and `data-vis-height` (pixels) are available on maps, the chart and the image.
- **Invalid attributes**: values are validated against the schema and an error message is reported in the page for invalid or missing required attributes.

### Control Block (`control-block`)

Attributes: `data-vis-region`, `data-vis-regions` (space-separated region options; default `vc-58 vc-59 vc-60 vc-all`), `data-vis-groupid`, `data-vis-language` (`scientific`/`vernacular`), `data-vis-control-elements` (space-separated subset of `region groups order family language species start-year end-year`, default `region groups order family language species`), `data-vis-show-data-opts-toggle` and `data-vis-show-data-opts-expanded` (both default `true`). Vice-counties are labelled `vc58`, `vc59` and `vc60`; the new named regions are labelled in uppercase.

The block must have an `id`. It renders region radio buttons, a taxon-group dropdown (first option `All groups`), an order dropdown (first option `All orders`), a family dropdown (first option `All families`, with family names always shown scientifically) and a species search. If filtering yields only one order or family, that option is selected automatically. The species search shows up to 100 matches in a scrollable results panel and filters by the selected family, otherwise the selected order, otherwise the taxon group. Scientific/Vernacular radio buttons switch taxon-group labels; groups without a `friendly` label are hidden in both modes, and in Vernacular mode the remaining groups are sorted alphabetically by their displayed vernacular labels. When an order is selected, the Family dropdown is filtered by that order; otherwise it is filtered by the selected taxon group. Selecting an order or family does not filter other visualisations. Either year control can be enabled independently; it accepts years from 1600 through the current year, defaults to 2000 for the start and the current year for the end, and shows a button labeled `Set start year`, `Set end year` or `Set start & end years` depending on which inputs are displayed. Clicking the button publishes a `year-range-change` control event with numeric `startYear` and `endYear` values, logs that payload to the console, and uses the default for an omitted input. The section can be collapsed with the data options toggle.

```html
<div id="vc-control" class="tanvis" data-vis-type="control-block"></div>
```

### Species Identifier (`species-identifier`)

Renders nothing. Raises a `taxon-identified` event on load using the `taxon-id` URL query parameter, or its `data-vis-taxonid` attribute if the parameter is absent. Other visualisations subscribe with `data-vis-taxon-id-source`.

```html
<div id="species" class="tanvis" data-vis-type="species-identifier" data-vis-taxonid="NBNORG0000008963"></div>
```

### Species Map (`species-map`)

Attributes: `data-vis-taxonid`, `data-vis-taxon-id-source`, `data-vis-control`, `data-vis-region`, `data-vis-start-year` (default `year-11`), `data-vis-end-year` (default `year-1`), `data-vis-map-type`, `data-vis-hectads`, `data-vis-boundaries`, `data-vis-download-button`, `data-vis-dot-shape`, `data-vis-dot-colour`, `data-vis-transformation`, `data-vis-expand`, `data-vis-width`, `data-vis-height`.

Years may be given as `yyyy` or relative `year-n`. Occurrences are fetched for the full calendar years, from January 1 of `start-year` through December 31 of `end-year`. The date range of the records shown is displayed underneath the map, and updates when a linked control emits `year-range-change`.

- `data-vis-map-type`: `static` (classic atlas map, default), `leaflet` (interactive) or `switch` (user can switch between the two).
- `data-vis-hectads`: hectad grid lines (static maps only). 
- `data-vis-boundaries`: VC boundaries (Leaflet maps only; always shown on the static map).
- `data-vis-download-button`: `true` shows a download button on static maps (default `false`).
- `data-vis-dot-shape`: `circle` or `square`. 
- `data-vis-dot-colour`: any CSS colour, or `viridis`, `cividis`, `CBblue`, `CBpurple`, `BuPu`, `PuBuGn`, `YlGn` or `YlOrRd` to colour dots by record count using a sequential gradient.
- `data-vis-transformation`: applies a transformation to the metric used to colour the dots. This is useful to mitigate the skewing effect of outliers (e.g. extreme high record or species counts for a single tetrad): `none`, `deciles`, `sqrt`, `cbrt`, `log10` or `log`.

Occurrences are fetched from the TanHub `occurrences` API for the taxon and region. Clicking a tetrad raises a `tetrad-clicked` event (used by `records-table`). After occurrence data are applied and a map redraw is requested, the map raises a bubbling `species-map-data-applied` event with `detail.taxonId` and `detail.region`; linked records tables clear their current results on this event. Requires D3 and BRC Atlas (plus Leaflet for Leaflet maps) before Tanvis.

```html
<div
  class="tanvis"
  data-vis-type="species-map"
  data-vis-taxonid="NBNORG0000008963"
  data-vis-map-type="switch"
  data-vis-download-button="true"
  data-vis-dot-colour="viridis"
  data-vis-transformation="deciles"
></div>
```

### Data Providers (`data-providers`)

Attributes: `data-vis-provider-source` (the `id` of a `species-map` visualisation), optional `data-vis-font-size`, and `data-vis-provider-style` (`bullet` for a bulleted list or `comma` for a comma-separated list; default `comma`). The provider list updates when the linked species map emits new provider data.

```html
<div
  id="species-map-1"
  class="tanvis"
  data-vis-type="species-map"
  data-vis-taxonid="NBNORG0000008963"
></div>
<div
  class="tanvis"
  data-vis-type="data-providers"
  data-vis-provider-source="species-map-1"
  data-vis-font-size="14px"
  data-vis-provider-style="bullet"
></div>
```

### Grid Stats Map (`grid-stats-map`)

Uses the same map, control, dot and sizing attributes as the species map (including `data-vis-download-button`), plus `data-vis-grid-stats-type`: `species` (default), `records`, `rarity` or `switch` (user can switch statistic). It has no taxon attributes and raises no events. Data is fetched from `grid-square-stats` for the region.

```html
<div 
  class="tanvis"
  data-vis-type="grid-stats-map" 
  data-vis-grid-stats-type="switch"
  data-vis-dot-colour="viridis"
  data-vis-transformation="deciles"
></div>
```

### Temporal Year Chart (`temporal-year-chart`)

Attributes: `data-vis-taxonid`, `data-vis-taxon-id-source`, `data-vis-control`, `data-vis-region`, `data-vis-temporal-stats-type` (`records`, `squares` or `switch`), `data-vis-chart-type` (`line` or `bar`), `data-vis-records-colour`, `data-vis-squares-colour`, `data-vis-start-year` (default `year-11`), `data-vis-end-year` (default `year-1`), `data-vis-expand`, `data-vis-width`, `data-vis-height`.

Years may be given as `yyyy` or relative `year-n`. Data is fetched from `taxon-year-stats` and drawn with `brccharts.temporal`; the chart updates in place when the taxon or region changes. A linked control's `year-range-change` event updates the chart to include the full calendar years, from January 1 of the selected start year through December 31 of the selected end year. Requires D3 and BRC Charts before Tanvis.

```html
<div
  class="tanvis"
  data-vis-type="temporal-year-chart"
  data-vis-taxonid="NBNORG0000008963"
  data-vis-chart-type="bar"
  data-vis-temporal-stats-type="switch"
  data-vis-start-year="2000"
  data-vis-end-year="year-1"
  data-vis-region="vc-all"
  data-vis-control="my-control-block"
  data-vis-expand="false"
  data-vis-width="800"
  data-vis-height="600"
></div>
```

### Temporal Phenology Chart (`temporal-phenology-chart`)

Attributes: `data-vis-taxonid`, `data-vis-taxon-id-source`, `data-vis-control`, `data-vis-region`, `data-vis-start-year`, `data-vis-end-year`, `data-vis-chart-type` (`line` or `bar`), `data-vis-records-colour`, `data-vis-expand`, `data-vis-width` and `data-vis-height`.

The chart loads occurrences for the selected taxon and region, optionally filtering from January 1 of `start-year` through December 31 of `end-year`, counts exact-date records (`from_date` equals `to_date`) by ISO week, and displays a single records metric in the legend as `Records (<region>)`. Its footer shows the date range used to retrieve the records. The y-axis has no label. Week 53 is omitted, following the BRC Charts phenology example. The chart responds to taxon, region and year-range changes from linked controls. Requires D3, BRC Charts and its stylesheet.

```html
<div
  class="tanvis"
  data-vis-type="temporal-phenology-chart"
  data-vis-taxonid="NBNORG0000008963"
  data-vis-chart-type="line"
  data-vis-records-colour="#1d4ed8"
  data-vis-region="vc-all"
></div>
```

### Species tables

The three species tables use Tabulator with remote pagination (include Tabulator and its CSS before Tanvis). They query the TanHub `taxon-stats` API filtered to species rank, region and, optionally, a higher taxon. Family takes precedence over order, which takes precedence over taxon group; linked control selections override the table's own higher-taxon attributes. The summary caption identifies the selected higher taxon and italicizes it and the region; the new species table also italicizes its start and end dates, and the species-absent table italicizes its cutoff year. They respond to `region-change`, `higher-taxon-change` and `language-change` events from a linked control block; the new-species and species-absent tables also respond to `year-range-change`. They raise `taxon-identified` events with `detail.speciesId` when a row is clicked.

Shared attributes: `data-vis-region`, `data-vis-groupid`, `data-vis-order-name`, `data-vis-family-name`, `data-vis-language`, `data-vis-control`, `data-vis-page-size` (default `15`), `data-vis-sort` (`default`, `records`, `tetrads` or `group`) and `data-vis-link`.

`data-vis-link` adds link columns using `<column-title>^^<link-text>^^<link-url>[^^<target>]`. The optional fourth part sets the link's `target` attribute (for example, `_blank`). In the URL, `<tvk>` is replaced by `taxon__scientific_name_identifier` and `<tid>` by `taxon_identifier`; either or both tokens may be used. Separate multiple links with `^^^`.

#### New Species Table (`new-species-table`)

Additional attributes: `data-vis-start-date` and `data-vis-end-date` to specify the date range within which to list new species. Dates may be explicity specified as `yyyy-mm-dd` or relative as `month-n` or `year-n`. A linked control's `year-range-change` event sets the range from January 1 of the start year through December 31 of the end year. Lists species whose first record (`first_record_date`) falls in the date range, sorted by first record date, descending, by default.

```html
<div 
  class="tanvis" 
  data-vis-type="new-species-table" 
  data-vis-start-date="2025-01-01" 
  data-vis-end-date="2025-12-31"
></div>
```

#### Increasing Species Table (`increasing-species-table`)

Additional attribute: `data-vis-top-n` (default `50`). Lists the top N species ranked by `frequency_trend`, sorted by trend descending by default.

```html
<div 
  class="tanvis" 
  data-vis-type="increasing-species-table" 
  data-vis-top-n="25"
></div>
```

#### Species Absent Since Table (`species-absent-table`)

Additional attribute: `data-vis-year` (default `2000`; `yyyy` or `year-n`). Lists species whose last record (`last_record_date`) falls on or before the end of that year; sorted by last record date, descending, by default. A linked control's `year-range-change` event updates the cutoff using only `endYear`, through December 31 of that year.

```html
<div
  class="tanvis"  
  data-vis-type="species-absent-table"  
  data-vis-year="2000"
></div>
```

#### Taxonomy Checklist Table (`taxonomy-checklist-table`)

At least one of `data-vis-family-name`, `data-vis-order-name` or `data-vis-groupid` must be specified; without an effective value, the table is not populated. When more than one is set, family takes priority over order, which takes priority over group. `data-vis-region` and the taxon filter can be set directly or supplied by a linked `data-vis-control`, whose current selections take priority. The table header identifies the number of species, selected family/order/group and region. When a linked control supplies the group, its displayed label is used instead of the group ID. It fetches matching species in one request with an API limit of 5,000 and displays the configured taxonomic, status, and recording fields using Tabulator with local pagination. Results are ordered by Order, Family, then Species; columns are not user-sortable, Superfamily is omitted when all its values are blank, and underscores in frequency trend values are replaced with spaces. Set `data-vis-page-size` to change the number of rows per page (default `50`).

Set `data-vis-download-button="true"` to display a Download button beneath the table. It downloads the checklist as a CSV named using the selected region and higher taxon.

```html
<div
  class="tanvis"
  data-vis-type="taxonomy-checklist-table"
  data-vis-family-name="Nymphalidae"
  data-vis-region="vc-58"
></div>
```

### Records Table (`records-table`)

Attributes: `data-vis-taxonid`, `data-vis-taxon-id-source`, `data-vis-control`, `data-vis-region`, `data-vis-page-size`. Uses Tabulator to list a defined set of occurrence fields for the taxon and region, including taxon, date, source, grid reference, location, recorder, identifier, verification, sex, stage, quantity, regions, data provider, dataset and license. Other API fields are omitted. When `data-vis-taxon-id-source` points at a species map, clicking a tetrad on the map (`tetrad-clicked`) filters the table to that tetrad; when the map applies new occurrence data (`species-map-data-applied`), the linked table is cleared.

```html
<div 
  class="tanvis" 
  data-vis-type="records-table" 
  data-vis-taxonid="NBNORG0000008963"
  data-vis-taxon-id-source="species-map-1" 
  data-vis-control="vc-control"
  data-vis-region="vc-58"
></div>
```

### Species blocks

All of these can take `data-vis-taxonid` or `data-vis-taxon-id-source`.

#### Species Name Block (`species-name-block`)

Additional attributes: `data-vis-primary-name` (`scientific`/`vernacular`, default `scientific`), `data-vis-secondary-name` (`scientific`/`vernacular`/`none`, default `vernacular`, shown in parentheses) and `data-vis-authority` (default `true`; only applies when the scientific name is shown).

```html
<div
  class="tanvis"
  data-vis-type="species-name-block"
  data-vis-taxonid="NBNORG0000008963"
  data-vis-taxon-id-source="species"
  data-vis-primary-name="scientific"
  data-vis-secondary-name="vernacular"
  data-vis-authority="true"
></div>
```

#### Species Remarks Block (`species-remarks-block`)

No additional attributes. Shows the taxon's remarks, or "No species remarks available."

```html
<div
  class="tanvis"
  data-vis-type="species-remarks-block"
  data-vis-taxonid="NBNORG0000008994"
  data-vis-taxon-id-source="species"
></div>
```

#### Species Info Block (`species-info-block`)

Additional attributes: `data-vis-control` and `data-vis-region`. Shows GB threat status, GB rarity status, regional frequency, number of records, number of grid squares, occupied square percentage (to one decimal place), first and last record dates, and average records per year (for the last 10 years) for the region. Recognized GB status codes are expanded to their full names; multiple values are separated by `; `.

```html
<div
  class="tanvis"
  data-vis-type="species-info-block"
  data-vis-taxonid="NBNORG0000008994"
  data-vis-taxon-id-source="species"
  data-vis-control="vc-control"
  data-vis-region="vc-all"
></div>
```

#### Species Image (`species-image`)

Shows images from the `taxa` media. Additional attributes: `data-vis-image-spec` (one or more space-separated `<taxonid>[:<uuid>]` pairs, e.g. `taxonid-1:uuid-1 taxonid-2:uuid-2`), `data-vis-image-variant` (`none`, `large`, `thumbnail`), `data-vis-uuid` (a specific image, ignoring sort order and primary flag), `data-vis-slideshow` (default `false`; set to `true` to show multiple images one at a time), `data-vis-slideshow-interval` (seconds between automatic advances; default `5`), `data-vis-full-image-on-click` (default `true`; set to `false` to disable the full-size lightbox), `data-vis-show-image-caption`, `data-vis-show-image-attribution`, `data-vis-show-image-license` (all default `true`), `data-vis-font-size` (font size for image metadata), `data-vis-expand`, `data-vis-width` and `data-vis-height`. Available caption, attribution, and license details appear together in a semi-transparent black overlay at the bottom of the image; no overlay is shown when none of the enabled details are available. When both width and height are set, the image is scaled proportionally to fit inside a centered black frame; slideshow navigation bars align with this frame. When enabled, clicking an image opens its original-resolution file in a lightbox sized to the available screen space. The lightbox includes zoom controls; when zoomed in, drag the image to pan. Slideshow navigation uses semi-transparent edge bars that slide in on hover, and images crossfade as slides advance automatically at the configured interval.

```html
<div
  class="tanvis"
  data-vis-type="species-image"
  data-vis-taxonid="NBNORG0000008994"
  data-vis-image-variant="large"
  data-vis-show-image-caption="true"
  data-vis-show-image-attribution="true"
  data-vis-show-image-license="true"
  data-vis-width="400"
></div>
```

### Information blocks

- `general-info-block`: fixed text describing the data sources.
- `help-block`: lists every renderer with its description, example HTML and WordPress shortcode; the Example buttons dispatch `tanvis-example` and `tanvis-shortcode-example` events.

### Examples
See the pages in `examples/` (indexed by `examples/examples-index.html`) for ready-to-run examples, e.g. `species-map.html`, `grid-stats-map.html`, `new-species-table.html`, `increasing-species-table.html`, `species-absent-table.html`, `records-table.html`, `temporal-year-chart.html`, `species-image.html`, `species-info.html`, `species-account.html`, `table-linked-chart.html`, `table-linked-species-map.html` and `help.html`.

## Styling options
### Styling under the control of data attributes
Many of the visualisations have elements whose style is under the control of the third pary libraries used, e.g. tabulator and brcAtlas. Some of these styles are under the control of tanvis data attributes including:
- The shape of map dots for the species-map and grid-stats-map visualisations.
- The colour of map dots for the species-map and grid-stats-map visualisations.
- The graphic style of the temporal-year-chart visualisation (either bar or line).
- The colour of the lines or bars.
For all of these options, see the relevant documentation for the visualisation type.
### CSS styling
Textual elements in many visualisations can be overridden using CSS as described below.

The captions which appear above tables (visualistion types increasing-species-table, new-species-table and species-absent-table) can be tagetted with the following CSS selector:
```css
.tanvis .tanvis-table-header-text {
  /* Your styles here */
}
```

All the text in the species-name-block visualisation can be targetted with the following CSS selector:
```css
.tanvis span[data-tanvis-species-name-block="content"] {
  /* Your styles here */
}
```

The primary name in the species-name-block visualisation (either scientific or vernacular depending on your data attribute choices) can be targetting with the following CSS selector:
```css
.tanvis span[data-tanvis-species-name-block="primary"] {
  /* Your styles here */
}
```
The secondary name in the species-name-block visualisation (either scientific or vernacular depending on your data attribute choices) can be targetting with the following CSS selector:
```css
.tanvis span[data-tanvis-species-name-block="secondary"] {
  /* Your styles here */
}
```

The text in the species-remarks-block visualisation can be targetted with the following CSS selector:
```css
.tanvis span[data-tanvis-species-remarks-block="content"] {
  /* Your styles here */
}
```

The table containing the text in the species-info-table can be targetted with the following CSS selector:
```css
.tanvis table[data-tanvis-species-info-block="content"] {
  /* Your styles here */
}
```
## Notes for developers
### Versioning
To see the current versions of the Node package, JS library and WordPress plugin, use this at the command prompt:
```
npm run ver
```

To set the current versions of the Node package and the JS library (and keep them in line), use this at the command prompt:
```
npm run ver -- <version-number>
```

To set the current version of the WordPress plugin, use this at the command prompt:
```
npm run ver:wp -- <version-number>
```

Since the WordPress plugin packages the JS library, if you rebuild the latter with a new version, you should rebuild and reversion the WordPress plugin too.
### Building
To build the JS library, use this at the command prompt:
```
npm run build
```

To build the WordPress plugin, use this at the command prompt:
```
npm run build:wp
```
This also creates or replaces `wordpress/tanvis.zip` with plugin files at the ZIP root and standard forward-slash paths. WordPress uses the archive name (`tanvis`) for the installed plugin folder.
