# Mr.FLEN: Sound Rush

A lightweight Facebook Instant Games-style rhythm runner prototype.

Players choose a Mr.FLEN sound, run through a neon beat tunnel, dodge red drops, collect bass shards, build combos, and share the exact challenge seed with friends.

## What is included

- `index.html` at the bundle root
- `fbapp-config.json` at the bundle root
- Facebook Instant Games SDK v8.0 script include
- Local `FBInstant` fallback for browser testing
- Canvas rhythm-runner gameplay
- Procedural beatmap generation from track BPM + seed
- Daily Sound mode
- Friend challenge payload support through `FBInstant.shareAsync`
- Leaderboard submission hook with local-storage fallback
- Home Screen Shortcut hook
- Placeholder generated synth audio
- Track config for Mr.FLEN audio drop-in files

## What is not included

No real Mr.FLEN / Facebook Sounds audio is bundled. Add audio only if you own/control the master or have the correct rights for Facebook Instant Games use.

## Test locally

From this folder:

```bash
python3 -m http.server 8080
```

Then open the local server in a browser and play. The local browser build uses the fallback bridge, so sharing and leaderboards log or use local storage instead of native Facebook surfaces.

## Add Mr.FLEN audio

1. Put your short audio previews in `assets/audio/`.
2. Edit `assets/data/tracks.js`.
3. Set `audioFile` for each track:

```js
audioFile: "assets/audio/circle_of_weight.mp3"
```

For the MVP, use 30-45 second clips to keep the upload and first load lean.

## Upload to Facebook Instant Games

1. Zip the folder contents, not the parent folder.
2. Make sure `index.html` and `fbapp-config.json` are at the ZIP root.
3. Upload the ZIP in the Facebook/Meta game hosting flow.
4. Test in the Instant Games player.
5. Configure review, leaderboards, sharing, and any monetization later.

## Share payload shape

The challenge share includes this data:

```json
{
  "game": "mr_flen_sound_rush",
  "trackId": "circle_of_weight",
  "seed": "free_1234567890",
  "scoreToBeat": 1200,
  "comboToBeat": 22,
  "mode": "drop_duel"
}
```

When the game opens from a Facebook share, the entry-point data is read and the matching track/seed is selected.

## Next production steps

- Replace placeholder track names with exact Mr.FLEN Facebook Sounds catalogue titles.
- Add owned/licensed audio previews.
- Generate cover art or track cards.
- Create one manually tuned beatmap for each track's hook/drop.
- Add rewarded ad revive after game over.
- Add a server if you want tamper-resistant score validation.
