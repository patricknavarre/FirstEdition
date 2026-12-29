# First Edition

A 3D browser game about delivering papers by bike. Pick a rider, hit the mailboxes and porches, dodge the neighborhood, and finish each route on a BMX stunt course.

## Run it

There is no build step. The game uses JavaScript modules, so it has to be served rather than opened as a file:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Three.js 0.160.0 and the fonts load from the web, so you need a connection.

It is a static site, so it can also be hosted as is, for example with GitHub Pages from the root of `main`.

## Controls

| Action | PS5 controller | Keyboard |
|---|---|---|
| Steer | Left stick | A / D or arrows |
| Sprint / brake | R2 / L2 | W / S |
| Throw left / right (tap: mailbox, hold: porch) | L1 / R1 | Q / E |
| Hop | ✕ | Space |
| Camera: near, far, first person | △ | C |
| In the air on the BMX course: flip | Stick up / down | W / S |
| In the air on the BMX course: spin | Stick left / right | A / D |
| Tailwhip, superman | □, ○ | J, K |
| No-hander, tabletop (BMX course) | L1, R1 | Q, E |
| Pause | Options | P |
| Mute | Pause menu | M |

Touch screens get an on-screen controller. Push the stick forward to sprint and pull it back to brake.

## Where things are

| File | What it holds |
|---|---|
| `index.html` | Screens, HUD and styles |
| `js/game.js` | Input, riding, hazards, throwing, stunts, cameras. Tuning values are in `T` at the top |
| `js/world.js` | The three routes (`ROUTES`), houses, scenery and the BMX jumps (`JUMPS`) |
| `js/people.js` | Rider, bike, neighbors, dogs and cars |
| `js/sound.js` | Sound effects |
| `js/kit.js` | Shared shapes, materials and helpers |

## Using recorded sounds

Every effect is synthesized for now. To replace one, add the file to the repo and name it in `FILES` at the top of `js/sound.js`:

```js
export const FILES = {
  bark: 'sfx/bark.mp3'
};
```
