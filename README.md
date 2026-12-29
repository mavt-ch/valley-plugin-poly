<p align="center">
  <img src="gallery/icon.svg" width="80" height="80" alt="">
</p>

<h1 align="center">Poly</h1>

<p align="center">
  The eLink timetable, the day's menus with their prices, ETH's campus map in 2D and 3D, ETH News and your course Polybox shares, in one Valley sidebar.
</p>

<p align="center">
  <a href="https://github.com/mavt-ch"><img src="https://img.shields.io/badge/Valley-plugin-4163e4" alt="Valley plugin"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fmavt-ch%2Fvalley-plugin-poly%2Fmain%2Fmanifest.json&query=%24.version&label=version&color=4163e4" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/mavt-ch/valley-plugin-poly?color=4163e4" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/mavt-ch"><img src="https://github.com/mavt-ch.png?size=56" width="28" height="28" alt="" align="center"></a>&nbsp;
  A plugin for <a href="https://github.com/valley-app">Valley</a> by <a href="https://github.com/mavt-ch">mavt</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/menu.png">
  <img src="gallery/light/menu.png" alt="Menu plan page of an ETH place for Monday lunch: ten menu cards with picture, line, prices for students, staff and guests, allergens and diet tags, and the place list of ETH Zentrum with menu counts and opening hours in the left sidebar">
</picture>

## Lunch at a glance

The **Menu plan** tab lists every place of **ETH**, **Höngg** or **UZH** that serves the chosen meal, with its menu count and opening hours; star a place to keep it under **Favorites**. A place's page shows each menu as a card with its picture, the prices for students, staff and guests, allergens and diet tags. The price buttons show one group's price, and the filter menu keeps only **Vegetarian**, **Vegan**, **Gluten-free** or **Lactose-free** menus.

## The eLink in your sidebar

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/elink.png">
  <img src="gallery/light/elink.png" alt="eLink timetable page for Monday with every run per direction between ETH Zentrum, ETH Hönggerberg and Zürich HB, and the next departures of each direction in the left sidebar">
</picture>

The **eLink** tab shows the next departures of the ETH shuttle in every direction that runs that day, with the minutes until each one leaves. The page lists the whole day per direction side by side, between ETH Zentrum, ETH Hönggerberg and Zürich HB, and on today's page the next run is marked.

## Find a building, a floor, a room

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/campus.png">
  <img src="gallery/light/campus.png" alt="Campus map in 3D: the Stadt Zürich city model around ETH's main building, with the ETH Zentrum buildings listed in the left sidebar">
</picture>

The **Campus map** tab lists ETH's buildings by site and finds buildings and rooms by code, street or room type. The page shows them on a 2D campus map or in the 3D city model of Stadt Zürich, which ships with the plugin; buildings with published room plans show their floors, with rooms coloured by kind.

## Course files and ETH News

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/polybox.png">
  <img src="gallery/light/polybox.png" alt="Polybox page of a course share with its folders and files, dates created and modified and sizes, and the subjects in a sidebar folder">
</picture>

Paste a Polybox share link into the **Polybox** tab and the share becomes a subject you can sort into folders. Its page lists the share's folders and files; a click previews a file in **Properties**, a double click opens it in Valley, and **Download and sync** keeps the whole share on your computer.

The **ETH News** tab reads ETH's four feeds, **News**, **Blog**, **Globe** and **Media**, in English or, while Valley is in German, in German. Articles open in Valley with their pictures and text, and the bookmark button keeps them under **Saved**.

## Your data

- **Online services.** Poly reads public services from its backend, without an account: ETH's gastronomy service (`idapps.ethz.ch`), the UZH menus on `app.food2050.ch` with pictures from `storage.googleapis.com`, timetables from `transport.opendata.ch`, ETH's campus-map services (`arcgis-prd-web.ethz.ch`), base-map tiles from `server.arcgisonline.com`, ETH News from `ethz.ch` and your shares from `polybox.ethz.ch`.
- **Settings.** Favorite places, the tab order, your Polybox links and folders and the saved articles are kept in Poly's settings in the realm. A Polybox password is kept encrypted in Valley's credential store for that share only.
- **Files.** Opened and synced Polybox files go to the realm's `.valley/plugins/data/mavt.poly/polybox/<share>/`; removing a subject removes them. The 3D city model ships with the plugin.

