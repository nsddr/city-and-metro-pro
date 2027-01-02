# City & Metro Pro

[简体中文](./README.md) · [繁體中文](./README.zh-TW.md) · **English**

**[▶ Play Online](https://nsddr.github.io/city-and-metro-pro/)**

**Draw your own metro through real cities.**

City & Metro Pro is an unofficial, non-commercial mod of City & Metro by VinsonFung. Start with one station, connect homes, business districts, campuses, and airports, cross rivers, and build a network of your own. Cities develop over time, and residents reconsider how they travel as your network grows.

[Original repository](https://github.com/VinsonFung/city-and-metro) · [License](./LICENSE.txt) · [Mod author's Bilibili page](https://space.bilibili.com/3546728441580298)

The current mod version is **V1.18** (based on the original web edition v3.8 engine).

## Mod release notes

### V1.18 · Game optimization and bug fixes (2027-01-02)

- Optimized the game
- Fixed bugs

### V1.7 · Syncing upstream V3.8 (2027-01-01)

- Synced original game V3.8

### V1.6 · Game optimizations and upstream V3.7 sync (2026-12-31)

- Optimized the game
- Synced original game V3.7
- Expanded the Nanchang map

### V1.5 · Bug fixes, Jinan and Moscow (2026-12-27)

- Fixed several bugs
- Added Jinan (Shandong special edition map)
- Added Moscow (community map)
- Added Android, Windows and macOS apps

### V1.4 · More cities added (2026-12-26)

- Changsha joins the game, bringing two new train models
- Nanchang joins the game, bringing two new train models

### V1.3 · More programming languages for game calculations (2026-12-26)

- More programming languages are now used: C, WebAssembly and others power real game calculations

### V1.2 · Syncing upstream v3.4 and v3.5 content and optimizations (2026-12-25)

- Synced the original game's v3.5 and v3.6 updates: added Seoul and Suzhou, enlarged Beijing, Shanghai, Taipei, New York, Paris, Sydney and Qingdao, and added 12 local tasks.
- Restored the original Shanghai map: Shanghai is once again the standalone original map covering Zhujiajiao, Fengjing, Lingang and the Jinshan and Fengxian coasts; the Shanghai–Suzhou two-city map remains playable.
- Game optimizations.

### V1.1 · Community maps: Berlin, Ningbo and Xi'an (2026-12-20)

- New community map "Berlin · 1900": start in the southern city and live through small and large profiles, wartime repairs, division and the 1992 merger, using German marks.
- New community map "Ningbo · 2009": start at the three-river confluence and cross the Yong, Yao and Fenghua rivers, extending rail to Lishe Airport, Zhenhai, Beilun and Fenghua.
- New community map "Xi'an · 2006": start along the old city's north-south axis, extend west through Xixian New Area to Xianyang and north to the airport and high-speed rail, with surface construction restricted inside the old city.
- Berlin offers small and large profiles: the large profile opens in 1923 with costlier stations and track and higher capacity per car; the two profiles cannot share track or trains.
- Extra-large stations unlock earlier: available once the city reaches its second-to-last era, with twice the concourse capacity of a large station and higher construction and running costs; choose them when building a station or upgrade existing large stations on the station page.

### V1.0 · Maglev and local saves (2026-12-19)

- New maglev lines: available in every city from 2004, mostly elevated or at ground level but able to go underground when needed; track and stations cost more than regular elevated ones, they cannot share track with regular lines but can interchange at the same station.
- Maglev lines only carry maglev trains, at 100, 250 or 430 km/h; regular lines cannot choose 250 or 430.
- Three maglev trains are available from 2004: slow 100, medium 250 and fast 430 km/h, all in magenta.
- Regular lines gain a 200 km/h option, and intercity trains can be bought from 2020.
- Maglev fares are set separately and are not distance-based; taking the metro and then transferring to maglev costs two fares.
- Saves are stored locally with automatic backups.

## Gameplay and presentation

Beijing, Shanghai, Taipei, New York, Paris and Sydney have larger maps and 12 new local missions. Extend west to Taoyuan Airport or take over suburban sections of New York's Hudson and Harlem lines from 1983. Existing saves keep your network, funds and mission progress. Local gameplay for Seoul, Suzhou, Changsha, Nanchang and the Qingdao West Coast is included as well.

Use the 2D / 3D button on the left or press T to switch smoothly between views. The game remembers your choice on this device. The standard map uses the menu's day and night palette with mint parks, pale blue campuses and peach shopping streets. 3D requires WebGL 2. Right-drag or drag the compass on mobile to rotate and tilt. You can also rotate with two fingers. The train shows progress as the game loads core files and map previews for the current theme. Browsing cities uses previews. Starting or loading a game requests the full map. When the connection permits, the idle menu can prefetch the city from the latest save.

Under Construction at an interchange, you can pair two nearby parallel lines of the same rail system on the same level. Two island platforms halve the transfer time between those lines and raise station transfer capacity by 20%. Existing saves keep their platform layouts. Local festivals, new ferry models, and new sounds for trains and track construction are included. Compatible devices can use WebGPU for moving traffic and compositing.

v3.7 and v3.8 bring station design, urban development and shared tracks: plan platforms, transfer passages and entrances on a station's Construction page and inspect underground structures in 3D; press `J` for City Development to set development directions, view residents' needs, city stories and government commissions; let several lines share tracks with express and short-turn services; align campuses and attractions by their gates and airports by terminal. Xiamen and Macao–Zhuhai are added; Chongqing builds straddle-beam monorail, Xiamen builds BRT, and Guangzhou–Foshan lays trams.

Press and hold, then drag to set a platform's direction and length while building stations or drawing lines. The map shows island, side and Spanish-solution platforms. Network diagrams distinguish rail systems by line style. New transfer passages can be up to 800 metres long.

Nearby stations and parallel lines share ridership. Build or widen transfer passages and configure concourses and platforms independently. Fast-forward skips redundant ridership calculations while posting daily accounts and monthly grants. Construction forecasts and operating reports use the same station and transfer passage costs.

The Background Transit layer shows railways, ferries and passenger cableways. The Metro Core lets you take over sections of Hong Kong's East Rail and Tokyo's Yamanote Line as they become available, and view line, station and commercial accounts. Use the drawing toolbar to place non-stop waypoints on a touchscreen.

## About this mod and community editions

This repository is **City & Metro Pro**, an unofficial mod based on City & Metro by VinsonFung. The original repository is maintained by **VinsonFung**. **Please do not submit Pull Requests (PRs) to the original repository.**

You are welcome to create a community edition under the non-commercial license and deploy it to your own website. Clearly identify it as a community modification and prominently display the following attribution and links:

- Original author: [VinsonFung](https://github.com/VinsonFung)
- Original game website: [City & Metro](https://city-and-metro.pages.dev)
- Original repository: [VinsonFung/city-and-metro](https://github.com/VinsonFung/city-and-metro)
- Mod author's Bilibili page: [3546728441580298](https://space.bilibili.com/3546728441580298)

The Berlin, Ningbo and Xi'an maps are adapted from the community mod [starrysky1418/city-and-metro-starry](https://github.com/starrysky1418/city-and-metro-starry), also based on City & Metro by VinsonFung.

The Moscow map is adapted from the community mod [zenzenzense520-bit/city-and-metro-community](https://github.com/zenzenzense520-bit/city-and-metro-community), also based on City & Metro by VinsonFung.

**Commercial use of both the original game and community editions is strictly prohibited.** This includes paid access, sales, advertising, commercial sponsorship, and other monetization. Free distribution, modification, or renaming does not create an exception. Retain the license, copyright notices, and third-party attribution, explain your changes, and do not present a community edition as an official release.

## What you can do

- **Choose a city and era.** Thirty-two real-city scenarios and the separate Qingwan tutorial have distinct geography, development stages, and local goals. Free Build also lets you choose a starting year and unlock construction across the map.
- **Design your network.** Build underground, surface, and elevated lines, curves, loops, branches, and multilevel interchanges. Adjust platform directions, split or merge lines, and preview or undo drafts before construction. From 2004, every city can also build maglev lines.
- **Design stations and share tracks.** Plan platforms, transfer passages and entrances on the station Construction page and inspect underground structures in 3D. Several lines can share tracks, with express and short-turn services and a comparison against station demand plus overtaking and turnaround facilities.
- **Run a city's metro.** Choose unlimited funds or balance construction, operations, fares, grants, and debt in financial challenges. Use ridership, congestion, walking coverage, and construction impact reports to plan your next move.
- **Grow with the city.** New districts, airports, campuses, and attractions open over time. Historical events affect travel and the economy; complete facility-access tasks and review stage summaries and the city chronicle. Airports outside the map show direction, distance, and demand beyond the boundary; connect a line to their boundary entrance to serve them.
- **Plan the city's development.** Press `J` to open City Development, choose a direction for the whole city or individual districts, view residents' needs, city stories and government commissions, and track up to three goals at once.
- **Watch the city move.** Switch between the 3D city and underground views, follow trains into stations, and watch street traffic, landmarks, and night scenes. Ambient sound changes with the area on screen.
- **Let metro shape the city.** Residents gradually develop a metro habit after stations open, while new homes and jobs cluster around the network. Compare congestion over time and inspect the metro-led development layer.
- **Develop and decorate stations.** Add advertising and convenience stores, shopping streets, or integrated station developments for non-fare revenue. Choose station styles, theme colours, public art, and signs.
- **Hear from passengers.** The Metro Circle shows posts, replies, and satisfaction based on your current simulation. Follow residents across months and choose from 48 local planning challenges across several cities.
- **Manage trains and services.** Buy, assign and sell 150 train models unlocked by city and era, including three maglev trains from 2004, an intercity train from 2020, and local models for Seoul, Suzhou, Changsha, Nanchang, Jinan and Moscow. Schedule morning peak, daytime, evening peak and night service, with separate directions on loops. Set line speeds by rail system (100 / 250 / 430 km/h for maglev, up to 200 km/h on regular lines, up to 160 km/h for Tianjin regional rapid transit) and add express or short services.
- **Run the network in Metro Core.** Open the lower-right app for network, line, station, fleet and fare management, trends, maps and section load factors. Batch-change station sizes, commercial development and decoration. Trends follow line mergers and splits. Locate or automatically address persistent overload. Maglev fares are set separately from metro fares.
- **Take on contracts and commercial risk.** Financial challenges unlock tenders for new-line PPP, rail-plus-property and capacity projects. Payments depend on construction and service checks. Station commerce now pays maintenance costs and follows the economic cycle; low-traffic sites can lose money.
- **Meet compound objectives.** Tasks combine network, coverage, operations, financial or development conditions. Completing the core objective by expiry earns a partial reward. Late-opening facilities extend deadlines; closed facility subgoals are waived. Fare requirements explain what to restore. Existing tasks retain their progress.
- **Use twelve layers and four tools.** Inspect commute times, metro mode share and commercial development; measure distance and toggle line labels or task markers. Multi-select or box-select demolition and undo the batch at once.
- **Read city mechanics and reviews.** Explore historical rules, timelines and planning hints. Receive a city review when its historical era ends, export a poster, and build XL stations from the second-to-last era, with twice the concourse capacity of a large station.
- **Connect neighbouring cities.** Build operating lines to border gates for Shenzhen and Hong Kong, manage surcharges and passengers, save before switching to the latest same-mode progress, and view the other city's network. Shanghai and Suzhou can open cross-city service at a freely chosen point on the shared border.
- **Replay network growth.** Watch confirmed construction and demolition by month in the network diagram. Pause, scrub the timeline, pan or zoom. Transfer passages appear in the month they were built or reconnected. Older saves replay from the records they contain.

Simplified Chinese, Traditional Chinese, and English are available under **Settings → Display → Language**. Phone layouts use a more compact default size, adjustable in Settings. Touch supports dragging and pinch-to-zoom.

During map loading, the city map fills the background as the logo is drawn stroke by stroke and stations light up. A metro-style progress bar tracks city, transport, and journey preparation. The animation follows the system's reduced-motion preference.

## Screenshots

The four screenshots below are taken from the V1.4 game. They show map selection, Tokyo 1950, the Changsha 3D view, and the Nanchang 2010 map, using isolated test progress without accessing player saves.

### Choose your city

This screenshot shows the map selection screen at the time, along with Hong Kong's overview and historical timeline.

![Map selection screen](./img/screenshot-map-selection.png)

### Tokyo: begin with the Ginza Line

Start in 1950 with the Ginza Line's 18 stations between Asakusa and Shibuya. Study the neighborhoods and existing network in the daytime 2D view.

![Tokyo: 1950 daytime 2D map and the starting Ginza Line](./img/screenshot-tokyo-day.png)

### Changsha: 3D view across the Xiang River

The Xiang River, Orange Isle, Yuelu Mountain and the Changsha urban area in 3D, with buildings, water, landmarks and roads rendered with depth. Captured in-game from the Changsha scenario with the interface hidden.

![Changsha: 3D view across the Xiang River](./img/screenshot-changsha-3d.png)

### Nanchang: the Gan River and old city in 2010

The opening view of the Nanchang 2010 map added in V1.4, with the Gan River, Qingshan Lake, and the old-city street network. Nanchang West, Nanchang East, and their railway lines appear in their respective opening years, not in 2010.

![Nanchang: 2010 opening and the Gan River system](./img/screenshot-nanchang-2010.png)

## Cities and starting conditions

| Map | Default year | Planning features |
| --- | --- | --- |
| Qingwan | 2000 | Fictional city, 15-step tutorial (~15 minutes), unlimited funds |
| Guangzhou–Foshan | 1990 | A 82.5 × 79.5 km two-city scenario linking the Pearl River, Chancheng, Guicheng and the towns of Shunde |
| Shanghai–Suzhou | 1990 | A 145.5 × 111 km two-city scenario; Shanghai and Suzhou grow separately, with only central Shanghai and Suzhou's walled old city open in 1990; extend to Kunshan, Taicang, Changshu, Zhangjiagang and Chongming |
| Hangzhou | 2000 | West Lake, the Qiantang River, new districts, and Xiaoshan Airport |
| Hong Kong | 1970 | Mountains, harbor, new towns, reclamation, and Chek Lap Kok Airport |
| Taipei | 1990 | 62 × 43 km, Three rivers, Taoyuan Airport and Zhongli commuters |
| Beijing | 1990 | 69 × 99 km, 29 existing stations, from Huairou to south of Daxing Airport |
| Tokyo | 1950 | Take over 18 Ginza Line stations; connect subcenters and Haneda Airport |
| Shanghai | 1990 | 96 × 75 km, Zhujiajiao, Fengjing, Lingang and the Jinshan and Fengxian coasts |
| Wuhan | 2000 | Three towns, two rivers, East Lake, Optics Valley, and Tianhe Airport |
| Paris | 1900 | 61 × 44 km, Cergy, the Saclay plateau and two major airports |
| London | 1860 | Historic districts, docklands, world wars and pre-decimal fares |
| Shenzhen | 2000 | Reclamation, westward growth, Bao'an Airport, Universiade and border gates |
| Singapore | 1980 | New towns, reclamation and cross-border commuting |
| New York | 1900 | 57 × 69 km, Ferries, the fiscal crisis and suburban rail takeovers |
| Sydney | 2000 | 61 × 45 km, Harbour crossings, suburban rail, ferries and Western Sydney Airport |
| Nanjing | 2000 | Ming city walls, Yangtze River crossings and the Youth Olympics |
| Miami | 1980 | Biscayne Bay, cruise demand and hurricane repairs |
| Tianjin | 1990 | Take over the original metro, link central Tianjin to Binhai, and build regional rapid transit from 2000 |
| Chongqing | 2000 | Build a metro and straddle-beam monorail across the mountain districts, with cableway, ferry and dated bridge and tunnel connections |
| Chengdu | 2000 | 49 × 57 km spanning the city centre, Hi-Tech Zone, Financial City and Tianfu New Area, with intercity rail and major events |
| Qingdao | 2000 | Jiaozhou Bay, West Coast development, summer tourism and airport relocation |
| Xiamen | 2000 | Cross-sea commuting, Gulangyu ferries, phased reclamation and the airport relocation |
| Macao–Zhuhai | 1990 | Two-city through services, border interchanges, Cotai reclamation and Hengqin development |
| Seoul | 1970 | Han River crossings, Gangnam, Olympic venues and airport connections |
| Suzhou | 2000 | Underground lines in the old town, the Industrial Park, gardens and canal towns |
| Berlin | 1900 | German marks, small and large profiles, wartime austerity, division and the 1992 merger |
| Ningbo | 2009 | Start at the three-river confluence and connect Lishe Airport, Zhenhai, Beilun and Fenghua |
| Xi'an | 2006 | Start along the old city's north-south axis, extend through Xixian New Area to Xianyang, and link the airport and high-speed rail; surface construction is restricted in the old city |
| Changsha | 2008 | Start across the Xiang River around Orange Isle and connect Wuyi Square, Yuelu University Town, Changsha South Railway Station, Xingsha and Meixi Lake, with an eastward link toward Huanghua Airport |
| Nanchang | 2010 | Start across the Gan River and connect Bayi Square, Nanchang Station, Yaohu, Jiulong Lake and Changbei Airport, extending east toward the Yaohu university district |
| Jinan | 2000 | Start between the southern hills and the Yellow River, then expand east through the National Games boom, the high-speed rail hubs and the Yellow River north-crossing start-up zone |
| Moscow | 1970 | Take over Line 1 and the Koltsevaya Line (Line 5) ring, extend radial lines inside and beyond the MKAD, and live through the Olympics, the ruble redenomination, MCC takeover and New Moscow development |

All thirty-two real-city scenarios support financial challenges and Free Build, with currency, fares, and financial parameters appropriate to each city and era. You design the metro network as the city develops. Shanghai and Suzhou can be played as two separate maps (opening cross-city service at a point chosen along the shared border) or as one Shanghai–Suzhou two-city map.

Hong Kong, London, Paris, Singapore, and Sydney gain light rail or trams in their applicable eras. Tianjin unlocks regional rapid transit in 2000. Chongqing offers elevated and underground straddle-beam monorail from the start. Xiamen can build BRT from 2000 and Guangzhou–Foshan can lay trams. From 2004 every city can build maglev lines (mostly elevated or at ground level, able to go underground when needed) that only carry maglev trains at 100 / 250 / 430 km/h and cannot share track with regular lines, though they can interchange at the same station; from 2020 regular lines can choose 200 km/h and buy intercity trains. Different systems can share interchange stations and use their own trains and tracks.

## Running and saving

The source repository is at [GitHub](https://github.com/nsddr/city-and-metro-pro), with a backup repository on [AtomGit](https://atomgit.com/C5TYDolphin/city-and-metro-pro), and can be played directly in desktop Chrome, Edge, or Firefox. You can also download this repository and open `index.html` in a desktop browser without installing dependencies or building the project. Windows, Android, and macOS programs are available from the repository's `windows`, `android`, and `macos` branches or Releases. To publish your own copy, run `node scripts/build.mjs` and deploy only the generated `dist/` folder, which contains the game and required notices without development scripts or documentation.

Minimum desktop requirements: the Windows build supports **Windows 7 SP1 and later** (32-bit and 64-bit builds are provided); the macOS build supports **macOS 10.13 High Sierra and later** on Intel and **macOS 11 Big Sur and later** on Apple Silicon; the Android build supports **Android 5.0 (API 21) and later**. See the README on each platform branch for folder layout and details.

Progress and settings are stored in your current browser; no account is needed. Autosaves, manual saves, save renaming, and JSON import/export are supported. Export a backup before changing computers, browsers, or website addresses. Unconfirmed construction drafts are not saved.

On Windows desktop, double-click `Start-Server.cmd` in the repository root; on macOS, double-click `Start-Server.command` (if macOS reports it is not executable, run `chmod +x Start-Server.command` once in Terminal; both the launchers and `serve.mjs` are included in this repository) to start a local server. Saves are backed up automatically to `%LOCALAPPDATA%\city-and-metro` (`C:\Users\<name>\AppData\Local\city-and-metro`) on Windows and to `~/Library/Application Support/city-and-metro` on macOS. Manual, imported and pre-upgrade backups are kept permanently, and automatic backups keep the latest 10 per game. Saves made while the server is down are queued and written back once it returns. You can also choose your own backup folder in Settings (desktop Chrome / Edge). On phones, Export opens the system share sheet so you can save to iCloud, a file manager, a cloud drive or WeChat, and Import save file brings it back.

Supported older saves keep an original backup before upgrading. Networks, fares, funds, debt and settled accounts carry forward. Saves from the earlier combined Shanghai–Suzhou map cannot be split automatically because the grid differs; the game explains this on load and leaves the save untouched. Missing dates and current-month ledger fields can be recovered when supported by matching local records. If the traffic cache is unavailable, the game recalculates ridership. If loading fails, you can export the original save or select an existing backup from the save list.

## Common controls

Change bindings under **Settings → Controls**; in-game hints update with them.

| Action | Default controls |
| --- | --- |
| Pan / zoom | Left-drag, WASD / arrow keys; mouse wheel, `+` / `−` |
| Tools | `C` Select · `V` Build Station · `B` Draw Line · `N` Edit · `M` / `Delete` Demolish · `O` Measure |
| Draw a line | `Shift` + click adds a bend · `Ctrl` + click places a non-stop waypoint · right-click / `Enter` finishes |
| Platform | Hold and drag on open ground to set direction and length. When editing, drag the round handle to rotate, the square to resize, and the coloured diamond to move an interchange platform |
| Batch demolition | In the demolition tool, `Ctrl` + click to select, `Shift` + drag to box-select; `Enter` / `Delete` executes |
| Draft | `Ctrl+Z` Undo · `Ctrl+Y` Redo · `Ctrl+Enter` Confirm Build |
| Time | `Space` Pause / Resume; `1` to `4` select speed; `P` peak slow-motion; `.` / `,` / `Shift+.` advance one month / three months / one year |
| Camera | Right-drag or hold `Alt` and left-drag · `Q` / `E` Rotate · `R` / `PageUp` Tilt up · `F` / `PageDown` Tilt down |
| Views | `Home` reset to north · `End` fit the whole map · `U` Underground · `K` Network Map |
| Layers / immersion | `Z` / `X` previous / next analysis layer · `G` grid · `Shift+G` snap to grid · `H` hide / show the interface |
| Shortcuts | `Ctrl+F` or `/` Search · `J` Development · `I` Statistics · `Ctrl+S` Save · `F10` Settings |
| Help / menu | `F1` Help; `Esc` pauses and opens the menu, or cancels / goes back in dialogs |

On touchscreens, use the toolbar's "Bend" and "Waypoint" buttons while drawing lines. Pinch to zoom, drag the compass to change the view, and tap it to reset.

## Copyright and license

**Copyright © 2026 VinsonFung. All rights reserved. Commercial use is strictly prohibited.**

City & Metro Pro is an unofficial, non-commercial mod of City & Metro by VinsonFung and is not an official release or endorsement by the original author. Non-commercial study, research, play, modification, and sharing are subject to [LICENSE.txt](./LICENSE.txt). Third-party code, data, and assets retain their own licenses. OpenStreetMap geographic data is provided under ODbL 1.0; see the [third-party notices](./THIRD_PARTY_NOTICES.txt).
