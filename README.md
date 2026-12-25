# Jacob rides UNBOUND

A free GitHub Pages site. GitHub checks Strava about every 3 hours, adds up your cycling miles since December 15, 2026, and republishes the page.

## 1. Put it on GitHub

1. Create a **public** repository named `unbound` at https://github.com/new. Don't add a README.
2. In the new repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. In a terminal in this folder, run these, with your GitHub username in place of `YOUR-USERNAME`:

   ```bash
   git init -b main
   git add .
   git commit -m "Build UNBOUND fundraising site"
   git remote add origin https://github.com/YOUR-USERNAME/unbound.git
   git push -u origin main
   ```

After a minute or two the site is live at `https://YOUR-USERNAME.github.io/unbound/`. The **Actions** tab shows progress.

Commits show the name and email set in git. To keep your email off a public repository, use the private address from https://github.com/settings/emails.

## 2. Connect Strava

Strava requires a **paid subscription** to create an API app. Without one, use "Updating miles by hand" below.

1. Create an app at https://www.strava.com/settings/api. Use your site's address as the website and `localhost` as the **Authorization Callback Domain**.
2. In a terminal in this folder, run `python3 scripts/connect_strava.py`. Paste the Client ID and Client Secret from that page, then click **Authorize**. Your refresh token is copied to the clipboard.
3. On GitHub, open **Settings > Secrets and variables > Actions** and add three repository secrets:
   - `STRAVA_REFRESH_TOKEN` (paste this first, while it's on the clipboard)
   - `STRAVA_CLIENT_ID`
   - `STRAVA_CLIENT_SECRET`
4. Open **Actions > Sync Strava and publish site > Run workflow**.

Never put these values in a file here. The repository is public.

Strava's API agreement (https://www.strava.com/legal/api) says a user's data may only be shown to that user, and it isn't clear about someone publishing their own totals. This site shares only overall and daily totals (distance, moving time, speed and power), never routes, start times or locations, but you can ask developers@strava.com to be sure.

## Updating miles by hand

Edit `site/data/miles.json` on GitHub, for example:

```json
{
  "since": "2026-12-15",
  "miles": 84.5,
  "rides": 4,
  "longest_miles": 31.2,
  "updated": null,
  "source": "manual"
}
```

Once Strava is connected, it overwrites these numbers.

## Changing things

- **Photo:** save a picture of you and your dad as `site/photo.jpg`. It appears beside your story.
- **Words and donation link:** `site/index.html`
- **Race date:** top of `site/app.js`
- **Which rides count:** `START` and `SPORTS` in `scripts/sync_strava.py`. Outdoor, gravel, mountain bike and virtual rides count; e-bike rides don't.

The sync adds its own commits, so run `git pull` before editing on your computer.
