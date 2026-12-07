"""Restore verified project archive to a fresh directory; no network or execution."""
from pathlib import Path
import argparse, base64, hashlib, io, json, tarfile

parser=argparse.ArgumentParser()
parser.add_argument("destination")
args=parser.parse_args()
here=Path(__file__).resolve().parent
dest=Path(args.destination).resolve()
if dest.exists():
    raise SystemExit("Destination must not already exist.")
sha=lambda b:hashlib.sha256(b).hexdigest()
m=json.loads((here/"ARCHIVE_MANIFEST.json").read_text())
chunks=[]
for part in m["parts"]:
    src=here/"archive"/part["name"]
    b=src.read_bytes()
    assert len(b)==part["chars"] and sha(b)==part["sha256"],part["name"]
    chunks.append(b)
raw=base64.b64decode(b"".join(chunks),validate=True)
assert len(raw)==m["archiveBytes"] and sha(raw)==m["archiveSHA256"]
with tarfile.open(fileobj=io.BytesIO(raw),mode="r:xz") as archive:
    entries=archive.getmembers()
    assert all(e.isfile() and not Path(e.name).is_absolute() and ".." not in Path(e.name).parts for e in entries)
    assert len({e.name for e in entries})==len(entries)
    manifest=json.load(archive.extractfile("FILE_MANIFEST.json"))
    assert len(manifest)==m["fileCount"]
    expected={r["path"]:r for r in manifest}
    assert set(e.name for e in entries)==set(expected)|{"FILE_MANIFEST.json","HANDOFF.md"}
    for e in entries:
        if e.name in expected:
            b=archive.extractfile(e).read()
            r=expected[e.name]; assert len(b)==r["bytes"] and sha(b)==r["sha256"],e.name
    dest.mkdir(parents=True)
    for e in entries:
        out=dest/e.name;out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(archive.extractfile(e).read())
print(f"Verified and restored {len(manifest)} original files to {dest}.")
