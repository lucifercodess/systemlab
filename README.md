# SystemLab

An offline architecture diagram editor. Explore the sample checkout platform or start a blank project. Add clients, gateways, servers, caches, databases and messaging components. Select a source, click Connect, then select a destination. Click an arrow to change its protocol or reverse it. Each pair supports one directed link. Capacities and replica counts are design annotations.

Use the map dropdown to switch between diagrams. Click empty space for zone totals and unconnected components.

## Run locally

Use Node 22 or later. Run `node server.js` or `npm run dev` in this folder and open http://127.0.0.1:5173 in Chrome. No dependency installation or external services are needed. To run another copy concurrently, use `PORT=5174 node server.js`. Run `node --test` for the automated checks.

## Editing

Click a library entry or drag it onto the canvas. Drag empty space to pan, scroll to zoom, and press F to fit. Use Tools for inventory export, layout review, batch edits, page ordering and local versions. Sets saves a selection for reuse. Overview opens a small navigation map.

Edits save locally in this browser at the current address. Use one tab per project. Export JSON to back up an editable project before clearing browser data. Imports open as separate copies. SVG exports the current sheet. Local versions and reusable sets are separate from project exports. Remove unneeded versions before deleting a project. Undo history resets on project changes.

## Code

The browser entry point is studio.js. Domain-specific shapes, sample data and property editors live in domain.js. The model module handles validation and history. The organize, presets and navigate modules provide project tools. The local server serves only the application files.

MIT licensed.
