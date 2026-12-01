# Belgorod buildings fixture

Offline seed for hosted builds (`scripts/seed-buildings-fixture.ts`).

## Contents (verified)

- Format: **plain UTF-8 JSON** `{ "buildings": [ ... ] }` (human- and review-readable; not gzip)
- File: `belgorod-buildings.json`
- Rows: **415** OSM building footprints inside the Belgorod map bbox
- Fields per row: `name`, `address`, `note`, `year`, `status`, `geometry` (GeoJSON Polygon), `centroidLat`, `centroidLng`, `osmId`
- Almost all `name` / `address` / `note` are `null` — footprints only; no personal data, scripts, HTML, credentials, or binary payloads
- Sample `osmId`: `way/102521702`

## Inspect locally

```bash
python3 -c 'import json; d=json.load(open("data/fixtures/belgorod-buildings.json")); print(len(d["buildings"]), d["buildings"][0]["osmId"])'
```

## Checksum

`sha256(belgorod-buildings.json) = ed07dba99196757dd348827632a1f4e0b5cefc8978d778ea8e697d1534dfcb04`

```bash
sha256sum data/fixtures/belgorod-buildings.json
```
