# formygirl 🧸💗

A small pink website with a 3D teddy that your person can **hug, pet and tickle**. She can send him photos and messages, and they reach you. You can send back letters, your voice, gifts, clothes for the teddy and **one-time notes** that burst into hearts and then disappear. When you both hold the teddy at the same moment, you both feel it.

It is built to run smoothly on cheap phones: one draw call for the teddy, one for all the particles, synthesized sounds instead of audio files, and about 190 KB of JS and CSS over the wire.

## What she can do

| gesture | what happens |
|---|---|
| **hold** him | hug: the camera moves in, he squeezes, closes his eyes, hearts stream out, heartbeat (+ vibration) |
| **stroke his head** | petting: happy squint, head tilts into her hand, sparkles, purring |
| **tap fast** / **two fingers** | tickle: he giggles and wiggles, "hehe" floats up |
| tap | boop: soft squish where her finger lands |
| drag anywhere else | spin him around |
| 💌 button | write to you, or record a voice note |
| 📸 button | show him a photo: he jumps, eyes go wide, "wow!!" |

| 🎀 button | dress him: bow, heart glasses, scarf, santa hat. More clothes arrive as gifts from you |
| letters button | everything you sent, plus sealed **"open when…"** envelopes |
| 🔔 button | let teddy call her when the page is closed |

At night the sky gets dark and teddy falls asleep in his nightcap (tap the moon for a lullaby, touch him to wake him up). Once a day he asks how her heart is. If you set the dates, small pills count your days together and the days until you meet.

## Notifications

Real push notifications, also when the page is closed: standard Web Push, written from scratch on `node:crypto`, no accounts and no third-party service to set up.

- **To her**, in her language: a letter, gift, voice note, hug or kiss from you; teddy misses her (at most 3 soft ones per absence); good morning and good night if you set a time; your anniversary, round day numbers and the day you meet. The words of a letter are never in the notification.
- **To you**: she wrote, sent a photo or her voice, hugged you back, opened something, told how her heart is, or came back after a long time. Each kind has its own switch, except messages.
- Quiet hours: letters still arrive but make no sound, and teddy's own calls wait.
- iPhone: notifications work only after *Share → Add to Home Screen* (iOS 16.4+). The page explains this.

## Hidden moods

These are never shown as numbers. She only notices them in how he acts.

- **sad**: she hasn't opened the site for a while. His head droops, he has tears and a little rain cloud.
- **pouty**: she visits but hasn't cuddled him. He looks away and has small anger marks.
- **mad**: she was away for a long time. He turns his back to her and keeps turning away if she spins him back.

Hugs, pets and tickles make up for it. When he forgives her, there is a big heart burst. You can change the timers on your page, or set his mood yourself as a joke.

## Your side (`/admin`)

You see whether she is there right now, her messages, photos and voice notes, how her heart was this week, the cuddles and his mood.

**Hold the big button** and her teddy hugs her for as long as you hold it. If she holds him too, both screens light up. A short tap sends one hug, and there are buttons for a kiss and "thinking of you".

You can send:

- 💌 **letter**: it drops in, and she can read it again later
- 🎙️ **voice**: teddy says it out loud with your voice and moves his mouth
- 🎁 **gift**: a box falls from the sky; after she opens it, the item stays next to the teddy, or goes into his wardrobe
- 📬 **open when**: a sealed envelope for later ("open when you can't sleep")
- ✨ **one-time note**: boom, hearts/petals/stars/confetti, and after she reads it the server deletes the text and the photo

Letters, gifts and notes can carry a photo, and everything can be scheduled for a later time.

Optional Telegram pings, on top of the notifications, when she writes, sends a photo, reads your note, or comes back after a long time.

## Run it

```bash
npm install
npm run build
cp .env.example .env
node --env-file=.env server/server.mjs --links   # prints her link and your link
node --env-file=.env server/server.mjs
npm test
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

Nothing personal is in this repo. Names, the language and the timers live in the database. Her messages, photos, voice notes, the secrets and notification keys and the real teddy model live only in the server's `data/`.

MIT licensed.
