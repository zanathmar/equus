# Equus

An interactive Arabian horse in Three.js. Download [Equus.html](Equus.html) using GitHub’s **Download raw file** button and open it in a browser with WebGL 2. The viewer works offline with no installation.

![Equus showing the dapple grey Arabian horse at sunset](Equus-preview.jpg)

## Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Orbit | Drag | Arrow keys |
| Zoom | Scroll or pinch | + and − |
| Focus on a detail | Double-click | |
| Pan | Shift-drag, right-drag or drag two fingers | |
| Get the horse's attention | Click or tap the head, neck or body | |
| Reset the camera | Circular arrow | R |
| Choose idle, walk, trot or gallop | Movement bar | 1 to 4 |
| Pause or resume | Playback button | Space |
| Change playback rate | Speed selector | |
| Change the coat | Color swatches | |
| Save a PNG without menus | Camera icon | |
| Toggle ambient sound and hoofbeats | Speaker icon | |
| Show or hide the controls | | H |
| Restore the controls or exit full screen | | Escape |

The orbital arrow turns the camera continuously. Dragging or resetting stops it. The full-screen control appears in browsers that support it. Sound starts muted. The horse starts at rest with playback paused if reduced motion is enabled on your device.

## Build and test

The source includes the optimized mesh and all scene textures. Use Node.js 22 or later and npm.

```sh
npm ci
npm run build
npm test
```

The build writes `dist/Equus.html`. The test samples the skinned hoof vertices, joint angles and leg extension across all four movements. With Google Chrome installed, `npm run test:browser` checks the local build, captures viewport screenshots and exercises the controls.

## How the scene works

- `src/horse.js` drives 53 bones with individual footfall timing, inverse kinematics and continuous transitions. The ground moves beneath the horse to keep it in frame. The gaits are artistic approximations.
- `src/coat.js` adds coat pigments, grazing highlights, breathing and ear flicks to the textured skin.
- `src/world.js` renders the sky panorama, textured ground, grass, shadows and dust. The distant landscape is a background plate with limited parallax. The viewer is designed for inspecting the horse.
- `src/controls.js` handles the camera, interaction and still capture. `src/audio.js` synthesizes the wind and hoofbeats.
- `src/assets/horse.glb` contains the optimized mesh, rig and textures. Runtime animations and coat variations are implemented in JavaScript. Importing the GLB alone into a modeling program shows the rest pose.

To regenerate the mesh from the original source, place the rigged Arabian horse GLB linked below in the project root as `arabian.glb` and run `npm run optimize:model`. This optional step replaces the optimized GLB. `refine.mjs` adjusts skin weights and `bake.mjs` bakes ambient occlusion before compression.

## Credits

- [Arabian Horse by Grab3D](https://grab3d.com/models/animals/arabian-horse/), CC0. [Rigged GLB](https://grab3d.com/dl/arabian-horse-rigged/arabian-horse-rigged.glb). Adapted with new skin weights, vertex occlusion, compression and replacement procedural animation.
- [Dry Ground Rocks by Rob Tuytel, Poly Haven](https://polyhaven.com/a/dry_ground_rocks), CC0. Diffuse and OpenGL normal maps converted to WebP.
- Three.js and meshoptimizer use the MIT license. Manrope and Cormorant Garamond use the SIL Open Font License. The standalone file includes the license texts.
- The built-in OpenAI image generation tool created the background plate stored at [src/assets/range.webp](src/assets/range.webp). The prompt follows.

> Create a photoreal cinematic environment background plate, very wide 3:1 panoramic landscape, 3072x1024 if possible. A sweeping, peaceful steppe valley at the very end of golden hour. A wide OPEN expanse of dry muted ochre and honey-colored grasslands fading into successive very distant overlapping layers of wild rugged bluish slate mountains and foothills with atmospheric haze. Huge sky, storm-cleared dusky steel blue overhead with a few lovely long natural textured layers of wind swept soft wispy cumulus, subtle warm cream light on their underside. Low sun just OFF FRAME left washing the far left hills and sky with warm soft apricot light, soft golden haze on horizon. Center ridge line lower, receding to immense distance, middle of the image is the faraway valley opening. Darker, closer jagged craggy flank at the far right catching amber light along its rocky faces. The view is low and level across a flat horizontal sweeping field of gently swaying dry straw and soft wild grass at bottom, a few tiny dry shrubs, no trees. Sky occupies 58% of the image height at center. The distant mountains occupy a horizontal band at 58 to 78% from the top, and grassland field occupies bottom 22%. Beautiful cinematic landscape photography, incredibly lifelike as shot on location with subtle fine film grain. The colors are tasteful and nuanced with deep atmospheric contrast like a prestige nature film. No extreme orange or oversaturation. No sun disc, no flare. No roads, fences, buildings, people, animals, horses or props. No text, logos, no border. Edge to edge panoramic image.
