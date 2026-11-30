import { clearElement } from '../../utils/dom.js';
import { resolveAssetBase } from '../../config/assetBase.js';
import { normalizeErrorMessage } from '../../utils/apiError.js';
import { createVisStatusReporter, ensureStylesheetDependency } from '../../utils/visStatus.js';
import { ensureSharedStyles } from '../../styles/sharedStyles.js';
import {
  assignElementId,
  attachExpandResizeHandlers,
  clearControlSubscription,
  clearExpandResizeHandlers,
  calculateHeightFromBounds,
  getRegionBounds,
  getRegionCentroid,
  getRegionInitZoom,
  getBrcAtlasGlobal,
  getConfiguredWidth,
  getEffectiveRegion,
  parseOptionalPositiveNumber,
  resolveRegionSelectionKey,
  subscribeToRegionControl
} from './common.js';

const REGION_BOUNDARY_LAYER_NAME = 'Tanvis region boundary';
const REGION_BOUNDARY_KEYS = new Set(['gmlrc', 'lern', 'mb', 'record']);

export function renderLeafletAtlasMap(element, config, options = {}) {
  clearExpandResizeHandlers(element);
  clearControlSubscription(element);

  const status = createVisStatusReporter(element);
  clearElement(element);
  status.showInfo('Loading...');

  try {
    const brcAtlas = getBrcAtlasGlobal();

    if (!brcAtlas || typeof brcAtlas.leafletMap !== 'function') {
      throw new Error('BRC Atlas is not available. Include brcatlas.min.umd.js before Tanvis.');
    }

    if (typeof window === 'undefined' || typeof window.L === 'undefined') {
      throw new Error('Leaflet is not available. Include leaflet.js before using the Tanvis Leaflet mapping.');
    }

    const hasStylesheet = ensureStylesheetDependency(status, {
      libraryName: 'Leaflet',
      stylesheetHints: ['leaflet.css'],
      message: 'Leaflet stylesheet is missing. Include leaflet.css to ensure the map is styled correctly.'
    });

    const idPrefix = options.idPrefix || 'tanvis-leaflet-map';
    assignElementId(element, idPrefix);
    ensureMapTetradInfo(element);

    const effectiveRegion = getEffectiveRegion(config);
    const renderConfig = effectiveRegion === config.region
      ? config
      : {
          ...config,
          region: effectiveRegion
        };

    element.dataset.visRegion = renderConfig.region;

    const map = brcAtlas.leafletMap(createLeafletMapOptions(element, renderConfig, options));

    if (renderConfig.expand === true) {
      attachExpandResizeHandlers(element, renderConfig, map);
    }

    panToRegionCentroid(renderConfig.region, map);
    let activeBoundaryRegion = updateRegionBoundary(
      map,
      renderConfig.region,
      renderConfig.boundaries === true,
      null
    );


    if (map && typeof map.redrawMap === 'function') {
      map.redrawMap();
    }

    if (renderConfig.control) {
      element.__tanvisControlCleanup = subscribeToRegionControl(renderConfig.control, (region) => {
        if (region === element.dataset.visRegion) {
          return;
        }

        element.dataset.visRegion = region;
        panToRegionCentroid(region, map);
        activeBoundaryRegion = updateRegionBoundary(
          map,
          region,
          renderConfig.boundaries === true,
          activeBoundaryRegion
        );
      });
    }

    if (hasStylesheet) {
      status.clear();
    }
    return map;
  } catch (error) {
    clearElement(element);
    status.showError(normalizeErrorMessage(error, options.errorMessage || 'Failed to render slippy map'));
    return null;
  }
}

function updateRegionBoundary(map, region, enabled, activeRegion) {
  const regionKey = enabled ? resolveRegionSelectionKey(region) : null;
  const nextRegion = REGION_BOUNDARY_KEYS.has(regionKey) ? regionKey : null;

  if (nextRegion === activeRegion) {
    return activeRegion;
  }

  if (typeof map?.addGeojsonLayer !== 'function' || typeof map?.removeGeojsonLayer !== 'function') {
    throw new Error('BRC Atlas GeoJSON layer methods are unavailable.');
  }

  if (activeRegion) {
    map.removeGeojsonLayer(REGION_BOUNDARY_LAYER_NAME);
  }

  if (!nextRegion) {
    return null;
  }

  map.addGeojsonLayer({
    name: REGION_BOUNDARY_LAYER_NAME,
    url: `${resolveAssetBase()}data/vcs/simp-100.wgs84/${nextRegion}-100.geojson`,
    style: {
      color: 'blue',
      weight: 3,
      opacity: 0.65,
      fillOpacity: 0
    }
  });

  return nextRegion;
}

function createLeafletMapOptions(element, config, options) {
  const width = getConfiguredWidth(element, config);
  const explicitHeight = parseOptionalPositiveNumber(config.height);
  const selectedBounds = getRegionBounds(config.region);
  const height = explicitHeight ?? calculateHeightFromBounds(width, selectedBounds);
  const showBoundaries = config.boundaries === true;

  return {
    selector: `#${element.id}`,
    captionId: 'map-tetrad-info',
    showVcs: showBoundaries,
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(options?.mapTypesSel ? { mapTypesSel: options.mapTypesSel } : {}),
    ...(options?.mapTypesKey ? { mapTypesKey: options.mapTypesKey } : {}),
    ...(options?.onclick ? { onclick: options.onclick } : {}),
    basemapConfigs: [
      {
        name: 'OpenStreetMap',
        type: 'tileLayer',
        selected: true,
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        opts: {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }
      },
      {
        name: 'OpenTopoMap',
        type: 'tileLayer',
        selected: false,
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        opts: {
          maxZoom: 17,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)'
        }
      }
    ]
  };
}

function ensureMapTetradInfo(element) {
  if (typeof document === 'undefined') {
    return;
  }

  ensureSharedStyles();

  const parent = element?.parentElement;
  if (!parent) {
    return;
  }

  let info = document.getElementById('map-tetrad-info');
  if (!info) {
    info = document.createElement('div');
    info.id = 'map-tetrad-info';
  }

  info.setAttribute('data-placeholder', 'Tetrad information');
  ensureMapTetradInfoPlaceholderBehavior(info);
  parent.insertBefore(info, element);
}

function ensureMapTetradInfoPlaceholderBehavior(info) {
  if (!info) {
    return;
  }

  if (!info.__tanvisMapTetradInfoObserver) {
    const observer = new MutationObserver(() => {
      syncMapTetradInfoEmptyState(info);
    });

    observer.observe(info, {
      childList: true,
      subtree: true,
      characterData: true
    });

    info.__tanvisMapTetradInfoObserver = observer;
  }

  syncMapTetradInfoEmptyState(info);
}

function syncMapTetradInfoEmptyState(info) {
  const isEmpty = !String(info.textContent || '').trim();
  info.classList.toggle('tanvis-map-tetrad-info-empty', isEmpty);
}

function panToRegionCentroid(regionKey, map) {
  const centroid = getRegionCentroid(regionKey);
  const zoom = getRegionInitZoom(regionKey);
  const leafletMap = map?.lmap;

  if (!centroid || !leafletMap || typeof leafletMap.setView !== 'function') {
    return;
  }

  leafletMap.setView([centroid.lat, centroid.lon], zoom);
}

