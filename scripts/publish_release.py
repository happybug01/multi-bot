#!/usr/bin/env python3
"""Upload tous les fichiers d'un dossier vers la GitHub Release de la version courante.
Usage: GH_TOKEN=... python3 scripts/publish_release.py /tmp/dl
- lit la version dans package.json, crée la release si besoin
- supprime les anciens assets de même nom, upload chaque fichier (API uploads.github.com)
- poste un commit status 'publish-release' avec le résultat (diagnostic lisible publiquement)
"""
import glob
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

REPO = "happybug01/multi-bot"
DL_DIR = sys.argv[1] if len(sys.argv) > 1 else "/tmp/dl"
TOKEN = os.environ["GH_TOKEN"]

BASE = f"https://api.github.com/repos/{REPO}"
UPBASE = f"https://uploads.github.com/repos/{REPO}"


def api(method, url, data=None, ctype=None):
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + TOKEN)
    req.add_header("Accept", "application/vnd.github+json")
    if ctype:
        req.add_header("Content-Type", ctype)
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or "{}")
        except Exception:
            return e.code, {"error": str(e)}


def main():
    version = re.search(r'"version":\s*"([^"]+)"', open("package.json").read()).group(1)
    tag = "v" + version
    print("version:", version, "tag:", tag)

    st, rel = api("GET", f"{BASE}/releases/tags/{tag}")
    if st == 404:
        st, rel = api(
            "POST",
            f"{BASE}/releases",
            json.dumps({"tag_name": tag, "name": tag, "body": f"MultiBot {tag} — toutes plateformes"}).encode(),
            "application/json",
        )
    rid = rel.get("id")
    print("release id:", rid, "(HTTP", st, ")")
    if not rid:
        post_status(f"release introuvable HTTP {st}")
        return 1

    files = sorted(f for f in glob.glob(DL_DIR + "/**/*", recursive=True) if os.path.isfile(f))
    print(len(files), "fichiers à uploader")
    errors = []
    for f in files:
        name = os.path.basename(f)
        st, assets = api("GET", f"{BASE}/releases/{rid}/assets?per_page=100")
        for a in assets if isinstance(assets, list) else []:
            if a.get("name") == name:
                api("DELETE", f"{BASE}/releases/assets/{a['id']}")
        with open(f, "rb") as fh:
            data = fh.read()
        st, resp = api(
            "POST",
            f"{UPBASE}/releases/{rid}/assets?name={urllib.parse.quote(name)}",
            data,
            "application/octet-stream",
        )
        ok = st in (200, 201) and "browser_download_url" in resp
        print(("OK  " if ok else "FAIL"), name, "" if ok else f"HTTP {st} {str(resp)[:150]}")
        if not ok:
            errors.append(f"{name}: HTTP {st} {str(resp)[:100]}")

    desc = (f"OK {len(files)} fichiers" if not errors else "ECHECS: " + " ; ".join(errors))[:220]
    post_status(desc, success=not errors)
    print("résultat:", desc)
    return 0 if not errors else 1


def post_status(desc, success=True):
    sha = os.environ.get("GITHUB_SHA", "")
    if not sha:
        return
    api(
        "POST",
        f"{BASE}/commits/{sha}/statuses",
        json.dumps(
            {
                "state": "success" if success else "failure",
                "context": "publish-release",
                "description": desc,
            }
        ).encode(),
        "application/json",
    )


if __name__ == "__main__":
    sys.exit(main())
