# Bambu Lab X2D AMS Combo 3D Explorer

An interactive 3D model of the Bambu Lab X2D dual-nozzle printer with an AMS 2 Pro on top. It explains what each part is, how the mechanisms work, how to use the machine, and it can run a simulated print job from the app to the finished part.

**[Launch the web app](https://shanem73.github.io/Bamboo-Lab-X2D-printer/)**

It runs in any modern browser with WebGL. Nothing to install.

## What you can do

| Tab or control | What it shows |
|---|---|
| **Parts** | Click any part, or pick it from the list, for what it is, how it works and how big it is. Each size says where the number came from. Includes the USB port and drive, on top at the front left corner. |
| **Mechanism** | Five animations: CoreXY motion and layer build-up, the gear-and-trigger nozzle switch, the two filament paths, chamber airflow in cooling and heating modes, and AMS 2 Pro feeding and drying. |
| **Usage** | Eight steps from unboxing to removing a finished part, with the parts involved lit up. |
| **Simulate** | A stand-in app: pick a job, set layer height and options, slice, and press Start Print. The 3D printer then heats, homes, cleans the nozzle, levels the bed, calibrates, loads filament, prints layer by layer with nozzle switches, unloads and cools, while the app panel and the printer's own screen report progress and temperatures. |
| **Specs** | The specification table and the full source list. |
| **Exploded view** | Pulls the machine apart into about 25 labelled parts. The slider sets how far. |
| **Isolate part** | Hides everything except the selected part. |
| **See-through shell, Open door** | Look inside without taking anything apart. |

## How accurate it is

No official CAD for the X2D was found, so shapes are simplified to boxes, cylinders and rounded panels placed at the right size and position. Sizes come from three tiers, and every part in the app says which one applies.

| Tier | Examples |
|---|---|
| Published by Bambu Lab | Printer body 392 × 406 × 478 mm, build volumes, AMS 2 Pro 372 × 280 × 226 mm, spool limits, 5-inch screen |
| Scaled from the user manual's drawings and wiki photos | Rear-panel parts, side windows, toolhead (about 64 mm wide, 108 mm tall) |
| Estimated | Depths of rear parts, wall fan units, rods, motors, AMS internals |

Things to know before relying on it:

- The model was checked against the photos in Bambu Lab's X2D First Print Guide. That check moved the USB port to the top surface at the front left corner, hung the touchscreen in front of the top edge on its side pivot, and replaced the spool holder with the real straight arm beside the rear right corner.
- The 20.5 mm nozzle spacing and the 4 mm drop of the auxiliary nozzle are derived from the published build volumes, not stated by Bambu Lab.
- The push block's exact position on the chamber lining is not published. It is drawn at the rear.
- In the simulation, button names, print options, filament grouping modes and speed modes follow the user manual. The manual does not list the pre-print stages one by one, so their order is a typical one. Stage lengths are compressed, and temperatures, times and filament weights are typical values for illustration.
- The simulated app is a simplified stand-in for Bambu Handy and Bambu Studio. It is not a copy of their screens.

## Files

| File | Contents |
|---|---|
| `index.html` | Page layout and styles |
| `content.js` | All text: part descriptions, mechanism notes, usage steps, specs, sources |
| `scene.js` | The 3D model, exploded and isolate views, mechanism animations |
| `sim.js` | The print-job simulation and its app panel |

The only dependency is [three.js r128](https://threejs.org/), loaded from cdnjs. To run it locally, serve the folder with any static web server and open `index.html`.

## Sources

- [Bambu Lab, X2D 3D Printing User Manual (PDF)](https://csm.bblcdn.com/hub/7c58718aaa2e40edab56efb87419a96a.pdf)
- [Bambu Lab Wiki, X2D First Print Guide](https://wiki.bambulab.com/en/x2d/manual/first-print)
- [Bambu Lab Wiki, X2D Introduction](https://wiki.bambulab.com/en/x2d/manual/x2d-intro)
- [Bambu Lab Wiki, X2D FAQs](https://wiki.bambulab.com/en/x2d/manual/x2d-faq)
- [Bambu Lab Wiki, AMS 2 Pro parts and connection](https://wiki.bambulab.com/en/ams-2-pro/manual/intro-and-connection-guide)
- [Bambu Lab Blog, Bambu Lab presents the X2D](https://blog.bambulab.com/xcellence-made-simple-bambu-lab-presents-the-x2d/)
- [Bambu Lab Blog, Direct drive and auxiliary extrusion](https://blog.bambulab.com/two-extruders-one-purpose-what-is-x2d-direct-drive-extrusion-and-auxiliary-extrusion/)
- Reviews and guides from Tom's Hardware, TechRadar, Notebookcheck, All3DP, Makers101, First Layer Guide and 3DShelf. The Specs tab in the app links each one.

## Disclaimer

This is an independent educational project. It is not affiliated with or endorsed by Bambu Lab. "Bambu Lab", "X2D" and "AMS" are trademarks of their owner. Check the official documentation before acting on any figure here.

## License

MIT. See [LICENSE](LICENSE).
