# Poly

## Your ETH day in one sidebar

The eLink timetable, the day's menus with their prices, ETH's campus map in 2D and 3D, ETH News and your course Polybox shares, in one Valley sidebar.

![Menu plan page of an ETH place for Monday lunch: ten menu cards with picture, line, prices for students, staff and guests, allergens and diet tags, and the place list of ETH Zentrum with menu counts and opening hours in the left sidebar](gallery/dark/menu.png)

## Lunch at a glance

The **Menu plan** tab lists every place of **ETH**, **Höngg** or **UZH** that serves the chosen meal, with its menu count and opening hours; star a place to keep it under **Favorites**. A place's page shows each menu as a card with its picture, the prices for students, staff and guests, allergens and diet tags. The price buttons show one group's price, and the filter menu keeps only **Vegetarian**, **Vegan**, **Gluten-free** or **Lactose-free** menus.

## The eLink in your sidebar

![eLink timetable page for Monday with every run per direction between ETH Zentrum, ETH Hönggerberg and Zürich HB, and the next departures of each direction in the left sidebar](gallery/dark/elink.png)

The **eLink** tab shows the next departures of the ETH shuttle in every direction that runs that day, with the minutes until each one leaves. The page lists the whole day per direction side by side, between ETH Zentrum, ETH Hönggerberg and Zürich HB, and on today's page the next run is marked.

## Find a building, a floor, a room

![Campus map in 3D: the Stadt Zürich city model around ETH's main building, with the ETH Zentrum buildings listed in the left sidebar](gallery/dark/campus.png)

The **Campus map** tab lists ETH's buildings by site and finds buildings and rooms by code, street or room type. The page shows them on a 2D campus map or in the 3D city model of Stadt Zürich, which ships with the plugin; buildings with published room plans show their floors, with rooms coloured by kind.

## Course files and ETH News

![Polybox page of a course share with its folders and files, dates created and modified and sizes, and the subjects in a sidebar folder](gallery/dark/polybox.png)

Paste a Polybox share link into the **Polybox** tab and the share becomes a subject you can sort into folders. Its page lists the share's folders and files; a click previews a file in **Properties**, a double click opens it in Valley, and **Download and sync** keeps the whole share on your computer.

The **ETH News** tab reads ETH's four feeds, **News**, **Blog**, **Globe** and **Media**, in English or, while Valley is in German, in German. Articles open in Valley with their pictures and text, and the bookmark button keeps them under **Saved**.

## Your data

- **Online services.** Poly reads public services from its backend, without an account: ETH's gastronomy service (`idapps.ethz.ch`), the UZH menus on `app.food2050.ch` with pictures from `storage.googleapis.com`, timetables from `transport.opendata.ch`, ETH's campus-map services (`arcgis-prd-web.ethz.ch`), base-map tiles from `server.arcgisonline.com`, ETH News from `ethz.ch` and your shares from `polybox.ethz.ch`.
- **Settings.** Favorite places, the tab order, your Polybox links and folders and the saved articles are kept in Poly's settings in the realm. A Polybox password is kept encrypted in Valley's credential store for that share only.
- **Files.** Opened and synced Polybox files go to the realm's `.valley/plugins/data/mavt.poly/polybox/<share>/`; removing a subject removes them. The 3D city model ships with the plugin.

[repository]: https://github.com/mavt-ch/valley-plugin-poly
