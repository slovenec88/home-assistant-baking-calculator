# Bake for the web

[Open Bake](https://bake.juringari.com/) · [Project overview](../README.md)

The browser app runs from static files in [public](public/). There is no server-side recipe database. The Android build packages the same interface and media.

## Local development

Run `python3 -m http.server 8000 --directory site/public` from the repository root. Open [localhost:8000](http://localhost:8000/). Use a separate browser profile if you want to test first-run behaviour without changing saved recipes.

- [index.html](public/index.html) sets the content security policy. Keep scripts in local files.
- [app.js](public/app.js) contains the dough calculations, guided bakes, timers and settings.
- [recipes.js](public/recipes.js) encodes, previews and imports shared recipes.
- [method.js](public/method.js) plays the short demonstrations in [method](public/method/).
- [languages.js](public/languages.js) contains the five additional translations shared with Android. English and Slovenian are defined alongside the interface.
- [sw.js](public/sw.js) caches the app for offline use. Update its asset list when adding files and change the cache version when cached files change.

## Deployment

The `bake` Cloudflare Worker serves [bake.juringari.com](https://bake.juringari.com/) independently of the Juringari site. Check the target in [wrangler.jsonc](wrangler.jsonc) and run these commands from this directory with an authenticated Wrangler installation.

```sh
npx wrangler whoami
npx wrangler deploy --dry-run
npx wrangler deploy
```

After deployment, check the calculator, a guided step and a saved recipe. Reload offline after the service worker has finished installing.

With the local server running and playwright-core installed, run `node --test site/tests/*.cjs` from the repository root. Set `CHROMIUM` to a local Chromium executable if needed.

## Baking demonstrations

The three silent clips in [method](public/method/) are rendered 3D demonstrations. The hand geometry and joint weights are adapted from [MakeHuman's CC0 assets](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.ASSETS.md). The app only needs the finished videos for offline playback.
