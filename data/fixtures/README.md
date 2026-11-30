# Belgorod buildings fixture

Offline seed for hosted builds (`scripts/seed-buildings-fixture.ts`).

## Contents (verified)

- Format: gzip-compressed JSON `{ "buildings": [ ... ] }`
- Rows: **415** OSM building footprints (Belgorod bbox)
- Fields per row: `name`, `address`, `note`, `year`, `status`, `geometry`, `centroidLat`, `centroidLng`, `osmId`
- No scripts, HTML, credentials, or binary payloads — plain GeoJSON + metadata only
- Sample `osmId`: `way/102521702`

## Checksum

`sha256(belgorod-buildings.json.gz) = d89a25af25b35b30470a9cce43ce90038771f81ed92ba5d5764b34d754931088`

```bash
sha256sum data/fixtures/belgorod-buildings.json.gz
gunzip -c data/fixtures/belgorod-buildings.json.gz | python3 -c 'import json,sys; d=json.load(sys.stdin); print(len(d["buildings"]))'
```
