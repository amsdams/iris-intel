import {defineConfig} from 'vite';
import {resolve} from 'path';

const buildModes = ['map-engine', 'leaflet-runtime', 'leaflet-raster', 'maplibre-runtime'];

export default defineConfig(({mode}) => ({
  base: './',
  worker: {
    format: 'iife',
    rollupOptions: {output: {entryFileNames: 'maplibre-worker.cjs'}},
  },
  resolve: {
    alias: {
      '@iris/iitc-core': resolve(__dirname, '../../packages/iitc-core/src'),
      ...(mode === 'leaflet-raster' ? {
        './map/layers/base-layer-controller': resolve(__dirname, 'src/map/layers/raster-base-layer-controller.ts'),
      } : {}),
    },
  },
  build: {
    outDir: buildModes.includes(mode) ? `build/${mode}` : 'dist',
    target: 'esnext',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, ({
        'maplibre-runtime': 'src/page-maplibre-runtime.ts',
        'map-engine': 'src/page-map-engine.ts',
      } as Record<string, string>)[mode] ?? 'src/page-map-runtime.ts'),
      name: 'IitcIrisPageMapRuntime',
      formats: ['iife'],
      fileName: () => 'page-map-runtime.js',
    },
    rollupOptions: {
      output: {
        banner: '(function(){',
        footer: '})();',
      },
    },
  },
  plugins: mode === 'leaflet-raster' || mode === 'maplibre-runtime' ? [{
    name: 'iris-map-engine-isolation',
    generateBundle() {
      const forbidden = mode === 'leaflet-raster' ? /\/(?:node_modules\/(?:maplibre-gl|@maplibre)|src\/map\/maplibre)\//
        : /\/(?:node_modules\/(?:leaflet|leaflet\.glify|@maplibre\/maplibre-gl-leaflet)|src\/map\/leaflet)\//;
      for (const id of this.getModuleIds()) {
        if (forbidden.test(id)) this.error(`Unexpected dependency in ${mode}: ${id}`);
      }
    },
  }] : [],
}));
