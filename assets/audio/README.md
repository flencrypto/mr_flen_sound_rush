# Audio drop-in folder

This prototype does **not** include Mr.FLEN's Facebook Sounds catalogue audio.

To wire in real tracks:

1. Put short owned/licensed MP3, M4A, or OGG previews here, for example:
   - `circle_of_weight.mp3`
   - `bass_tunnel.mp3`
   - `karma_echo.mp3`
2. Open `assets/data/tracks.js`.
3. Set each track's `audioFile` value, for example:

```js
audioFile: "assets/audio/circle_of_weight.mp3"
```

Keep first-load clips short for the MVP. A 30-45 second loop per level is enough.
If `audioFile` is empty, the game uses the generated synth pulse so the prototype remains playable.
