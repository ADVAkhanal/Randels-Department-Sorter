# Randels Department Sorter

A small department task tracker for Randels.

## Run locally

```bash
npm start
```

The app runs on `http://localhost:3000` by default.

## Railway persistence

The server writes tracker data to `department-tracker-storage.json` inside the data directory.

On Railway, attach one persistent volume to the service and mount it at:

```text
/data
```

That matches the app default, so task data will survive redeploys and restarts. If you mount the volume somewhere else, set `DATA_DIR` to that mount path.

Local development stores data in `.data/` on Windows.