## Settings

Settings → **Poly** has one section per feature: **Menu plan**, **Campus map**, **eLink**, **Polybox** and **ETH News**.

| Setting | What it does | Default |
| --- | --- | --- |
| **Show in sidebar** | Shows the feature's icon in the sidebar's tab row; one feature always stays shown. | On |
| **Prices shown** | Which prices the menu cards show: **All prices**, or only **Students**, **Staff** or **Guests**. | All prices |
| **Diet** | Shows only **Vegan** or only **Vegetarian** (vegan included) menus. | None |
| **Only gluten-free** | Shows only menus whose declared allergens contain no gluten cereal. | Off |
| **Only lactose-free** | Shows only menus whose declared allergens contain no milk. | Off |

---

## About this repository

Poly brings ETH and UZH into Valley in one Icon Rail entry (the Polybahn icon). It has five features, laid out like the Map plugin: the sidebar's first row names the shown feature and holds the page button, which opens that feature's page; the second row holds one icon tab per feature, **eLink** (bus), **Menu plan** (fork and knife), **Campus map** (ETH's main building), **ETH News** (newspaper) and **Polybox** (two clouds), in an order you can change by dragging. Settings → **Poly** can hide a feature's tab (**Show in sidebar**); one always stays shown. Every Poly page's ⋯ menu has **Copy link** and **Save bookmark**, which keep what the page shows.

## Installation

Poly is installed from its GitHub repository. In Valley, open Settings → **Plugins** → **GitHub**, choose **Add plugin**, paste `https://github.com/mavt-ch/valley-plugin-poly` into **Repository URL** and choose **Check repository**. Pick a branch under **Branch** (normally `main`) and choose **Install**. The repository includes the compiled plugin, so installation needs neither Git nor npm. Once Poly is listed in the Valley Community marketplace, it can also be installed from Settings → **Plugins** → **Community** with **Search community**.

## eLink

The ETH eLink shuttle (bus line E of VBG) between ETH Zentrum and ETH Hönggerberg, Monday to Friday.

- **Left sidebar** (the bus tab, first): the day (arrows move a day, a click on the date comes back to today, a past day is never shown) and Refresh, then every direction that runs that day: **Zentrum → Hönggerberg** (from ETH/Universitätsspital), **Hönggerberg → Zentrum**, and on days that have them the morning runs **HB → Hönggerberg** (from Bahnhofplatz/HB) and the evening runs **Hönggerberg → HB** (to Bahnhofplatz/HB or Bahnhofquai/HB). Each direction shows its first and last run of the day and its next five departures as departure-board rows (25 Nov, on request: no boxes): the line badge **E**, the destination, the departure time and, today, the minutes until it leaves ("6'") while that is under an hour; a row's tooltip lists every stop with its time. On another day the first five departures, without minutes. A delay ("+3") shows only when transport.opendata.ch reports it. After the last run: *No more departures today.* with *Show timetable*; on Saturday and Sunday *No eLink on weekends.* (a weekday without runs, such as a holiday: *No eLink runs on this day.*), each with a button for the next weekday.
- **Page** (instance `elink`, the page button or *Show timetable*): every departure of the chosen day per direction in the same rows, with the arrival at the last stop, the directions side by side; today the next departure is marked and the past ones are dimmed.
- Data: transport.opendata.ch's public stationboards (no key) of ETH/Universitätsspital, ETH Hönggerberg and Bahnhofplatz/HB for the whole day, buses only, filtered to line E of VBG (it also lists an unrelated VBZ line E at Universitätsspital, which is left out). Pages of at most 420 departures (Hönggerberg needs two a day, so four requests per day), two at a time, kept for two minutes today (live delays) and 30 minutes for other days. "Timetable data by transport.opendata.ch".

## Menu plan

- **Left sidebar**, three rows:
  1. *Menu plan* and the page button (corners icon); below it the feature tabs: eLink (a bus), Menu plan (fork and knife), Campus map (ETH's main building), ETH News (newspaper) and Polybox (two clouds). Drag a tab sideways, or press Option (Alt) and an arrow key on it, to change their order; it is kept.
  2. **Favorites** (once a place is starred) and the campus tags **ETH** (ETH Zentrum), **Höngg** (ETH Hönggerberg) and **UZH** (the UZH outlets), each with the number of places that have a matching menu. A campus tag shows only while its campus has a place serving the meal that day; Favorites lists every starred place of any campus.
  3. The week from Monday to Sunday with its dates (a click picks the day; the chevrons move a week, never before this one); Lunch | Dinner; three price buttons, Students, Staff and Guests, each showing only that group's price on the cards (a second click shows every price again); the funnel opens the filters.

  Below, one full-width row per place (the place whose page is open is highlighted), each with a star that marks it as a favorite (filled yellow); the place page has the same star in its top bar: its name, how many menus it has for the day and meal (after the filters), its location (building and floor for ETH, campus and street for UZH) and, where the source publishes opening hours (ETH), *Open now* or *Closed* with the hours. A click opens the place's page, ⌘-click or the middle button opens it in a new tab; right-click offers a new tab, the place's website and Refresh.
- **Page**: a place's page names the place in its top bar (day, meal and filters stay in the sidebar), shows its location, opening and serving hours and menu count in a fixed bar below it, and every menu as one compact card: picture, line, every price on one line from students to guests ("CHF 7.90 / 10.90 / 13.90"; the tooltip names the groups, a shared price such as "All visitors" shows once) or, with a group chosen at the price buttons, only that group's price (a shared price when that is what the group pays), description, allergens, then the diet, gluten-free, lactose-free and climate tags. Cards do not open or expand. The page button in the sidebar opens the chosen campus with every place and its cards. In a narrow pane the cards become rows with the picture on the left. The page shares the day, meal, filters and price with the sidebar.
- **Filters** (the funnel in the sidebar; in Settings → Poly → Menu plan as **Diet**, **Only gluten-free** and **Only lactose-free**, beside **Prices shown**): Vegetarian (vegan included) and Vegan, then Gluten-free and Lactose-free. A menu counts as gluten-free only when its source declares its allergens and none is a gluten cereal (ETH "gluten wheat", UZH gluten-containing cereals, wheat, barley, rye, spelt, oats, kamut), lactose-free only when none is milk (ETH "milk, lactose", UZH milk); a menu without declared allergens is never called gluten- or lactose-free.

The campuses:

- **ETH** and **Höngg**: ETH's outlets sorted by postcode as ETH's own gastronomy page does: Hönggerberg 8093, 8049 and 8053; Oerlikon (8050) and Basel are not shown; everything else is Zentrum. Opening hours, serving times, prices for students, staff and guests, diet, menu type and allergens.
- **UZH**: every UZH outlet the ZFV publishes on food2050, read in the background when the menu plan opens (two pages at a time, kept for 30 minutes) so the list and the tag counts are complete. Dishes carry diet, food2050's climate rating and allergens; on the page each card also reads its dish page for the picture and the prices. food2050 publishes no opening hours.

## Campus map

ETH's 225 buildings, their floors and rooms, on a 2D campus map and in the 3D city model of Stadt Zürich.

- **Left sidebar** (the Campus map tab): a search field for buildings (code, street, postcode or place; "ue" finds "ü") and rooms: a room number such as `HG F7` or `HG F 7.1` (or `F7` while a building is selected; `HG F` lists the floor's rooms) or a room type in one building such as `HG Hörsaal` or `HCI lab`. Found **Rooms** (up to 40, by number, with ETH's room type and use) come first, then every building grouped as **ETH Zentrum**, **ETH Hönggerberg** and **Other sites** (folded at first), each row with its code and address. Enter takes the first room, else the first building. A room opens its building on its floor, framed on the map and hatched in the accent colour with its number written inside ("F 7"), in 2D and on the 3D floor, with its card. A room clicked on the map is marked the same way. The selected building is a plain strip at the bottom of the sidebar (two bar heights): its code, address, campus with how many floors with room plans ETH publishes, and a link to ETH's building page; × clears it. The sidebar's groups are always the same four, in 2D and 3D: **ETH Zentrum**, **ETH Hönggerberg**, **Other sites** and **Zürich** (landmarks such as Zürich HB, Grossmünster or Prime Tower; a click flies the 2D map or the 3D camera there). In 3D the page's round controls add **colour by height** and the **ground** switch, and the right sidebar's Properties has a **3D city** tab with the clicked LoD2 building (EGID, height, roof) and the model facts (date, buildings, triangles, tiles, source).
- **Page** (instance `campus`, ⌘-click on the page button opens another; 2.0.0's `city` tabs open it too): the top bar only names the selected building and its address. Map's round controls sit at the top right in both views: zoom in, zoom out and a **2D/3D** button that names the view it switches to.
  - **Map**: a blank grey base map (Esri Light Gray Canvas, Dark Gray Canvas in the dark appearance; streets and buildings without shops or other symbols) with every ETH building outline and its code; the selected building is outlined and filled in the accent colour. Drag to pan, wheel or trackpad to zoom, the round + and − buttons too. ⌘-drag (or a right-button drag, as in 3D) turns the map; it stays flat, comes back to north when turned within 7° of it, and keeps its orientation when it frames a building. A click on a building selects it, a click on empty map clears the selection.
  - **3D**: selecting a building flies the camera to it and highlights every LoD2 building of the city model that belongs to it: at least half of its footprint lies inside ETH's outline, or it covers at least 30 % of the outline (an ETH building that is part of a larger model building highlights that whole building). A click on a building in 3D selects the ETH building at the clicked spot. A building outside Stadt Zürich (Lindau, Basel …) says it is outside the model.
  - **Floors**: buildings with published room plans (46, at Zentrum and Hönggerberg) show a floor strip at the left of the page, top floor first. A floor shows its rooms coloured by kind (teaching, lab, office, circulation, toilets, service, other, with a legend); on the map a click on a room shows its number, ETH's room type and its use. In 3D the building turns into a translucent shell and the floor's rooms are drawn as a slab at that floor's height (storey heights from ETH's floor data, above the building's base in the city model, or above the ground where the model has no building for it). A floor below the ground (basements, buildings in a slope) shows through the ground map. Clicking the active floor again hides the rooms.
- **Footer details:** the clicked LoD2 building, loaded tiles, building count and data date of the 3D model.

### Building data

- The building list (`src/campus/buildings.json`, 53 KB) ships with the package: code, street, postcode, place, canton, ETH page and campus, with the centre of each outline for flying to it in 3D. It is regenerated from ETH's building list (CSV) by `node tooling/buildings.mjs <eth_buildings.csv>`, which trims every field, fixes the source's slips (CLG's link pointed at BHA's page, LUI's street was split by a comma, "Zuerich" and "Zürch") and reads the outline centres from ETH's Facilities service. The campus groups follow ETH's site plans (Zentrum and Hönggerberg code lists in the script).
- `node tooling/check-3d-match.mjs [--realm <realm folder>]` checks the 3D match of every ETH building against the packaged model (or, with `--realm`, that realm's installed one) and lists those without a model building (`--code HIL,HPV` shows single matches, `--outlines <file>` reads a saved GeoJSON instead of ETH's service).
- Outlines, floors and rooms are read live by the backend from ETH's public campus-map services on `arcgis-prd-web.ethz.ch` (the ones behind ETH's EduApp campus map): `EGDB_EN/Facilities_EN/FeatureServer/5` (outlines), `EGDB_EN/Levels_EN/FeatureServer/2` (floors) and `EGDB_EN/Units_EN/FeatureServer/1` (rooms, one floor per request), paged by 2000 features and kept in memory for 12 hours. Nothing is stored in the package or the realm. While the services do not answer, the campus page asks again every 30 seconds and shows the buildings at their shipped centres (labels on the map, the model building at the centre in 3D).
- Base-map tiles come from Esri's World Light and Dark Gray Base on `server.arcgisonline.com` (no key; OpenStreetMap data) through the backend (six at a time, the last 400 kept in memory); credited "Map © Esri, HERE, Garmin, © OpenStreetMap contributors". They exist up to zoom 16, so the map enlarges them when you zoom in further. CARTO's blank tiles need a key and OpenStreetMap's standard tiles are full of symbols.
- The 2D map is MapLibre GL, bundled separately into `runtime/assets/campus-map.js` (`build.mjs`) and loaded into the page's document when the map opens; labels are drawn as small images, so no font server is needed.

### 3D city model

The [3D city model of Stadt Zürich](https://www.stadt-zuerich.ch/de/planen-und-bauen/bauvorschriften-und-planerische-grundlagen/planbezug-datenbezug/3d-stadtmodell.html) (Dachmodell LoD2, about 59 000 buildings) is drawn with three.js: pan with the left mouse button, rotate with the right one, zoom with the wheel or trackpad. A click on a building shows its EGID, height, ground and roof elevation (m a.s.l.), LV95 position and triangle count in the right sidebar's Properties, tab **3D city** (never as a card on the map); Escape clears it. The camera is saved and restored. The view renders only while something moves. The ground carries the same blank base map as the 2D map (light or dark with the app), draped over the approximate ground: tiles near the camera target, zoom 16 close up down to 13 far out, at most four loading at once; the Ground switch shows or hides it.

The model ships with the plugin in `runtime/assets/model/` (model data of 17 Nov 2026, about 26 MB of model files packed into 34 MB of scripts, about 24 MB in the download), so a copy of this repository installs with the 3D view working, also when a realm's Poly package is a symbolic link to this folder. Each model file is one script, `<file>.js` (`valleyPolyModel("<file>","<base64>")`, written by `tooling/modelAssets.mjs`): the plugin UI loads its own assets as scripts, which follow such a link, while the app's storage grants never cross one. `npm run build` carries the model over into the new `runtime/`. `tooling/update-model.mjs` downloads the newest `LoD2_CityGML.zip` (about 300 MB, 3.3 GB unzipped) from the city's open data portal when it is newer than the packaged model, converts it, packs it and replaces `runtime/assets/model/`; commit the result:

```bash
npm run update-model
```

`--zip <file>` uses an already downloaded archive; `--force` converts even when the model is current; the previous model is kept in the download folder as `model.previous-<date>`. `--realm <realm folder>` installs the model as plain files into `<realm>/.valley/plugins/data/mavt.poly/model/` instead, which that realm then reads in place of the packaged one (through the backend; when the app refuses that folder, for example because it lies behind a symbolic link, Poly uses the packaged model). The package must stay within the installers' limits (32 MiB download, 2,000 files); `npm run check` estimates it.

The converter (`tooling/convert-citygml.mjs`) streams the CityGML, triangulates every wall, roof and ground polygon with earcut and writes 500 m tiles (`tiles/<x>_<y>.bin.gz`: positions quantized to 5 cm, delta-coded, equal vertices of a building shared, indices varint-coded, gzipped; plus a JSON list of the buildings with EGID, triangle range and bounds) and `index.json`. Coordinates stay in LV95 (EPSG:2056) with LN02 heights. The ground (`ground.bin`) is approximated from the base heights of the buildings on a 50 m grid and drawn only within 500 m of a building; it is not a terrain model. Data: Stadt Zürich, Open Government Data, free of use restrictions.

## ETH News

The four feeds ETH lists on [ethz.ch/en/utils/rss.html](https://ethz.ch/en/utils/rss.html), in English, or in German while Valley is in German, read in Valley.

- **Left sidebar** (the newspaper tab): one tag per feed, each with its own glyph and colour, **News** (every ETH News article; a newspaper), **Blog** (the Zukunftsblog; a pen), **Globe** (the Globe magazine; a globe) and **Media** (the media releases; a megaphone), each with its glyph and full name (a narrow sidebar scrolls the row sideways), each tooltip counting its articles of the last seven days; then a search field (every word must appear in the title, summary, author or topics) with a tag button at its end: it replaces the article list with every tag of the feed as chips, each with its number of articles (the search field then searches the tags). A click selects a tag and another click deselects it; the list shows the articles that carry any selected tag, *Clear* drops them all, and the tag button brings the articles back. A click on a tag chip in a row, card or article selects or deselects it too and the chosen feed's articles drawn like Email's message list: title, date (*Today*, *Yesterday* or the day; the last seven days in the accent colour), the feed's summary, then its tags. Hovering a row already reads its article and picture, so it opens without waiting; what was read once stays in memory until Refresh. A click opens the article (⌘-click or middle click in a new tab); the right-click menu also opens it on ethz.ch. The article of the focused tab is marked.
- **Page**: the page button opens the chosen feed as picture cards (the newest one wider on a wide page), each with its author and date, title, summary and tags; the picture comes from the article's own page once the card is on screen. An article opens in its own tab and is read in Valley, not as an embedded website: it opens at once with the feed's title, description, tags, date and author, and the rest fades in: the lead picture with its caption, then the text with its headings, lists, quotes, pictures, the grey boxes (*In brief*, *About*) as quiet callouts, videos as a preview that opens YouTube, and the link lists. A link to another ETH News article opens that article in Valley; other links go through Valley's link handling. The bar's arrow button opens the original page on ethz.ch.

### Saved

**Saved** is the bookmark button right after the tag button beside the search field (a second click goes back to ETH News), always there, also while empty: one flat folder of the articles you saved, without groups or subfolders, separate from Valley's own Bookmarks.

- **Saving**: the bookmark button in the bar above an article saves the article (outline) or removes it (filled); the right-click menu of every row and card has *Save* or *Remove from Saved*.
- **The folder**: the saved articles, the last saved first, drawn like the feed's rows (title, date, summary, tags), each with a filled bookmark at its end that removes it. The search field and the tag view work on it as on a feed; a click opens the article in Valley. On the page, the Saved tag shows the folder as picture cards.
- **Storage**: the hidden `newsSaved` setting keeps at most 500 articles with what their rows and cards need without the network (address, title, summary, date, author, tags, the lead picture's address and when it was saved). A saved article stays in the folder after it has left ETH's feed; saving a 501st drops the oldest saved.

## Polybox

Your course shares on `polybox.ethz.ch`, one tab (two clouds).

- **Left sidebar**: a field to paste share links into (`https://polybox.ethz.ch/index.php/s/<token>`; several at once, one per line or copied from a spreadsheet), then the subjects as compact rows (cloud and name), optionally in folders up to three levels deep (the folder button beside the field, or a folder's right-click menu). Drag a row to reorder it or move it into a folder; click a folder to open or close it; Option/Alt + ↑/↓ moves the focused row. A new subject is named after the share's own title; double-click a row to rename it; a subject's right-click menu opens it in a new tab or on Polybox, renames or removes it, and deleting a folder moves its contents up one level.
- **Page**: a click on a subject lists the share's folders and files (folders first, with date and size). A folder opens in place: the path in Valley's bar above leads back up, and Back and Forward step through the folders. A click on a file selects it and previews it in the right sidebar's **Properties** (a large file asks first: *Load preview*); the arrow keys move the selection and Escape clears it. A double click or Enter downloads the file into Poly's own data folder (`.valley/plugins/data/mavt.poly/polybox/<share>/…`, again only when the share's copy changed) and opens it read-only in Valley's own viewer (⌘-click: a new tab; needs Valley with SDK 9.3); an opened file's path is clickable, and its ⋯ menu has **Copy link** and **Save bookmark**. A file's right-click menu offers Open in Valley, Open in new tab, Open with default app, Show in Finder and Open in Polybox. Removing a subject removes its downloaded files and its saved password. The bar shows the subject and the folder path; its copy button copies the share's Polybox link (Open in Polybox is in the right-click menus). The list has columns for name, date created (when the file was added to Polybox), date modified and size (click a column title to sort by it, again to reverse; folders stay on top); the grid button switches between the list and a grid of folder and file icons, and Refresh reads the folder again.
- **Download and sync**: the download button in the bar above a subject (or the subject's right-click menu) downloads the whole share and keeps it in step: new and changed files are downloaded, files removed from the share are removed here too. The folder then shows at once and its files open without the network, also offline. Poly compares with Polybox when the Polybox tab or the subject opens (at most every ten minutes), every fifteen minutes while Polybox is shown, and on Refresh; an unchanged share only costs its folder listings. While files are downloaded, the bar shows how far it is; a subject's row shows the percentage at its far right, then a downloaded icon. The button's menu has Sync now and Stop syncing, which keeps the files. A share of more than 10,000 files or 20 GB is refused, as is a single file above 2 GiB.
- **Password shares**: a share protected by a password shows a password field. The password is checked against Polybox and, when it fits, kept encrypted in Valley's credential store for that share only (never in the settings); the listing, the share's name and its files are then read with it. When the password changes on Polybox, the page asks again.

The listing uses Valley's WebDAV support for plugins (SDK 8.8.0) on Nextcloud's public share endpoint `https://polybox.ethz.ch/public.php/dav/files/<token>/`, which needs no login. A Valley without that support refuses the request; restart Valley after updating it.

## Data sources

- ETH: the Cookpit service behind ETH's gastronomy page, `https://idapps.ethz.ch/cookpit-pub-services/v1/` (`facilities`, `weeklyrotas`), with the client id that page sends. Missing English texts (`novalue`) are filled from the German answer.
- UZH: the food2050 pages of the ZFV, `https://app.food2050.ch/{de|en}/zfv/universitat-zurich…`. They have no public API; the plugin reads the structured payload each server-rendered page embeds (organisation page → outlets, outlet page → address and meal categories, `…/<category>/menu/weekly?week=&year=` → dishes, a dish's own page → picture and prices). Pictures come from `storage.googleapis.com/dish-images-prod/`.

- Campus map: ETH's campus-map services on `arcgis-prd-web.ethz.ch` and Esri's blank base map from `server.arcgisonline.com` (see Building data).
- ETH News: the Atom feeds `https://ethz.ch/{en|de}/news-und-veranstaltungen/eth-news/news/_jcr_content.feed.html` (every article, about 100 entries) with `?tag=news:dossiers/zukunftsblog`, `…/globe` or `…/medienmitteilung`, read again after 15 minutes; each article's page on `ethz.ch` (about 80 KB, kept 12 hours) and its pictures. The feed markers *News* and *Homehero* are not shown as topics.
- eLink: `https://transport.opendata.ch/v1/stationboard?id=<id>&limit=420&datetime=<YYYY-MM-DD HH:MM>&transportations[]=bus&fields[]=…` for the stops 8591123 (ETH/Universitätsspital), 8591122 (ETH Hönggerberg) and 8587348 (Bahnhofplatz/HB); the next page starts at the minute the last one ended; a page with the asked fields is about 0.8 MB.

Network requests run only in the backend, to `idapps.ethz.ch`, `app.food2050.ch`, `storage.googleapis.com`, `arcgis-prd-web.ethz.ch`, `server.arcgisonline.com`, `transport.opendata.ch`, `ethz.ch` and `polybox.ethz.ch` (the only declared hosts). Menu reads run two at a time; the open page's reads and pictures go before the list's background reads. Pictures reach the page as data addresses, read only once a card is on screen.

## Build and test

Node 24.19.0, npm 11.17.0.

```bash
npm install
npm test
npm run typecheck
npm run check
```

`npm run check` builds `runtime/`. Install by copying `manifest.json`, `config.json`, `icon.svg`, `LICENSE`, `README.md` and `runtime/` into a realm's `.valley/plugins/packages/local/mavt.poly/`.

The gallery pictures are captured from `tests/showcase/shots.json` in a test realm whose menus, timetables and Polybox shares are invented and served on the local machine, never read from ETH's, UZH's or the transport services; the 3D view shows the city model that ships with the plugin.

## License

MIT — see [LICENSE](LICENSE).
