import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inspectTimelineJson } from "../bin/inspect-timeline.mjs";

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const cli = path("bin/inspect-timeline.mjs");
const fixture = path("fixtures/synthetic-android-timeline.json");

test("README shows the real output, also when started through a symlink", () => {
  const link = join(mkdtempSync(join(tmpdir(), "inspect-")), "inspect-timeline");
  symlinkSync(cli, link);
  const out = JSON.parse(execFileSync(process.execPath, [link, fixture], { encoding: "utf8" }));
  const shown = readFileSync(path("README.md"), "utf8").match(/```json\n([\s\S]*?)```/)[1];
  assert.deepEqual(out, JSON.parse(shown));
});

test("compares timestamps as moments, not as text", () => {
  const visit = (startTime) => ({ startTime, visit: { topCandidate: { placeLocation: "geo:1,2" } } });
  const r = inspectTimelineJson([visit("2026-01-01T01:00:00+09:00"), visit("2025-12-31T20:00:00Z")]);
  assert.equal(r.format, "ios_location_history_array");
  assert.equal(r.earliestTimestamp, "2026-01-01T01:00:00+09:00");
});

test("reads older millisecond timestamps and skips impossible coordinates", () => {
  const r = inspectTimelineJson({
    locations: [
      { latitudeE7: 387223000, longitudeE7: -91393000, timestampMs: "1577836800000" },
      { latitudeE7: 4294967296, longitudeE7: 0, timestampMs: "1577836800000" },
      null,
    ],
  });
  assert.equal(r.validCoordinates, 1);
  assert.equal(r.earliestTimestamp, "2020-01-01T00:00:00.000Z");
});

test("does not call every array an iPhone export, and survives empty entries", () => {
  assert.equal(inspectTimelineJson([{ a: 1 }, null]).format, "unknown");
  assert.equal(inspectTimelineJson({ semanticSegments: [null, {}] }).stays, 0);
  assert.equal(inspectTimelineJson({ timelineObjects: [null, { placeVisit: { location: {} } }] }).stays, 1);
});

test("never quotes the file when it is not valid JSON", () => {
  const f = join(mkdtempSync(join(tmpdir(), "inspect-")), "bad.json");
  writeFileSync(f, "secret 38.7223");
  const r = spawnSync(process.execPath, [cli, f], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stderr, /secret|38\.7/);
});
