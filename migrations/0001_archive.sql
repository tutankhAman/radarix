-- Each pending correction claims its parent before upstream work starts.
CREATE TABLE requests (
  request_id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  parent_run_id TEXT UNIQUE,
  item_id TEXT,
  amendment TEXT,
  FOREIGN KEY (parent_run_id, item_id) REFERENCES review_items(run_id, item_id),
  CHECK (
    (parent_run_id IS NULL AND item_id IS NULL AND amendment IS NULL)
    OR
    (parent_run_id IS NOT NULL AND item_id IS NOT NULL AND amendment IS NOT NULL
      AND json_extract(amendment, '$.revision') IS 0)
  )
);

CREATE TABLE runs (
  run_id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests(request_id),
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE review_items (
  run_id TEXT NOT NULL REFERENCES runs(run_id),
  item_id TEXT NOT NULL,
  PRIMARY KEY (run_id, item_id)
);

-- Only committed children count as amendments. Each child's own queue starts at revision zero.
CREATE VIEW review_revisions AS
SELECT q.parent_run_id, q.item_id, r.run_id AS child_run_id, q.request_id,
       json_extract(q.amendment, '$.revision') + 1 AS revision,
       json_extract(q.amendment, '$.field') AS field,
       json_extract(q.amendment, '$.value') AS value,
       json_extract(q.amendment, '$.evidence') AS evidence,
       json_extract(q.amendment, '$.actor') AS actor, r.saved_at
FROM requests AS q JOIN runs AS r USING(request_id)
WHERE q.parent_run_id IS NOT NULL;
