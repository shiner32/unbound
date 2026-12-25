"""Run once on your own computer to let the site read your Strava rides. Edit to Commit & Push to GitHub, then delete this file. It will not be used again."""

import getpass
import http.server
import json
import os
import secrets
import ssl
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

PORT = 8721
SCOPE = "activity:read_all"  # read only; includes rides set to "Only You"


def ssl_context():
    context = ssl.create_default_context()
    if not context.cert_store_stats()["x509_ca"] and os.path.exists("/etc/ssl/cert.pem"):
        context.load_verify_locations("/etc/ssl/cert.pem")  # python.org builds on Mac
    return context


def wait_for_strava(state):
    result = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            query = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query))
            ok = query.get("state") == state
            if ok:
                result.update(query)
            self.send_response(200 if ok else 404)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(b"Done. Go back to the terminal." if ok else b"Not found")

        def log_message(self, *args):
            pass

    with http.server.HTTPServer(("127.0.0.1", PORT), Handler) as server:
        while not result:
            server.handle_request()
    return result


def main():
    client_id = input("Client ID: ").strip()
    client_secret = getpass.getpass("Client Secret (stays hidden as you paste): ").strip()
    state = secrets.token_urlsafe(16)
    url = "https://www.strava.com/oauth/authorize?" + urllib.parse.urlencode({
        "client_id": client_id, "response_type": "code", "scope": SCOPE, "state": state,
        "redirect_uri": f"http://localhost:{PORT}/", "approval_prompt": "force",
    })
    print("Opening Strava. Click Authorize there. If nothing opens, visit:\n" + url)
    webbrowser.open(url)
    reply = wait_for_strava(state)
    if "code" not in reply:
        sys.exit("Strava access was not approved. Run this again to retry.")
    if SCOPE not in reply.get("scope", "").split(","):
        sys.exit("Please run this again and leave every box ticked on the Strava page.")
    body = urllib.parse.urlencode({
        "client_id": client_id, "client_secret": client_secret,
        "code": reply["code"], "grant_type": "authorization_code",
    }).encode()
    try:
        with urllib.request.urlopen("https://www.strava.com/oauth/token", body, timeout=30, context=ssl_context()) as r:
            token = json.load(r)["refresh_token"]
    except urllib.error.HTTPError:
        sys.exit("Strava didn't accept that. Check the Client ID and Client Secret, then try again.")
    try:
        subprocess.run(["pbcopy"], input=token.encode(), check=True)
        print("\nConnected. Your refresh token is on the clipboard: paste it into the\n"
              "STRAVA_REFRESH_TOKEN secret on GitHub. Treat it like a password.")
    except (OSError, subprocess.CalledProcessError):
        print("\nConnected. Save this as STRAVA_REFRESH_TOKEN on GitHub, and keep it private:\n" + token)


if __name__ == "__main__":
    main()
