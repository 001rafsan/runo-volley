import { defineConfig } from 'vite';
import { attach } from './server/node.js';

const rooms = { name: 'runo-rooms', configureServer(s) { attach(s.httpServer); } }; // rooms work during development too
// page links: /admin/players opens the admin page (the rest of the site falls back to index.html by itself)
const pages = { name: 'runo-pages', configureServer(s) { s.middlewares.use((req, _, next) => { const p = req.url.split('?')[0]; if (/^\/admin\/[^.]+$/.test(p) && p !== '/admin/index.html') req.url = '/admin/index.html'; next(); }); } };
// every build gets an id; the page compares it with version.json to notice a newer push
const BUILD = String(Date.now()), version = { name: 'runo-version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ b: BUILD }) }); } };
export default defineConfig({ define: { __BUILD__: JSON.stringify(BUILD) }, base: process.env.VITE_BASE || '/', plugins: [rooms, pages, version], server: { host: '0.0.0.0', port: 5173 }, build: { chunkSizeWarningLimit: 1200, rollupOptions: { input: { main: 'index.html', admin: 'admin/index.html' } } } });
