import { defineConfig } from 'vite';
import { resolve } from 'path';

const PLAY_ALIASES: Record<string, string> = {
  onightdivine: 'ONightDivine',
  '2026': 'ONightDivine',
  '2025xmastour': '2025XMasTour',
  '2025': '2025XMasTour',
};

const rawPlay = (process.env.PLAY || process.env.VITE_PLAY || 'ONightDivine').trim();
const activePlay = PLAY_ALIASES[rawPlay.toLowerCase()] || rawPlay;
const openTarget = `/shared/control.html?play=${encodeURIComponent(activePlay)}`;

export default defineConfig({
  root: '.',
  base: './',
  publicDir: 'src/assets',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    open: openTarget,
    proxy: {
      '/caldav-proxy': {
        target: 'https://caldav.icloud.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/caldav-proxy/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            // Forward the authorization header
            proxyReq.setHeader('Host', 'caldav.icloud.com');
          });
        }
      }
    }
  },
  preview: {
    host: '127.0.0.1',
    port: 4175,
    strictPort: true
  },
  optimizeDeps: {
    // Limit dependency scan to our app pages so Vite does not crawl the entire user profile for *.html
    entries: [
      resolve(__dirname, 'index.html'),
      resolve(__dirname, 'shared/control.html'),
      resolve(__dirname, '2025XMasTour/room1.html'),
      resolve(__dirname, '2025XMasTour/room2.html'),
      resolve(__dirname, '2025XMasTour/room3.html'),
      resolve(__dirname, '2025XMasTour/room4.html'),
      resolve(__dirname, '2025XMasTour/room5.html'),
      resolve(__dirname, '2025XMasTour/timing.html'),
      resolve(__dirname, '2025XMasTour/spotify.html'),
      resolve(__dirname, 'ONightDivine/index.html'),
      resolve(__dirname, 'ONightDivine/intro.html'),
      resolve(__dirname, 'ONightDivine/title.html'),
      resolve(__dirname, 'ONightDivine/script.html'),
      resolve(__dirname, 'ONightDivine/scene1.html'),
      resolve(__dirname, 'ONightDivine/scene2.html'),
      resolve(__dirname, 'ONightDivine/scene3.html'),
      resolve(__dirname, 'ONightDivine/scene4.html'),
      resolve(__dirname, 'ONightDivine/scene5.html'),
      resolve(__dirname, 'ONightDivine/scene6.html'),
      resolve(__dirname, 'ONightDivine/scene7.html'),
      resolve(__dirname, 'ONightDivine/song1-amazing-grace.html'),
      resolve(__dirname, 'ONightDivine/song2-emmanuel.html'),
      resolve(__dirname, 'ONightDivine/song3-joy-to-the-world.html'),
      resolve(__dirname, 'ONightDivine/song4-silent-night.html')
    ]
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        control: resolve(__dirname, 'shared/control.html'),
        room1: resolve(__dirname, '2025XMasTour/room1.html'),
        room2: resolve(__dirname, '2025XMasTour/room2.html'),
        room3: resolve(__dirname, '2025XMasTour/room3.html'),
        room4: resolve(__dirname, '2025XMasTour/room4.html'),
        room5: resolve(__dirname, '2025XMasTour/room5.html'),
        timing: resolve(__dirname, '2025XMasTour/timing.html'),
        spotify: resolve(__dirname, '2025XMasTour/spotify.html'),
        onightdivineIndex: resolve(__dirname, 'ONightDivine/index.html'),
        onightdivineIntro: resolve(__dirname, 'ONightDivine/intro.html'),
        onightdivineTitle: resolve(__dirname, 'ONightDivine/title.html'),
        onightdivineScript: resolve(__dirname, 'ONightDivine/script.html'),
        onightdivineScene1: resolve(__dirname, 'ONightDivine/scene1.html'),
        onightdivineScene2: resolve(__dirname, 'ONightDivine/scene2.html'),
        onightdivineScene3: resolve(__dirname, 'ONightDivine/scene3.html'),
        onightdivineScene4: resolve(__dirname, 'ONightDivine/scene4.html'),
        onightdivineScene5: resolve(__dirname, 'ONightDivine/scene5.html'),
        onightdivineScene6: resolve(__dirname, 'ONightDivine/scene6.html'),
        onightdivineScene7: resolve(__dirname, 'ONightDivine/scene7.html'),
        onightdivineSong1: resolve(__dirname, 'ONightDivine/song1-amazing-grace.html'),
        onightdivineSong2: resolve(__dirname, 'ONightDivine/song2-emmanuel.html'),
        onightdivineSong3: resolve(__dirname, 'ONightDivine/song3-joy-to-the-world.html'),
        onightdivineSong4: resolve(__dirname, 'ONightDivine/song4-silent-night.html')
      }
    }
  }
});
