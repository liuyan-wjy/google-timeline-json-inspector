# Google Timeline JSON Inspector

Zero-dependency local Node.js / ES module utility and format specification guide for inspecting **on-device Google Maps Timeline JSON exports** without uploading location history anywhere.

Looking to turn your exported JSON file (or a list of cities) directly into a shareable **1080p vertical MP4 travel map animation video** inside your browser with zero uploads and no watermark? Use **[Timeline Visualizer](https://maptimelinevisualizer.com/)**, or follow the **[How to Export Google Maps Timeline (Android & iPhone Guide)](https://maptimelinevisualizer.com/how-to-export-google-timeline)**.

---

## Why 4 Different Schemas Exist

After Google migrated Timeline (Location History) storage from cloud servers (`maps.google.com/timeline`) to individual phones, exported JSON files split into four distinct schemas depending on the OS and export era:

| Schema ID | Typical Filename | Top-Level JSON Shape | Coordinate Format |
| :--- | :--- | :--- | :--- |
| `android_semantic_segments` | `Timeline.json` | `{ "semanticSegments": [...] }` | `"38.7223°, -9.1393°"` |
| `ios_location_history_array` | `location-history.json` | `[ { "visit": ... }, { "timelinePath": ... } ]` | `"geo:38.7223,-9.1393"` or `"38.7223°, -9.1393°"` |
| `legacy_semantic_timeline_objects` | `2024_JANUARY.json` | `{ "timelineObjects": [...] }` | `latitudeE7` / `longitudeE7` integers (`÷ 1e7`) |
| `takeout_records_json` | `Records.json` | `{ "locations": [...] }` | `latitudeE7` / `longitudeE7` integers (`÷ 1e7`) |

The iPhone row is based on publicly described samples and has not been checked against every app version. If your file looks different, please open an issue with the field names only, never your real coordinates.

---

## Quick Start (100% Offline, No `npm install` Needed)

```bash
node bin/inspect-timeline.mjs fixtures/synthetic-android-timeline.json
```

Output (summary counts only — never prints street addresses or raw coordinates):

```json
{
  "format": "android_semantic_segments",
  "stays": 2,
  "moves": 1,
  "validCoordinates": 4,
  "approxGreatCircleKm": 1555.3,
  "earliestTimestamp": "2026-06-10T09:00:00.000+01:00",
  "latestTimestamp": "2026-06-15T10:00:00.000+02:00"
}
```

---

## Exporting Your File From Android or iPhone

- **Android**: Open **Settings → Location → Location services → Timeline → Export Timeline data** (`Timeline.json`).
- **iPhone / iPad**: Open **Google Maps → Profile picture → Settings → Location & Privacy (or Personal content) → Export Timeline data → Save to Files** (`location-history.json`).
- Step-by-step guide & troubleshooting: **[How to Export Google Timeline](https://maptimelinevisualizer.com/how-to-export-google-timeline)**.

## Browser-Local Video Rendering

If you want an animated travel map video for TikTok, Instagram Reels, YouTube Shorts, or personal travel recaps without sending location coordinates to a server:

- **[Timeline Visualizer](https://maptimelinevisualizer.com/)** parses all four JSON schemas in a local Web Worker, hides your inferred 5 km home area from overnight stays, snaps stops to nearest city centers (GeoNames CC BY 4.0), and encodes a watermark-free 1080p 30fps 9:16 MP4 locally via WebCodecs.
- See **[Timeline Visualizer Pro](https://maptimelinevisualizer.com/pro)** for optional multi-aspect (`9:16`, `1:1`, `16:9`), 6 map styles, and hardware-checked 4K 60fps local exports.

## License

MIT. Independent open-source utility; not affiliated with Google. All included test fixtures in `fixtures/` are 100% synthetic.
