# Bluebell Bakehouse — Backup and Restore Guide

## 1. MongoDB Atlas Backups
- **Cluster:** `BluebellBakehouse` (ensure automated continuous/daily snapshots are enabled in MongoDB Atlas for Production before launch).
- **Pre-Release Backup Gate:** Before any production deployment, schema change, or data migration, take an on-demand Atlas snapshot (or `mongodump --uri="..." --archive=backup-YYYYMMDD.gz --gzip` to secure encrypted storage).
- **Critical Collections:** `orders`, `products`, `inventorymovements`, `users`, `admins`, `customcakerequests`, `settings`, `notificationoutboxes`, `whatsappconsents`, `customermetrics`.

## 2. Restore Procedure
1. Put storefront in maintenance mode via `/admin/settings` (`onlineOrdersEnabled: false`) or pause Render backend traffic to prevent split-brain writes during restore.
2. Restore the verified Atlas snapshot to a staging cluster first to confirm collection counts and order/inventory integrity.
3. For production recovery, restore from the verified Atlas Cloud Backup snapshot (or `mongorestore --nsInclude=... --archive=... --gzip` into a clean target) and verify `/health`, `/api/products`, and recent `Order` / `InventoryMovement` records.

## 3. Media & Configuration Backups
- Product and custom-cake images are stored in Cloudinary; retain Cloudinary account credentials and media backups separately.
- Export Vercel and Render environment variable names/values into a secure password manager/vault (never commit `.env` files to Git).
