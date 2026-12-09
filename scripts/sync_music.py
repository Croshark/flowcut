#!/usr/bin/env python3
"""Mirror FLOWCUT's curated CC0 audio catalog into music/tracks/.
Only downloads raw.githubusercontent.com paths from the three explicitly reviewed repos.
Run by GitHub Actions; no API secrets or external dependencies needed.
"""
import json
import pathlib
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
CATALOG = json.loads((ROOT / "music/catalog.json").read_text(encoding="utf-8"))
APPROVED = {
    "kmilo93sd/agent-video-editor",
    "MRsagi/dj-drosophila",
    "7etsuo/anvil",
}
def download(track):
    repo = track["sourceRepo"]
    src = track["sourcePath"]
    if repo not in APPROVED or ".." in src or src.startswith("/"):
        raise ValueError(f"Unapproved source {repo}/{src}")
    dest = (ROOT / track["path"]).resolve()
    if not dest.is_relative_to(ROOT / "music" / "tracks"):
        raise ValueError(f"Unsafe destination {dest}")
    if dest.exists() and dest.stat().st_size > 1024:
        print("EXISTS", dest.name, dest.stat().st_size, flush=True)
        return
    url = f"https://raw.githubusercontent.com/{repo}/main/{urllib.parse.quote(src, safe='/')}"
    req = urllib.request.Request(url, headers={"User-Agent":"FLOWCUT-CC0-Library/0.3"})
    last_error = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as response:
                data = response.read(36 * 1024 * 1024)
            if not (1024 < len(data) < 35 * 1024 * 1024):
                raise ValueError("Invalid MP3 file size")
            if not (data.startswith(b"ID3") or (data[0] == 255 and data[1] & 224 == 224)):
                raise ValueError("Not an MP3")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            print("DOWNLOADED", dest.name, len(data), flush=True)
            return
        except Exception as exc:
            last_error = exc
            print(f"RETRY {dest.name} #{attempt+1}: {exc}", flush=True)
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"Failed {dest.name}: {last_error}")

assert len(CATALOG["tracks"]) == 30
errors = []
for track in CATALOG["tracks"]:
    try:
        download(track)
    except Exception as exc:
        errors.append(str(exc))
if errors:
    raise RuntimeError("Unable to download " + str(len(errors)) + " tracks: " + "; ".join(errors))
print("All 30 CC0 tracks available as local MP3 files", flush=True)
