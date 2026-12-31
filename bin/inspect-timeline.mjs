#!/usr/bin/env node
import fs from "node:fs";
import { pathToFileURL } from "node:url";

function parseCoordPair(raw) {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim().replace(/^geo:/i, "");
  const parts = s.split(",").map((p) => parseFloat(p.replace(/°/g, "").trim()));
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  const [lat, lng] = parts;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

function parseE7(latE7, lngE7) {
  if (typeof latE7 !== "number" || typeof lngE7 !== "number") return null;
  const lat = latE7 / 1e7;
  const lng = lngE7 / 1e7;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** Milliseconds of an ISO string or of an older "timestampMs" value; null when unreadable. */
function timeMs(t) {
  if (typeof t !== "string" && typeof t !== "number") return null;
  const ms = /^\d+$/.test(String(t)) ? Number(t) : Date.parse(t);
  return Number.isFinite(ms) ? ms : null;
}

/** Older exports store epoch milliseconds: print those as ISO too. */
function showTime(t) {
  return /^\d+$/.test(String(t)) ? new Date(Number(t)).toISOString() : t;
}

function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function inspectTimelineJson(data) {
  const points = [];
  let format = "unknown";
  let stays = 0;
  let moves = 0;

  if (data && !Array.isArray(data) && Array.isArray(data.semanticSegments)) {
    format = "android_semantic_segments";
    for (const seg of data.semanticSegments) {
      if (seg?.visit?.topCandidate?.placeLocation?.latLng) {
        stays++;
        const pt = parseCoordPair(seg.visit.topCandidate.placeLocation.latLng);
        if (pt) points.push({ ...pt, t: seg.startTime || null });
      }
      if (Array.isArray(seg?.timelinePath) && seg.timelinePath.length) {
        moves++;
        for (const wp of seg.timelinePath) {
          const pt = parseCoordPair(wp?.point);
          if (pt) points.push({ ...pt, t: wp.time || seg.startTime || null });
        }
      }
    }
  } else if (Array.isArray(data) && data.some((x) => x?.visit || x?.activity || x?.timelinePath)) {
    format = "ios_location_history_array";
    for (const item of data) {
      if (item?.visit?.topCandidate?.placeLocation) {
        stays++;
        const pt = parseCoordPair(item.visit.topCandidate.placeLocation);
        if (pt) points.push({ ...pt, t: item.startTime || null });
      }
      if (Array.isArray(item?.timelinePath) && item.timelinePath.length) {
        moves++;
        for (const wp of item.timelinePath) {
          const pt = parseCoordPair(wp?.point);
          if (pt) points.push({ ...pt, t: wp.time || item.startTime || null });
        }
      }
    }
  } else if (data && Array.isArray(data.timelineObjects)) {
    format = "legacy_semantic_timeline_objects";
    for (const obj of data.timelineObjects) {
      if (obj?.placeVisit?.location) {
        stays++;
        const loc = obj.placeVisit.location;
        const pt = parseE7(loc.latitudeE7, loc.longitudeE7);
        const d = obj.placeVisit.duration;
        if (pt) points.push({ ...pt, t: d?.startTimestamp || d?.startTimestampMs || null });
      }
      if (obj?.activitySegment) moves++;
    }
  } else if (data && Array.isArray(data.locations)) {
    format = "takeout_records_json";
    for (const loc of data.locations) {
      const pt = parseE7(loc?.latitudeE7, loc?.longitudeE7);
      if (pt) points.push({ ...pt, t: loc.timestamp || loc.timestampMs || null });
    }
  }

  let totalKm = 0;
  for (let i = 1; i < points.length; i++) {
    totalKm += haversineKm(points[i - 1], points[i]);
  }
  // Compare real moments: strings with different UTC offsets do not sort correctly as text.
  let first = null;
  let last = null;
  for (const { t } of points) {
    const ms = timeMs(t);
    if (ms === null) continue;
    if (!first || ms < first.ms) first = { ms, t };
    if (!last || ms > last.ms) last = { ms, t };
  }
  return {
    format,
    stays,
    moves,
    validCoordinates: points.length,
    approxGreatCircleKm: Math.round(totalKm * 10) / 10,
    earliestTimestamp: first && showTime(first.t),
    latestTimestamp: last && showTime(last.t),
  };
}

// realpath: npm starts the command through a symlink.
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node bin/inspect-timeline.mjs <Timeline.json>");
    process.exit(1);
  }
  try {
    const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    console.log(JSON.stringify(inspectTimelineJson(JSON.parse(raw)), null, 2));
  } catch (err) {
    // A JSON error message can quote the file, so it is not printed.
    console.error(err instanceof SyntaxError ? "This file is not valid JSON." : `Could not read the file: ${err.code ?? err.message}`);
    process.exit(1);
  }
}
