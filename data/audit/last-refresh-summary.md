## Weekly Clearance Data Refresh Summary
**Executed at**: 2026-12-07T18:02:15.288Z
**Agency Source Snapshot**: 2026-12-07
**Per-state layer refresh**: NY data updated Dec 7 · CT updated Dec 7 · NJ updated Dec 7

### Overview
- **Total Posted Records**: 1942 (0 net)
- **Unique Structures**: 1922 (0 net)
- **New Structures Added**: 0
- **Structures Removed**: 0
- **Heights Changed**: 3

### Source refresh status
- **Refreshed this run**: `ny-nysdot`, `ny-nysdot-load`, `ct-ctdot-clearances`, `nj-njdot-truck`, `ct-ctdot-corridors`, `nj-corridors`, `ny-hv-parkways`
- **Skipped (kept last good data)**:
- **NYC legacy low-bridge KML** (`ny-nyc-kml`): 403 downloading NYC low-bridge KML
- **OpenStreetMap NJ maxheight (Overpass)** (`nj-osm-maxheight`): Unexpected token '<', "<?xml vers"... is not valid JSON
- **NYC Open Data layers** (`ny-nyc-layers`): Command failed: npx tsx scripts/build-awareness.ts

### ⚠️ Height Changes (3)
- **908G908G03011026** (`nysdot-1077560-under`): 12′9″ (153″) → **12′8″ (152″)**
- **907GX** (`nysdot-3348970-under`): 12′2″ (146″) → **12′0″ (144″)**
- **HUNTS LANE** (`nysdot-5500919-under`): 11′10″ (142″) → **11′8″ (140″)**

### Safety Verification Checks
- [x] Structure count drop < 2% threshold verified
- [x] Critical parkway corridors verified
- [x] Regression test suite passed (`npm test`)
- [x] TypeScript typecheck passed (`npm run typecheck`)
