# Neon → VPS PostgreSQL migration report

**Status: verified complete (no live cutover)**

| Item | Value |
|------|--------|
| Source | Neon PostgreSQL **18.7** (left unchanged) |
| Destination | VPS Docker `postgres:17-bookworm` → database `aroracars_db` |
| App role | `aroracars_app` (table owner after restore) |
| Method | `pg_dump` (public schema) on VPS via `postgres:18` client → restore with `psql` as `platform_admin` → ownership to app role |
| Total rows | **362 = 362** |
| Foreign keys | **16 = 16** |
| Primary keys | **17 = 17** |
| Sequences | Reset to `max(id)` (empty tables → 1) |
| Neon modified | **No** |
| DNS / live site switched | **No** |

## Table counts

| Table | Neon | VPS | Match |
|---|---:|---:|---|
| BlogCategory | 1 | 1 | true |
| BlogPost | 20 | 20 | true |
| BlogPostTag | 0 | 0 | true |
| BlogTag | 0 | 0 | true |
| Booking | 2 | 2 | true |
| Location | 12 | 12 | true |
| LocationService | 0 | 0 | true |
| MediaAsset | 0 | 0 | true |
| PageOverride | 0 | 0 | true |
| Redirect | 0 | 0 | true |
| Route | 0 | 0 | true |
| SeasonalPrice | 0 | 0 | true |
| SeoPage | 171 | 171 | true |
| Service | 9 | 9 | true |
| SiteSetting | 6 | 6 | true |
| Vehicle | 141 | 141 | true |
| VehicleLocation | 0 | 0 | true |

## Sequences (destination)

- BlogCategory_id_seq=1
- BlogPost_id_seq=20
- BlogTag_id_seq=1
- Booking_id_seq=2
- LocationService_id_seq=1
- Location_id_seq=12
- MediaAsset_id_seq=1
- Redirect_id_seq=1
- Route_id_seq=1
- SeasonalPrice_id_seq=1
- SeoPage_id_seq=171
- Service_id_seq=9
- VehicleLocation_id_seq=1
- Vehicle_id_seq=141

## App connection (on VPS / `app_net` only)

Use hostname `postgres` from containers on `app_net`:

`postgresql://aroracars_app:***@postgres:5432/aroracars_db`

Port **5432 is not published** on the host — restore/verify were done via `docker exec` / `app_net`.

## Not done (by request)

- No `prisma db push` / migrations / seed against Neon
- No production DNS change
- No live website database cutover

Credentials intentionally omitted from this report.
