# formygirl 🧸💗

A small pink website with a 3D teddy that your person can **hug, pet and tickle**. She can send him photos and messages, and they reach you. You can send back letters, gifts and **one-time notes** that burst into hearts and then disappear.

It is built to run smoothly on cheap phones: one draw call for the teddy, one for all the particles, synthesized sounds instead of audio files, and about 160 KB of JS and CSS over the wire.

## What she can do

| gesture | what happens |
|---|---|
| **hold** him | hug: the camera moves in, he squeezes, closes his eyes, hearts stream out, heartbeat (+ vibration) |
| **stroke his head** | petting: happy squint, head tilts into her hand, sparkles, purring |
| **tap fast** / **two fingers** | tickle: he giggles and wiggles, "hehe" floats up |
| tap | boop: soft squish where her finger lands |
| drag anywhere else | spin him around |
| 💌 button | write to you |
| 📸 button | show him a photo: he jumps, eyes go wide, "wow!!" |

## Hidden moods

These are never shown as numbers. She only notices them in how he acts.

- **sad**: she hasn't opened the site for a while. His head droops, he has tears and a little rain cloud.
- **pouty**: she visits but hasn't cuddled him. He looks away and has small anger marks.
- **mad**: she was away for a long time. He turns his back to her and keeps turning away if she spins him back.

Hugs, pets and tickles make up for it. When he forgives her, there is a big heart burst. You can change the timers on your page, or set his mood yourself as a joke.

## Your side (`/admin`)

You see her messages and photos, when she last visited, today's cuddles, and his mood. You can send:

- 💌 **letter**: it drops in, and she can read it again later
- 🎁 **gift**: a box falls from the sky; after she opens it, the item stays next to the teddy
- ✨ **one-time note**: boom, hearts/petals/stars/confetti, and after she reads it the server deletes the text

Optional Telegram pings when she writes, sends a photo, reads your note, or comes back after a long time.

## Run it

```bash
npm install
npm run build
cp .env.example .env
node --env-file=.env server/server.mjs --links   # prints her link and your link
node --env-file=.env server/server.mjs
```

Node ≥ 22.5. The server has **zero npm dependencies** (`node:http` + `node:sqlite`). `three` and `esbuild` are only used to build.

Access works through magic links. Her link sets a cookie once, then plain `/` works. Anyone without it sees a locked page.

## Your own teddy model

Without a model, a procedural teddy is used. To use a scan of your real toy (made with Tripo from photos):

1. Put `teddy.glb` in `MODELS_DIR` (default `data/models/`). It is served only to logged-in visitors and never committed.
2. Optionally add `teddy.json` next to it:

```json
{ "rotY": 0, "height": 1.8, "neckY": 1.0, "arms": { "x0": 0.38, "y0": 0.45, "y1": 0.95 }, "chest": [0, 0.7, 0.4] }
```

`neckY` is where the head starts to bend. `arms` marks the vertices that move as arms, and `rotY` turns the model to face the camera. Keep it ≤ ~30k triangles and use a 1024 px texture for low-end phones.

## Deploy (no root)

See `ops/limbox/`. `install.sh` clones this repo and adds cron jobs. `update.sh` pulls `master` every 2 minutes, builds, swaps the `current` symlink, health-checks, and rolls back on failure. Put any reverse proxy or tunnel in front of `127.0.0.1:5680`.

## Privacy

Nothing personal is in this repo. Names, the language and the timers live in the database. Her messages, photos, the secrets and the real teddy model live only in the server's `data/`.

MIT licensed.
