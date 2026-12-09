# atsu-presence

A little side project I worked on back in October: a desktop app for reading [atsu.moe](https://atsu.moe) that puts whatever you're reading on your Discord status.

```
Watching The Academy's Sashimi Sword Master
  Chapter 101 of 102
  Panel 6 of 22
  03:12 elapsed
  [ Read Chapter 101 ]  [ View Series ]
```

## What it does

- Shows the series title in your status, with the series poster as the picture
- Shows the chapter you're on and how far into it you are: **Panel X of Y** if you're scrolling a long strip, **Page X of Y** in paged mode
- Hovering over the poster shows extra info like the type, status, rating, genres and who scanlated it
- Adds "Read Chapter" and "View Series" buttons to your profile, so friends can jump straight to what you're reading
- Keeps you logged in to atsu.moe between launches
- Reconnects on its own if you close or restart Discord

## What you need

- [Node.js](https://nodejs.org) 20 or newer
- The Discord **desktop** app (Rich Presence doesn't work in the browser version)

## Setting it up

1. **Make a Discord application.** Go to the [Discord Developer Portal](https://discord.com/developers/applications), click **New Application**, and name it whatever you like (`atsu` works). On the **General Information** page, copy the **Application ID**.

2. **Grab the code and install dependencies.**

   ```sh
   git clone https://github.com/FloppyUh/atsu-presence.git
   cd atsu-presence
   npm install
   ```

3. **Add your Application ID.** Copy the example config and paste your ID in:

   ```sh
   cp config.example.json config.json
   ```

   ```json
   { "clientId": "123456789012345678" }
   ```

   Setting the `DISCORD_CLIENT_ID` environment variable works too.

4. **Start it up.**

   ```sh
   npm start
   ```

   If your status doesn't show up, check that activity sharing is on under **Discord → User Settings → Activity Privacy**. The terminal logs every update and tells you what went wrong if it can't connect.

## Tests

```sh
npm test            # unit tests, offline
npm run test:live   # hits the real atsu.moe API and prints what your status would look like
```

## How it works

The app never reads or modifies the web page itself. Everything comes from the current URL plus two JSON endpoints that the atsu.moe site already uses:

| Endpoint | Gives you |
| --- | --- |
| `GET /api/manga/page?id={seriesId}` | Title, type, status, rating, genres, poster, chapter list |
| `GET /api/read/chapter?mangaId={seriesId}&chapterId={chapterId}` | Chapter number and title, page list with aspect ratios |

The reader keeps track of where you are in the part of the URL after the `#`:

| Hash | Meaning |
| --- | --- |
| `#rs=p:6` | Paged mode, page index 6 (counting from 0) |
| `#rs=f:0.42` | Long-strip mode, 42% of the way through the chapter |

Figuring out which panel you're on in long-strip mode was the fun part. Each image's height (measured in column widths) is `1 / aspectRatio`, so you add them all up, go `f × total height` down the strip, and whichever image you land in is the current panel.

```
src/
  main.js      Electron window, navigation events, startup
  route.js     URL → series, chapter and reading position
  atsu.js      cached client for the two API endpoints
  progress.js  reading position → "Panel X of Y"
  activity.js  builds the Discord activity
  presence.js  Discord IPC connection, throttling and reconnects
test/
  logic.test.js  unit tests
  live.test.js   live API test
```

## Known quirks

- Discord only lets apps say Playing, Listening to, Watching or Competing in, so it says "Watching" instead of "Reading."
- Discord doesn't show you your own activity buttons. Everyone else can see them, though.
- Light novels only show the series title, and downloaded (offline) chapters just show a generic status.
- The atsu.moe API is internal and could change at any time. If something breaks, `npm run test:live` is the quickest way to check.
- I've only tested it on Linux so far.

## Disclaimer

This is just a personal project. It's not affiliated with or endorsed by atsu.moe or Discord.
