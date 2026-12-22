# shaanahamedm.cv

Personal CV site for Shaan Ahamed M, starring **Block Shaan**: a 3D voxel version of me who follows the reader down the page.

No build step. Plain HTML, CSS and ES modules, served as-is by GitHub Pages.

## Run it locally

```powershell
python -m http.server 5173 --bind 127.0.0.1
```

Then open http://127.0.0.1:5173. Add `?slots` to the URL to outline every place the avatar can stand.

ES modules need a server, so opening `index.html` by double-clicking will not work.

## Layout

```
index.html            page structure, meta tags, importmap for three.js
css/main.css          all styles (tokens at the top, then sections, then breakpoints)
js/data.js            ALL content: projects, timeline, skills, avatar speech lines
js/main.js            renders sections from data.js, Lenis + GSAP motion, drawer, playground
js/stage.js           the fixed WebGL layer: scene, lights, PCB platform, slot following
js/avatar/skin.js     paints the 64x64 skin pixel by pixel (3 outfits)
js/avatar/avatar.js   builds the rig from the skin, 3D hair/glasses voxels, poses, emotes
assets/               resume PDF, project images, favicon, social preview (og.png)
```

## Editing content

Almost everything lives in `js/data.js`:

- `projects`: `featured: true` puts a project in the horizontal "Selected work" reel. The rest go in the archive list. `cover` is an image path, or `{ kind: "terminal" | "pinout" | "glyph" | "wave" }` for a generated cover.
- `timeline`, `capabilities`, `toolbelt`, `stats`: the sections of the same name.
- `lines`: what the avatar says when it reaches each section.

## Moving the avatar

The avatar has no fixed spot. Any element with `data-slot` is a place it can stand. It goes to the slot in whichever section is in the middle of the screen, and hops between slots.

| attribute | meaning |
| --- | --- |
| `data-slot="name"` | slot name (also picks the speech line from `lines`) |
| `data-pose` | `idle`, `present`, `think`, `point`, `sit`, `rail`... |
| `data-yaw` | turn in degrees |
| `data-platform` | stand on the circuit-board platform |
| `data-arrive` | emote on arrival: `wave`, `cheer`, `dance`... |
| `data-line` | override the speech line for this slot |

The slot's box sets the size: the figure's feet sit on its bottom edge and its height fills it.

In the browser console, `blockShaan.play("dance")`, `blockShaan.setOutfit("formal")` and `blockShaan.say("hi")` work.

## Libraries (CDN)

three.js 0.188, GSAP 3.15 (ScrollTrigger, SplitText), Lenis 1.3. Fonts: Archivo, Instrument Serif, JetBrains Mono, Silkscreen.
