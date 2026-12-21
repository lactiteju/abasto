/* global __dirname */
// Expo web (Metro) cannot bundle maplibre-gl's worker, so it is served from /public and set with setWorkerUrl.
const fs = require('node:fs');
const path = require('node:path');

const source = require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs');
const target = path.join(__dirname, '..', 'public', 'maplibre-gl-worker.mjs');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.copyFileSync(source, target);
