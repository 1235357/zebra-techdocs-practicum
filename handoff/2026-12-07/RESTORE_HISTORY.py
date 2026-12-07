"""Restore deduplicated project history from verified GitHub handoff split files."""
import argparse, hashlib, io, json, zipfile
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument("manifest_or_zip");p.add_argument("destination");a=p.parse_args()
source=Path(a.manifest_or_zip).resolve();dest=Path(a.destination).resolve()
if dest.exists():raise SystemExit("Destination already exists; use a fresh, short Windows path.")
sha=lambda b:hashlib.sha256(b).hexdigest()
if source.suffix.lower()==".json":
 m=json.loads(source.read_text());chunks=[]
 for part in m["parts"]:
  name=part["name"]
  if Path(name).name!=name:raise ValueError("Unsafe part name")
  b=(source.parent/name).read_bytes()
  if len(b)!=part["bytes"] or sha(b)!=part["sha256"]:raise ValueError("Bad split part: "+name)
  chunks.append(b)
 raw=b"".join(chunks)
 if len(raw)!=m["archiveBytes"] or sha(raw)!=m["archiveSHA256"]:raise ValueError("Archive hash mismatch")
 archive=io.BytesIO(raw)
else:archive=source
with zipfile.ZipFile(archive) as z:
 m=json.loads(z.read("MANIFEST.json"));rows=m["files"];names=set()
 for row in rows:
  path=Path(row["path"])
  if path.is_absolute() or ".." in path.parts or row["path"].casefold() in names:raise ValueError("Unsafe or duplicate path")
  names.add(row["path"].casefold())
 hashes={row["sha256"] for row in rows}
 assert len(rows)==m["fileCount"] and len(hashes)==m["uniqueCount"]
 for h in hashes:
  b=z.read("objects/"+h)
  if sha(b)!=h:raise ValueError("Object hash mismatch")
 dest.mkdir(parents=True)
 for row in rows:
  b=z.read("objects/"+row["sha256"]);assert len(b)==row["bytes"]
  out=dest/row["path"];out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(b)
print(f"Restored {len(rows)} original paths from {len(hashes)} unique verified objects.")
