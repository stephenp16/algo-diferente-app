# ETL del Padrón Electoral

## Pre-requisitos

1. **PostgreSQL 16** corriendo, con la DB de `padron-api` migrada (`npm run migrate`).
2. **MySQL 8.x** local para restaurar el dump temporalmente. El dump original viene en formato `mysqldump`.
3. **mysql client** y **mysqldump** en el PATH (`mysql --version`).
4. Variables de entorno configuradas en `.env`:
   - `PADRON_DB_*` (Postgres destino)
   - `MYSQL_TMP_*` (MySQL temporal donde se restaura el dump)

## Tablas que se importan

Solo las relacionadas al **padrón JCE**:

- `padron_provinces`
- `padron_municipalities`
- `padron_colleges`
- `padron_citizens`

Las demás tablas del dump (`members`, `users`, `vote_count_*`, `domain_events*`, `images`, `jobs`,
`one_*`, `political_*`, `candidates`) **NO se migran** al padron-api. Pertenecen a Algo Diferente.

## Comandos

### Importación inicial (one-shot)

```bash
npm run etl:import -- /ruta/al/pedsystem_aws-2025_06_05_16_52_59-dump.sql
```

Pasos que ejecuta el script:
1. Calcula SHA-256 del archivo dump (queda como `source_hash`).
2. Crea DB temporal MySQL `pedsystem_tmp_etl`.
3. Restaura el dump (puede tardar varios minutos para 800MB).
4. Para cada tabla del padrón:
   - Lee filas en batches de 5,000.
   - Hace `INSERT ... ON CONFLICT (pk) DO UPDATE` en Postgres.
   - Stampa `imported_at` y `source_hash`.
5. Drop de la DB temporal MySQL.
6. Genera reporte en `padron-api/storage/etl-reports/import-<timestamp>.json` con conteos.

### Refresco incremental

```bash
npm run etl:refresh -- /ruta/al/nuevo-dump.sql
```

Igual que `import` pero además:
- Detecta filas que ya no existen en el dump nuevo y las marca con `deleted_at = now()`
  (soft delete, **nunca borra físicamente**).
- Es **idempotente**: correr el mismo dump dos veces no produce diff.

## Validación post-import

```bash
psql -U padron_user -d padron_electoral -c "SELECT COUNT(*) FROM padron_citizens;"
psql -U padron_user -d padron_electoral -c "SELECT COUNT(*) FROM padron_provinces;"
psql -U padron_user -d padron_electoral -c "SELECT COUNT(*) FROM padron_municipalities;"
psql -U padron_user -d padron_electoral -c "SELECT COUNT(*) FROM padron_colleges;"
```

Comparar con los conteos del MySQL temporal antes de hacer drop:
```bash
mysql -u root -p pedsystem_tmp_etl -e "SELECT COUNT(*) FROM padron_citizens;"
```

Los conteos deben coincidir exactamente.

## Reportes

Cada ejecución guarda un JSON en `padron-api/storage/etl-reports/`:

```json
{
  "started_at": "2026-04-06T15:00:00Z",
  "finished_at": "2026-04-06T15:42:31Z",
  "duration_ms": 2551000,
  "source_file": "pedsystem_aws-2025_06_05_16_52_59-dump.sql",
  "source_hash": "ab12cd...",
  "tables": {
    "padron_provinces": { "inserted": 32, "updated": 0, "soft_deleted": 0 },
    "padron_municipalities": { "inserted": 158, "updated": 0, "soft_deleted": 0 },
    "padron_colleges": { "inserted": 18234, "updated": 0, "soft_deleted": 0 },
    "padron_citizens": { "inserted": 7234567, "updated": 0, "soft_deleted": 0 }
  }
}
```
