import type {Map as MapLibreMap} from 'maplibre-gl';
import {OPENFREEMAP_ATTRIBUTION} from '../layers/base-layer-settings';

const BUILDING_LAYER = 'iris-3d-buildings';
const BUILDING_SOURCE = 'iris-building-source';

/** The map owns the control and its session-only tilt. Styles can be replaced while it is active. */
export function installMapLibreBuildings(map: MapLibreMap): (drawing: boolean) => void {
  const controls = document.createElement('div');
  controls.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'iitc-iris-map-camera-mode';
  button.setAttribute('aria-label', '3D buildings');
  controls.append(button);
  const compass = document.createElement('button');
  compass.type = 'button';
  compass.className = 'maplibregl-ctrl-compass';
  compass.title = 'Reset north';
  compass.setAttribute('aria-label', 'Reset north');
  const compassIcon = document.createElement('span');
  compassIcon.className = 'maplibregl-ctrl-icon';
  compassIcon.setAttribute('aria-hidden', 'true');
  compass.append(compassIcon);
  let enabled = false;
  let drawing = false;

  function syncBuildings(): void {
    // The IRIS layers are installed after each basemap's style has loaded.
    if (!map.getLayer('tile-debug-fill')) return;
    if (!enabled) {
      if (map.getLayer(BUILDING_LAYER)) map.removeLayer(BUILDING_LAYER);
      if (map.getSource(BUILDING_SOURCE)) map.removeSource(BUILDING_SOURCE);
      return;
    }
    if (map.getLayer(BUILDING_LAYER)) return;
    if (!map.getSource(BUILDING_SOURCE)) map.addSource(BUILDING_SOURCE, {
      type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: OPENFREEMAP_ATTRIBUTION,
    });
    map.addLayer({
      id: BUILDING_LAYER, type: 'fill-extrusion', source: BUILDING_SOURCE, 'source-layer': 'building', minzoom: 15,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': '#9ca7ad',
        'fill-extrusion-opacity': 0.6,
        'fill-extrusion-height': ['number', ['get', 'render_height'], 0],
        'fill-extrusion-base': ['number', ['get', 'render_min_height'], 0],
      },
    }, 'tile-debug-fill');
  }

  function updateButton(): void {
    button.textContent = enabled ? '2D' : '3D';
    button.title = enabled ? 'Return to the overhead view' : 'Tilt and turn the map. Ctrl-drag or use two fingers.';
    button.setAttribute('aria-pressed', String(enabled));
    if (enabled) controls.append(compass);
    else compass.remove();
  }

  function syncGestures(): void {
    const interactiveCamera = enabled && !drawing;
    compass.disabled = drawing;
    if (interactiveCamera) {
      map.dragRotate.enable();
      map.touchZoomRotate.enableRotation();
      map.touchPitch.enable();
      map.keyboard.enableRotation();
    } else {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
      map.touchPitch.disable();
      map.keyboard.disableRotation();
    }
  }

  // MapLibre also rotates on right-drag. Keep that button available for IRIS context menus.
  const keepRightButtonForContext = (event: MouseEvent): void => {
    if (event.button === 2) event.stopPropagation();
  };
  const turnCompass = (): void => { compassIcon.style.transform = `rotate(${-map.getBearing()}deg)`; };
  const resetNorth = (): void => { map.resetNorth(); };
  const toggle = (): void => {
    enabled = !enabled;
    updateButton();
    syncGestures();
    syncBuildings();
    map.easeTo(enabled ? {pitch: 40, duration: 300} : {pitch: 0, bearing: 0, duration: 300});
  };
  const canvas = map.getCanvasContainer();
  map.addControl({
    onAdd: () => {
      updateButton();
      syncGestures();
      button.addEventListener('click', toggle);
      compass.addEventListener('click', resetNorth);
      canvas.addEventListener('mousedown', keepRightButtonForContext, true);
      map.on('style.load', syncBuildings);
      map.on('rotate', turnCompass);
      return controls;
    },
    onRemove: () => {
      button.removeEventListener('click', toggle);
      compass.removeEventListener('click', resetNorth);
      canvas.removeEventListener('mousedown', keepRightButtonForContext, true);
      map.off('style.load', syncBuildings);
      map.off('rotate', turnCompass);
      controls.remove();
    },
  }, 'top-right');
  return active => {
    if (drawing === active) return;
    drawing = active;
    syncGestures();
  };
}
