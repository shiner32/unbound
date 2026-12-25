"""Add up cycling miles from Strava and save the totals to site/data/miles.json.

Runs in GitHub Actions. Only overall and daily totals are published: no routes, start times or locations.
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

START = "2026-12-15"  # first day that counts, in your local time
SPORTS = {"Ride", "GravelRide", "MountainBikeRide", "VirtualRide"}  # VirtualRide = Zwift etc.
METERS_PER_MILE = 1609.344

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "site/data/miles.json"
# Strava can replace the refresh token at any sync and cancel the old one. The newest is
# kept here, encrypted with the client secret, so it is safe in a public repository.
TOKEN = ROOT / ".github/strava-token.enc"


def openssl(args, data):
    return subprocess.run(
        ["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-a", *args, "-pass", "env:STRAVA_CLIENT_SECRET"],
        input=data, capture_output=True, check=True,
    ).stdout


def saved_token():
    if not TOKEN.exists():
        return None
    try:
        return openssl(["-d"], TOKEN.read_bytes()).decode().strip()
    except (subprocess.CalledProcessError, UnicodeDecodeError):
        return None  # client secret was changed; fall back to the GitHub secret


def access_token():
    current = saved_token()
    for candidate in dict.fromkeys([current, os.environ["STRAVA_REFRESH_TOKEN"].strip()]):
        if not candidate:
            continue
        body = urllib.parse.urlencode({
            "client_id": os.environ["STRAVA_CLIENT_ID"].strip(),
            "client_secret": os.environ["STRAVA_CLIENT_SECRET"].strip(),
            "grant_type": "refresh_token",
            "refresh_token": candidate,
        }).encode()
        try:
            with urllib.request.urlopen("https://www.strava.com/oauth/token", body, timeout=30) as r:
                reply = json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (400, 401):
                continue
            raise
        if reply["refresh_token"] != current:
            TOKEN.write_bytes(openssl(["-salt"], reply["refresh_token"].encode()))
        return reply["access_token"]
    sys.exit("Strava rejected the login. Run scripts/connect_strava.py again and update the GitHub secrets.")


def fetch_activities(token):
    # Ask from a day early, then filter by local date, so time zones can't drop a ride.
    after = datetime.fromisoformat(START).replace(tzinfo=timezone.utc) - timedelta(days=1)
    page, found = 1, []
    while True:
        query = urllib.parse.urlencode({"after": int(after.timestamp()), "page": page, "per_page": 200})
        request = urllib.request.Request(
            f"https://www.strava.com/api/v3/athlete/activities?{query}",
            headers={"Authorization": f"Bearer {token}"},
        )
        with urllib.request.urlopen(request, timeout=30) as r:
            batch = json.load(r)
        if not batch:
            return found
        found += batch
        page += 1


def daily(rides):
    """One entry per day ridden, newest first."""
    days = {}
    for a in rides:
        days.setdefault(a["start_date_local"][:10], []).append(a)
    result = []
    for date, group in sorted(days.items(), reverse=True):
        miles = sum(a["distance"] for a in group) / METERS_PER_MILE
        seconds = sum(a["moving_time"] for a in group)
        # Longer rides count for more. Rides without power are left out of the average.
        powered = [a for a in group if a.get("average_watts") and a["moving_time"]]
        powered_seconds = sum(a["moving_time"] for a in powered)
        result.append({
            "date": date,
            "rides": len(group),
            "miles": round(miles, 1),
            "seconds": seconds,
            "mph": round(miles / (seconds / 3600), 1) if seconds else None,
            "watts": round(sum(a["average_watts"] * a["moving_time"] for a in powered) / powered_seconds)
                     if powered else None,
            # Strava estimates power when a ride has no power meter
            "watts_estimated": any(not a.get("device_watts") for a in powered),
        })
    return result


def summarize(activities):
    rides = [a for a in activities
             if a["sport_type"] in SPORTS and a["start_date_local"][:10] >= START]
    miles = [a["distance"] / METERS_PER_MILE for a in rides]
    return {
        "since": START,
        "miles": round(sum(miles), 1),
        "rides": len(rides),
        "longest_miles": round(max(miles, default=0), 1),
        "days": daily(rides),
    }


def save(totals, now):
    old = json.loads(DATA.read_text()) if DATA.exists() else {}
    same = old.get("source") == "strava" and all(old.get(k) == v for k, v in totals.items())
    if same and old["updated"][:10] == now[:10]:
        return  # nothing new today, so no extra commit
    DATA.write_text(json.dumps({**totals, "updated": now, "source": "strava"}, indent=2) + "\n")


def main():
    names = ("STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET", "STRAVA_REFRESH_TOKEN")
    missing = [n for n in names if not os.environ.get(n)]
    if len(missing) == len(names):
        print("::notice::Strava isn't connected yet, so the miles were left alone. See README.md.")
        return
    if missing:
        sys.exit(f"Missing GitHub secrets: {', '.join(missing)}")
    totals = summarize(fetch_activities(access_token()))
    save(totals, datetime.now(timezone.utc).isoformat(timespec="seconds"))
    print(f"{totals['miles']} miles over {totals['rides']} rides")


if __name__ == "__main__":
    main()
