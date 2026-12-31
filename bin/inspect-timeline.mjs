#!/usr/bin/env node
import fs from "node:fs";

function parseCoordPair(raw) {
  if (!raw || typeof raw !== "string") return null;
  const s = raw.trim().replace(/^geo:/i, "");
  const parts = s.split(",").map((p) => parseFloat(p.replace(/°/g, "").trim()));
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  const [lat, lng] = parts;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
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
      if (seg.visit?.topCandidate?.placeLocation?.latLng) {
        stays++;
        const pt = parseCoordPair(seg.visit.topCandidate.placeLocation.latLng);
        if (pt) points.push({ ...pt, t: seg.startTime || null });
      }
      if (Array.isArray(seg.timelinePath) && seg.timelinePath.length) {
        moves++;
        for (const wp of seg.timelinePath) {
          const pt = parseCoordPair(wp.point);
          if (pt) points.push({ ...pt, t: wp.time || seg.startTime || null });
        }
      }
    }
  } else if (Array.isArray(data)) {
    format = "ios_location_history_array";
    for (const item of data) {
      if (item.visit?.topCandidate?.placeLocation) {
        stays++;
        const pt = parseCoordPair(item.visit.topCandidate.placeLocation);
        if (pt) points.push({ ...pt, t: item.startTime || null });
      }
      if (Array.isArray(item.timelinePath) && item.timelinePath.length) {
        moves++;
        for (const wp of item.timelinePath) {
          const pt = parseCoordPair(wp.point);
          if (pt) points.push({ ...pt, t: wp.time || item.startTime || null });
        }
      }
    }
  } else if (data && Array.isArray(data.timelineObjects)) {
    format = "legacy_semantic_timeline_objects";
    for (const obj of data.timelineObjects) {
      if (obj.placeVisit?.location) {
        stays++;
        const loc = obj.placeVisit.location;
        if (typeof loc.latitudeE7 === "number" && typeof loc.longitudeE7 === "number") {
          points.push({
            lat: loc.latitudeE7 / 1e7,
            lng: loc.longitudeE7 / 1e7,
            t: obj.placeVisit.duration?.startTimestamp || null,
          });
        }
      }
      if (obj.activitySegment) moves++;
    }
  } else if (data && Array.isArray(data.locations)) {
    format = "takeout_records_json";
    for (const loc of data.locations) {
      if (typeof loc.latitudeE7 === "number" && typeof loc.longitudeE7 === "number") {
        points.push({
          lat: loc.latitudeE7 / 1e7,
          lng: loc.longitudeE7 / 1e7,
          t: loc.timestamp || null,
        });
      }
    }
  }

  let totalKm = 0;
  for (let i = 1; i < points.length; i++) {
    totalKm += haversineKm(points[i - 1], points[i]);
  }
  const timestamps = points.map((p) => p.t).filter(Boolean).sort();
  return {
    format,
    stays,
    moves,
    validCoordinates: points.length,
    approxGreatCircleKm: Math.round(totalKm * 10) / 10,
    earliestTimestamp: timestamps[0] || null,
    latestTimestamp: timestamps[timestamps.length - 1] || null,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node bin/inspect-timeline.mjs <Timeline.json>");
    process.exit(1);
  }
  const raw = fs.readFileSync(file, "utf8");
  const summary = inspectTimelineJson(JSON.parse(raw));
  console.log(JSON.stringify(summary, null, 2));
}
