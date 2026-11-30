# LatheGeometry Point Editor

Quasar CLI + Vite + TypeScript app for editing a 2D lathe profile and previewing its Three.js revolution.

## Hosting

The editor is hosted on **GitHub Pages**: [okedialf.github.io/LatheGeometryPointEditor](https://okedialf.github.io/LatheGeometryPointEditor/).

## What this editor helps with

Building a `THREE.LatheGeometry` profile often means repeatedly editing coordinate arrays, rebuilding the geometry, and checking whether the resulting surface looks right. This editor keeps the profile and the 3D result visible together so you can make changes and inspect their effect immediately.

- Add, move, snap, and delete profile points in the 2D editor.
- Select several points to insert points along the selected profile span, scale the selection, or rotate it in the radius-height plane.
- Edit exact `[radius, height]` values in the coordinate array or the selected-point fields.
- Import JSON or CSV profiles and export JSON, CSV, or `THREE.Vector2` source.
- Preview the revolved surface with adjustable segment count and wireframe mode.

The editor helps reduce manual coordinate edits and the guesswork of validating the resulting lathe shape. Profile radii must be zero or greater, matching the radial coordinate expected by `THREE.LatheGeometry`.

![A 2D radius-height profile revolved around the Y axis to form a 3D lathe surface](docs/profile-to-lathe.svg)

## Typical workflow

```mermaid
flowchart LR
    A[Edit points or coordinate array] --> B[Inspect the live lathe preview]
    B --> C{Needs adjustment?}
    C -- Yes --> A
    C -- No --> D[Export JSON, CSV, or THREE.Vector2 values]
```

## Run locally

```sh
npm install
npx quasar dev
```

Run `npm run typecheck` to check the TypeScript source.

The project includes a local Quasar CLI, so `npm run dev` works as well. To use the bare `quasar dev` command, install `@quasar/cli` globally (`npm install --global @quasar/cli`).

Use Node.js `22.18+` or `24.11+` with the current Quasar CLI toolchain.
