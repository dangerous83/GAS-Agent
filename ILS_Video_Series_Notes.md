# ILS Motion Video Series — Production Notes

Working notes for the ILS (International Logistics Services, ilsmtc.com, Dubai) vertical video series, collected from the production sessions.

## Brand and style rules

- **Colours:** ILS brand only. Navy backgrounds, ILS blue `#7fa6ff`, and white.
  - Small orange labels (`#f2a541`) and green ✓ checks are fine as accents.
  - **No heavy gold** (requested after an earlier video).
- **Tone:** professional, impactful motion design. Use a different motion concept for each video, but keep the series elements consistent (listed below).
- **Format:** 9:16, 1080×1920, 30 fps, MP4 (H.264 + AAC) for download.
- **Length:** 30 s for website-page videos, 15 s for region/route videos.

## Voiceover

- The same Filipina-accent female voice in every video, made by voice cloning on Higgsfield.
  - Model: `seed_audio`
  - Reference audio media id: `a6434db7-e4be-4179-8fdc-0371582cef0f` (role `audio_references`)
  - Output: WAV, 48 kHz, `speech_rate: 0`. A rate of 14 sounded too rushed.
- Each take costs about 2.5–3 credits. 7.48 credits were left after the Our Values video.
- **Known quirks:**
  - The last word of a take is sometimes clipped. Fix it by reusing that line from another take, with loudness matched.
  - "Ours" can sound like "Hours". Keep the on-screen text explicit.
- Check every voiceover with automatic speech recognition before delivery. The model sometimes hears a false "Thank you" on silence or the music tail; ignore that one.

## Series-standard elements

- **Top bar:** ILS globe + "ILS · PAGE TITLE", a live status line with a coloured dot, a big number or clock on the right, and progress segments.
- **Captions:** bottom third. A small orange label sits above 2–3 lines of bold Inter that reveal word by word in sync with the voice. Key words are in ILS blue, some underlined.
- **End card:**
  - Blue radial background, ILS globe logo, then the "International Logistics Services" wordmark.
  - A small label line, then the tagline **"THE DIFFICULT, DELIVERED."**
  - A CTA button with ilsmtc.com.
- **Transition:** a white-blue flash into the end card, timed to the music hit.
- **Audio:**
  - Music bed with a hit on the logo reveal; music ducks under the voice.
  - Synthesized sound effects per scene.
  - Final mix around −15 LUFS, peaks below −1.5 dBFS.

## Videos delivered

| Video | Length | Concept |
|---|---|---|
| Kabul, Freight Forwarding, NVOCC, Middle East, South Asia, Europe, Central Asia, Caucasus | 15 s | Region/route map videos |
| East Asia · China Gateway | 15 s | Route map |
| Who We Are (Introduction) | 30 s | Circuit-board connection transitions |
| Global Network | 30 s | Network/map |
| Our Experts (Management) | 30 s | 3D circuit-board story ending in a "Named Coordinator" step ring. CTA: "Talk to an expert" |
| Our Values | 30 s | Realistic night container port in rain. Four ILS containers stacked one value at a time. CTA: "Get a quote" |

### Our Values: story beats

| Time | Beat |
|---|---|
| 0–3.4 s | Floodlights clunk on. Rain. Through the crane portal with the ILS logo beam. "In logistics, values are tested at 2 a.m." |
| 3.6–7 s | Close-up of container 01. "Ours don't decorate a wall. They move cargo." Crane lifts it. |
| 7–9.6 s | Four outline slots appear. "Four values. Non-negotiable." |
| 9.6 s | 01 **Accountability** lands. Door seal snaps: "Sealed · Owned". |
| 12.5 s | 02 **Transparency** lands. X-ray shows the cargo, cost tags appear, then a "No hidden line items" stamp. |
| 16.3 s | 03 **Speed** drops fast. Quote timer counts to 1h 58m; "days" is struck out. |
| 19.2 s | 04 **People First** lands. Low look-up at the tower, scan ring, "Your coordinator · picks up at 2 a.m." |
| 23.4 s | Flash into the end card. "International Logistics Services. The difficult, delivered." |

## Open questions from the user

- Our Experts CTA: keep "Talk to an expert" or switch to "Get a quote"?
- Our Experts "Ground Coordinators" chip, and the illustrative shipment ID "ILS-0418": OK to keep?
- Our Values: re-record the "Ours don't decorate a wall" line so it can't be heard as "Hours"?

## Technical pipeline

1. **Scene:** an HTML5 canvas animation written in JavaScript, at 1080×1920.
2. **Frames:** rendered one by one with headless Chromium (Playwright). Parallel batches speed this up.
3. **Motion blur:** where things move fast, several sub-frames are blended together.
4. **Voice:** generated, checked with speech recognition, then each sentence is cut and placed at planned times.
5. **Mix and encode:** voice + ducked music + sound effects, then the final encode:

```bash
ffmpeg -framerate 30 -i frames/f_%04d.png -i mix.wav -map 0:v -map 1:a -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -profile:v high -c:a aac -b:a 192k -ar 48000 -t 30 -movflags +faststart OUT.mp4
```

6. **Delivery:** videos are committed to `dangerous83/GAS-Agent`, branch `claude/stoic-clarke-8k9utv`.
