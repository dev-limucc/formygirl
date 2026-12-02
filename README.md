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

Without a model, a procedural teddy is used. To use your real toy, the site expects a **rigged** GLB:

- 1.8 units tall, feet at y = 0, facing +z
- one skinned mesh with bones named `root spine head arm_L arm_R leg_L leg_R ear_L ear_R`
- the eyes and the mouth stitches painted out of the texture: the site adds live bead eyes and a mouth that changes expression

The real teddy here was made this way: two photos of the toy → clean front/back/side views (image model) → Tripo HD v3.5 multiview → Blender, headless. Blender welds the seams, decimates to about 30k triangles, finds and paints out the eyes and mouth, builds the bones, and sets the weights. The weights use strict zones: the head only follows the head bone, so the face never smears. Last step, gltf-transform: resize the texture, convert to WebP, then meshopt.

Put these in `MODELS_DIR` (default `data/models/`); they are served only to logged-in visitors and never committed:

- `teddy.glb`: 2K texture
- `teddy-low.glb` (optional): 1K texture, sent to weak phones
- `teddy.json`:

```json
{
  "chest": [0, 0.6, 0.4],
  "eyes": [{ "c": [0.203, 1.203, 0.386], "n": [0.19, -0.115, 0.975], "r": 0.066 },
           { "c": [-0.203, 1.203, 0.386], "n": [-0.19, -0.115, 0.975], "r": 0.066 }],
  "mouth": { "c": [0, 0.99, 0.52], "tilt": 0.36, "size": [0.36, 0.21, 0.3] }
}
```

`eyes` gives the centre, surface normal and radius of each bead. `mouth` is the box where the expression layer is projected onto the muzzle.

## Deploy (no root)

See `ops/limbox/`. `install.sh` clones this repo and adds cron jobs. `update.sh` pulls `master` every 2 minutes, builds, swaps the `current` symlink, health-checks, and rolls back on failure. Put any reverse proxy or tunnel in front of `127.0.0.1:5680`.

## Privacy

Nothing personal is in this repo. Names, the language and the timers live in the database. Her messages, photos, the secrets and the real teddy model live only in the server's `data/`.

MIT licensed.
