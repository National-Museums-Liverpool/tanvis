import { clearElement } from '../utils/dom.js';
import { getLatestControlEvent, subscribeToControl } from '../controls/controlBus.js';
import { normalizeErrorMessage } from '../utils/apiError.js';
import { createVisStatusReporter } from '../utils/visStatus.js';
import { fetchJson, getListData, resolveResourceUrl } from '../utils/api.js';
import { applyTaxonOccurrenceFilter, fetchTaxonInfo } from '../utils/taxonOccurrenceQuery.js';
import { renderLeafletAtlasMap } from './map/leafletBackend.js';
import { renderStaticAtlasMap } from './map/staticBackend.js';
import { normalizeRegionContractValue } from '../controls/regionControls.js';
import { ensureSharedStyles } from '../styles/sharedStyles.js';
import {
  createMapTypeSwitchControl,
  createDownloadButton,
  createControlsRow,
  ensureMapControlsContainer,
  normalizeMapTypeMode,
  resolveActiveMapType
} from './map/mapTypeSwitchControl.js';
import { D3_DEPENDENCY_MESSAGE, resolveColours } from '../utils/colourMapDots.js';
import { resolveApiBase } from '../config/apiBase.js';

const OCCURRENCES_RESOURCE = 'occurrences';
const OCCURRENCES_MAP_TYPE_KEY = 'occurrences';
const SPECIES_MAP_DATA_APPLIED_EVENT = 'species-map-data-applied';
const DEFAULT_PAGE_LIMIT = 10000;

function shouldLogSpeciesMapDebug() {
  if (typeof window === 'undefined') {
    return false;
  }

  if (window.__tanvisSpeciesMapDebug === true) {
    return true;
  }

  const searchParams = new URLSearchParams(window.location?.search || '');
  return searchParams.get('tanvisDebug') === 'species-map';
}

function logSpeciesMapDebug(message, details = {}) {
  if (!shouldLogSpeciesMapDebug()) {
    return;
  }

  console.log('[species-map]', message, details);
}

export function createSpeciesMapAdapter() {
  return {
    name: 'species-map',
    render(element, config) {
      const effectiveRegion = getEffectiveRegion(config);
      const normalizedRegion = normalizeRegionContractValue(effectiveRegion);
      const renderConfig = {
        ...config,
        region: normalizedRegion
      };
      element.__tanvisSpeciesMapConfig = {
        ...renderConfig,
        reuseExistingMap: false,
        forceCreateMap: false,
        reuseOccurrenceData: false
      };
      const taxonIdSourceId = renderConfig.taxonIdSource || '';
      const shouldPreserveTaxonIdSourceSubscription = Boolean(
        element.__tanvisTaxonIdSourceCleanup &&
        element.__tanvisTaxonIdSourceId === taxonIdSourceId
      );
      const shouldPreserveControlSubscription = Boolean(
        element.__tanvisControlCleanup &&
        element.__tanvisControlId === renderConfig.control
      );
      if (!shouldPreserveTaxonIdSourceSubscription) {
        clearTaxonIdSourceSubscription(element);
      }
      if (!shouldPreserveControlSubscription) {
        clearControlSubscription(element);
      }

      const status = createVisStatusReporter(element);
      updateSpeciesMapDataProviders(element, []);
      const existingMap = element.__tanvisSpeciesMapInstance;
      const shouldReuseExistingMap = Boolean(
        config.reuseExistingMap && existingMap && !config.forceCreateMap
      );
      status.showInfo('Loading...');

      const currentSpeciesFromElement = element.dataset.visTaxonid || '';
      const speciesCode = currentSpeciesFromElement || renderConfig.species || renderConfig.taxonId || '';
      const apiBase = resolveApiBase();
      const regionValue = normalizeRegionContractValue(renderConfig.region ?? '');
      const cachedOccurrenceRows = element.__tanvisSpeciesMapOccurrenceRows;
      const cachedOccurrenceContext = element.__tanvisSpeciesMapOccurrenceContext;
      const canReuseOccurrenceData = Boolean(
        config.reuseOccurrenceData &&
        Array.isArray(cachedOccurrenceRows) &&
        cachedOccurrenceContext?.speciesCode === speciesCode &&
        cachedOccurrenceContext?.region === regionValue &&
        cachedOccurrenceContext?.startYear === renderConfig.startYear &&
        cachedOccurrenceContext?.endYear === renderConfig.endYear &&
        cachedOccurrenceContext?.apiBase === apiBase
      );

      logSpeciesMapDebug('render:start', {
        loadId: (element.__tanvisSpeciesMapLoadId || 0) + 1,
        region: regionValue,
        species: speciesCode,
        control: renderConfig.control || '',
        reuseExistingMap: shouldReuseExistingMap,
        forceCreateMap: Boolean(config.forceCreateMap)
      });

      if (!hasD3Dependency()) {
        status.showError(D3_DEPENDENCY_MESSAGE);
        return;
      }
      const taxonGroupExternalKey = getEffectiveTaxonGroup(renderConfig);
      const loadId = (element.__tanvisSpeciesMapLoadId || 0) + 1;
      element.__tanvisSpeciesMapLoadId = loadId;
      element.dataset.visRegion = renderConfig.region;
      element.dataset.visTaxonGroup = taxonGroupExternalKey;
      element.dataset.visTaxonid = speciesCode;

      if (renderConfig.control) {
        if (!shouldPreserveControlSubscription) {
          const controlBusCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event) {
              return;
            }

            const currentConfig = element.__tanvisSpeciesMapConfig || renderConfig;
            if (event.type === 'year-range-change') {
              const startYear = normalizeSpeciesMapYear(event.startYear);
              const endYear = normalizeSpeciesMapYear(event.endYear);
              if (startYear === undefined || endYear === undefined) {
                console.error('Ignoring invalid year-range-change event for species map', event);
                return;
              }

              if (startYear === currentConfig.startYear && endYear === currentConfig.endYear) {
                return;
              }

              createSpeciesMapAdapter().render(element, {
                ...currentConfig,
                startYear,
                endYear,
                taxonId: element.dataset.visTaxonid || currentConfig.taxonId
              });
              return;
            }

            if (event.type !== 'region-change') {
              return;
            }

            const nextRegion = getEffectiveRegion(currentConfig);
            const currentRegion = normalizeRegionContractValue(element.dataset.visRegion);
            if (nextRegion === currentRegion) {
              return;
            }

            element.dataset.visRegion = nextRegion;
            logSpeciesMapDebug('control:region-change', {
              region: nextRegion,
              control: renderConfig.control || ''
            });
            createSpeciesMapAdapter().render(element, {
              ...currentConfig,
              region: nextRegion
            });
          });

          element.__tanvisControlCleanup = () => {
            controlBusCleanup?.();
          };
          element.__tanvisControlId = renderConfig.control;
        }
      }

      if (renderConfig.taxonIdSource) {
        if (!shouldPreserveTaxonIdSourceSubscription) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource(taxonIdSourceId, (speciesId) => {
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            const currentConfig = element.__tanvisSpeciesMapConfig || renderConfig;
            element.dataset.visTaxonid = speciesId;
            createSpeciesMapAdapter().render(element, {
              ...currentConfig,
              species: speciesId,
              taxonId: speciesId,
              reuseExistingMap: true
            });
          });
          element.__tanvisTaxonIdSourceId = taxonIdSourceId;
        }
      }

      let map = existingMap;
      let mapContainer = element.__tanvisSpeciesMapContainer || null;

      if (!mapContainer || !mapContainer.isConnected) {
        mapContainer = document.createElement('div');
        mapContainer.dataset.tanvisSpeciesMap = 'map';
        element.appendChild(mapContainer);
      }

      if (!shouldReuseExistingMap) {
        clearElement(mapContainer);
        map = null;
      }

      element.__tanvisSpeciesMapContainer = mapContainer;
      status.clear();

      try {
        if (!map || !shouldReuseExistingMap) {
          map = renderMapBackend(mapContainer, renderConfig, element, element.__tanvisSpeciesMapOccurrenceRows || []);
          element.__tanvisSpeciesMapInstance = map;
        }

        logSpeciesMapDebug('render:map-ready', {
          loadId,
          region: renderConfig.region ?? '',
          species: speciesCode,
          reusedExistingMap: shouldReuseExistingMap,
          hasMapInstance: Boolean(map)
        });
      } catch (error) {
        if (element.__tanvisSpeciesMapLoadId !== loadId) {
          return;
        }

        clearElement(element);
        status.showError(normalizeErrorMessage(error, 'Failed to render species map'));
        return;
      }

      showMapDataBusyIndicator(mapContainer, loadId);

      logSpeciesMapDebug('fetch:start', {
        loadId,
        region: renderConfig.region ?? '',
        species: speciesCode
      });

      if (canReuseOccurrenceData) {
        element.__tanvisSpeciesRank = cachedOccurrenceContext.rank ?? null;
        updateSpeciesMapDataProviders(element, cachedOccurrenceRows);
        try {
          applyOccurrenceDataToMap(map, cachedOccurrenceRows, {
            loadId,
            region: renderConfig.region ?? '',
            species: speciesCode,
            mapInstanceId: map?.__tanvisMapInstanceId,
            mapRegion: map?.__tanvisMapRegion,
            elementId: element.id,
            eventTarget: element
          });
          updateSpeciesMapDateRangeLabel(element, renderConfig.startYear, renderConfig.endYear);
        } finally {
          hideMapDataBusyIndicator(mapContainer, loadId);
        }
        return;
      }

      const loadSpeciesMapData = async () => {
        let taxonInfo = null;
        try {
          console.log('Fetching taxon info for species code:', speciesCode);
          taxonInfo = await fetchTaxonInfo(apiBase, speciesCode);
        } catch (error) {
          logSpeciesMapDebug('taxon-rank:error', {
            species: speciesCode,
            error: normalizeErrorMessage(error, 'Failed to load taxon rank')
          });
        }

        console.log('Fetched taxon info 2:', taxonInfo);

        if (element.__tanvisSpeciesMapLoadId !== loadId) {
          hideMapDataBusyIndicator(mapContainer, loadId);
          return;
        }

        element.__tanvisSpeciesRank = taxonInfo?.rank ?? null;

        try {
          const rows = await fetchSpeciesOccurrences({
            apiBase,
            speciesCode,
            region: renderConfig.region,
            taxonInfo,
            startYear: renderConfig.startYear,
            endYear: renderConfig.endYear
          });

          if (element.__tanvisSpeciesMapLoadId !== loadId) {
            logSpeciesMapDebug('fetch:ignored-stale-response', {
              loadId,
              region: renderConfig.region ?? '',
              species: speciesCode
            });
            return;
          }

          const occurrenceRows = Array.isArray(rows) ? rows : [];
          element.__tanvisSpeciesMapOccurrenceRows = occurrenceRows;
          updateSpeciesMapDataProviders(element, occurrenceRows);
          element.__tanvisSpeciesMapOccurrenceContext = {
            apiBase,
            speciesCode,
            region: regionValue,
            startYear: renderConfig.startYear,
            endYear: renderConfig.endYear,
            rank: taxonInfo?.rank ?? null
          };

          logSpeciesMapDebug('fetch:resolved', {
            loadId,
            region: renderConfig.region ?? '',
            species: speciesCode,
            rowCount: occurrenceRows.length
          });

          logSpeciesMapDebug('adapter:apply-data', {
            loadId,
            region: renderConfig.region ?? '',
            species: speciesCode,
            mapInstanceId: map?.__tanvisMapInstanceId,
            mapRegion: map?.__tanvisMapRegion,
            elementId: element.id
          });

          applyOccurrenceDataToMap(map, occurrenceRows, {
            loadId,
            region: renderConfig.region ?? '',
            species: speciesCode,
            mapInstanceId: map?.__tanvisMapInstanceId,
            mapRegion: map?.__tanvisMapRegion,
            elementId: element.id,
            eventTarget: element
          });
          updateSpeciesMapDateRangeLabel(element, renderConfig.startYear, renderConfig.endYear);
        } catch (error) {
          if (element.__tanvisSpeciesMapLoadId !== loadId) {
            return;
          }

          logSpeciesMapDebug('fetch:error', {
            loadId,
            region: renderConfig.region ?? '',
            species: speciesCode,
            error: normalizeErrorMessage(error, 'Failed to render species map')
          });
          console.error('[species-map] failed to fetch occurrences:', error);
          status.showError(normalizeErrorMessage(error, 'Failed to render species map'));
        } finally {
          hideMapDataBusyIndicator(mapContainer, loadId);
        }
      };

      void loadSpeciesMapData();
    }
  };
}

function showMapDataBusyIndicator(mapContainer, loadId) {
  ensureSharedStyles();
  mapContainer.classList.add('tanvis-map-data-container');
  const mapSurface = mapContainer.querySelector('#leafletMap') || mapContainer.querySelector('svg') || mapContainer;

  let indicator = mapContainer.querySelector('[data-tanvis-map-loading]');
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.className = 'tanvis-map-loading';
    indicator.dataset.tanvisMapLoading = '';
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-live', 'polite');

    const content = document.createElement('div');
    content.className = 'tanvis-map-loading-indicator';

    const spinner = document.createElement('span');
    spinner.className = 'tanvis-map-loading-spinner';
    spinner.setAttribute('aria-hidden', 'true');

    const label = document.createElement('span');
    label.textContent = 'Loading occurrence data...';

    content.append(spinner, label);
    indicator.appendChild(content);
    mapContainer.appendChild(indicator);
  }

  indicator.dataset.loadId = String(loadId);
  indicator.dataset.mapTarget = mapSurface.id || mapSurface.tagName.toLowerCase();

  if (indicator.__tanvisPositionIndicator) {
    window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
  }

  const positionIndicator = () => {
    if (!mapSurface.isConnected || !mapContainer.isConnected) {
      return;
    }

    const surfaceBounds = mapSurface.getBoundingClientRect();
    const containerBounds = mapContainer.getBoundingClientRect();
    indicator.style.left = `${surfaceBounds.left - containerBounds.left}px`;
    indicator.style.top = `${surfaceBounds.top - containerBounds.top}px`;
    indicator.style.width = `${surfaceBounds.width}px`;
    indicator.style.height = `${surfaceBounds.height}px`;
  };

  indicator.__tanvisPositionIndicator = positionIndicator;
  positionIndicator();
  window.addEventListener('resize', positionIndicator);
}

function hideMapDataBusyIndicator(mapContainer, loadId) {
  const indicator = mapContainer.querySelector('[data-tanvis-map-loading]');
  if (indicator?.dataset.loadId === String(loadId)) {
    if (indicator.__tanvisPositionIndicator) {
      window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
    }
    indicator.remove();
  }
}

function hasD3Dependency() {
  return typeof globalThis.d3 !== 'undefined' || typeof globalThis.window?.d3 !== 'undefined';
}

function renderMapBackend(element, config, hostElement, previousRows = []) {
  const mapTypeMode = normalizeMapTypeMode(config.mapType);
  const shouldShowMapTypeSwitch = mapTypeMode === 'switch'
    || hostElement?.dataset?.tanvisSpeciesMapControlMode === 'switch'
    || element?.dataset?.tanvisSpeciesMapControlMode === 'switch';
  const activeMapType = resolveActiveMapType(element, mapTypeMode, 'tanvisSpeciesMapActiveMapType');
  const pointOpacity = activeMapType === 'leaflet' ? 0.7 : 1;
  const dotStyleOptions = getDotStyleOptions(config, hostElement);
  // Rows for this specific map instance - kept off the module scope so
  // concurrent maps (and tests) never clobber each other's occurrence data.
  // Seeded with the host element's last-known rows so the map keeps showing
  // previous data while a new fetch (e.g. after an region/taxon change) is pending.
  const occurrenceState = { rows: previousRows };
  const mapTypesSel = {
    [OCCURRENCES_MAP_TYPE_KEY]: () => createOccurrenceData(occurrenceState.rows, pointOpacity, dotStyleOptions),
  };
  const onMapClick = (gridReference) => dispatchTetradClicked(hostElement, gridReference);

  let map;

  if (activeMapType === 'leaflet') {
    map = renderLeafletAtlasMap(element, config, {
      idPrefix: 'tanvis-species-map',
      errorMessage: 'Failed to render species map',
      mapTypesSel,
      mapTypesKey: OCCURRENCES_MAP_TYPE_KEY,
      onclick: onMapClick
    });
  } else {
    map = renderStaticAtlasMap(element, config, {
      idPrefix: 'tanvis-species-map',
      errorMessage: 'Failed to render species map',
      mapTypesSel,
      mapTypesKey: OCCURRENCES_MAP_TYPE_KEY,
      onclick: onMapClick,
      subscribeToRegionControl: false
    });
  }

  if (map) {
    map.__tanvisOccurrenceState = occurrenceState;
  }

  if (shouldShowMapTypeSwitch) {
    element.dataset.tanvisSpeciesMapControlMode = 'switch';
    if (hostElement) {
      hostElement.dataset.tanvisSpeciesMapControlMode = 'switch';
    }
  } else {
    delete element.dataset.tanvisSpeciesMapControlMode;
    if (hostElement) {
      delete hostElement.dataset.tanvisSpeciesMapControlMode;
    }
  }

  renderMapControlGroup(element, {
    map,
    activeMapType,
    showMapTypeSwitch: shouldShowMapTypeSwitch,
    showDownloadButton: config.downloadButton === true,
    onMapTypeChange: (nextMapType) => {
      element.dataset.tanvisSpeciesMapActiveMapType = nextMapType;
      if (hostElement) {
        hostElement.dataset.tanvisSpeciesMapActiveMapType = nextMapType;
      }

      createSpeciesMapAdapter().render(hostElement, {
        ...config,
        region: hostElement?.dataset?.visRegion || config.region,
        species: hostElement?.dataset?.visTaxonid || config.species || config.taxonId,
        mapType: 'switch',
        taxonIdSource: config.taxonIdSource,
        control: config.control,
        forceCreateMap: true,
        reuseOccurrenceData: true
      });
    }
  });

  return map;
}

function dispatchTetradClicked(element, gridReference) {
  if (!element || typeof element.dispatchEvent !== 'function') {
    return;
  }

  element.dispatchEvent(new CustomEvent('tetrad-clicked', {
    detail: {
      gridReference,
      taxonId: element.dataset.visTaxonid || ''
    },
    bubbles: true
  }));
}

function renderMapControlGroup(mapElement, options) {
  if (typeof document === 'undefined') {
    return;
  }

  ensureSharedStyles();
  const hostElement = mapElement.parentElement;
  if (!hostElement) {
    return;
  }

  const controls = ensureMapControlsContainer(hostElement);
  clearElement(controls);

  const showDownloadButton = options.showDownloadButton && options.activeMapType === 'static';

  if (!options.showMapTypeSwitch && !showDownloadButton) {
    controls.remove();
    return;
  }

  const rowChildren = [];
  if (options.showMapTypeSwitch) {
    rowChildren.push(createMapTypeSwitchControl({
      mapElement,
      activeMapType: options.activeMapType,
      onChange: options.onMapTypeChange,
      fallbackId: 'tanvis-species-map'
    }));
  }

  if (showDownloadButton) {
    rowChildren.push(createDownloadButton({
      map: options.map,
      getDataProviders: () => hostElement.__tanvisSpeciesMapDataProviders,
      getDateRangeText: () => hostElement.querySelector('[data-tanvis-species-map-date-range]')?.textContent
    }));
  }

  controls.appendChild(createControlsRow(rowChildren));
}

function clearControlSubscription(element) {
  const cleanup = element?.__tanvisControlCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }

  delete element.__tanvisControlCleanup;
  delete element.__tanvisControlId;
}

function clearTaxonIdSourceSubscription(element) {
  const cleanup = element?.__tanvisTaxonIdSourceCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }

  delete element.__tanvisTaxonIdSourceCleanup;
  delete element.__tanvisTaxonIdSourceId;
}

function subscribeToTaxonIdSource(taxonIdSourceId, onSpeciesSelected) {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const taxonIdSourceElement = document.getElementById(taxonIdSourceId);
  if (!taxonIdSourceElement) {
    return undefined;
  }

  const onRowSelected = (event) => {
    const speciesId = event?.detail?.speciesId;
    if (typeof speciesId !== 'string' || !speciesId.trim()) {
      return;
    }

    onSpeciesSelected(speciesId.trim());
  };

  taxonIdSourceElement.addEventListener('taxon-identified', onRowSelected);
  return () => {
    taxonIdSourceElement.removeEventListener('taxon-identified', onRowSelected);
  };
}

function getDotStyleOptions(config = {}, hostElement) {
  if (!hostElement || typeof hostElement.dataset !== 'object') {
    return {
      dotColour: config.dotColour || '',
      transformation: config.transformation || '',
      shape: config.dotShape || 'circle'
    };
  }

  return {
    dotColour: config.dotColour ?? hostElement.dataset.visDotColour ?? '',
    transformation: config.transformation ?? hostElement.dataset.visTransformation ?? '',
    shape: config.dotShape ?? hostElement.dataset.visDotShape ?? 'circle'
  };
}

export function applyOccurrenceDataToMap(map, occurrenceRows = [], context = {}) {
  const rows = Array.isArray(occurrenceRows) ? occurrenceRows : [];

  if (map) {
    map.__tanvisOccurrenceState = map.__tanvisOccurrenceState || { rows: [] };
    map.__tanvisOccurrenceState.rows = rows;
  }

  logSpeciesMapDebug('map:apply-data', {
    ...context,
    rowCount: rows.length
  });

  if (!map || typeof map.setMapType !== 'function' || typeof map.redrawMap !== 'function') {
    logSpeciesMapDebug('map:skipped', { ...context, rowCount: rows.length });
    return;
  }

  logSpeciesMapDebug('map:redraw', {
    ...context,
    rowCount: rows.length,
    mapInstanceId: map?.__tanvisMapInstanceId,
    mapRegion: map?.__tanvisMapRegion,
    elementId: map?.__tanvisMapElementId
  });
  map.setMapType(OCCURRENCES_MAP_TYPE_KEY);

  map.redrawMap();

  if (typeof context.eventTarget?.dispatchEvent === 'function') {
    context.eventTarget.dispatchEvent(new CustomEvent(SPECIES_MAP_DATA_APPLIED_EVENT, {
      detail: {
        taxonId: context.species || '',
        region: context.region || ''
      },
      bubbles: true
    }));
  }

  return map;
}

function getEffectiveRegion(config) {
  if (!config.control) {
    return normalizeRegionContractValue(config.region);
  }

  if (typeof document === 'undefined') {
    return normalizeRegionContractValue(config.region);
  }

  const controlElement = document.getElementById(config.control);
  const controlRegionValue = controlElement?.dataset?.visRegion;
  const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
  if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
    return normalizedControlRegionValue;
  }

  const latestEvent = getLatestControlEvent(config.control);
  if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
    return normalizeRegionContractValue(latestEvent.region);
  }

  return normalizeRegionContractValue(config.region);
}

function getEffectiveTaxonGroup(config) {
  if (!config.control || typeof document === 'undefined') {
    return '';
  }

  const controlElement = document.getElementById(config.control);
  return controlElement?.dataset?.visTaxonGroup || '';
}

async function fetchSpeciesOccurrences({ apiBase, speciesCode, region, taxonInfo, startYear, endYear }) {
  if (!speciesCode) {
    return [];
  }

  const resourceUrl = resolveResourceUrl(apiBase, OCCURRENCES_RESOURCE);
  const rows = [];
  let offset = 0;

  while (true) {
    const pageUrl = new URL(resourceUrl.toString());
    applyTaxonOccurrenceFilter(pageUrl, speciesCode, taxonInfo);

    if (region) {
      pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
    }

    const startDate = formatSpeciesMapDateBoundary(startYear, '01-01');
    const endDate = formatSpeciesMapDateBoundary(endYear, '12-31');
    if (startDate) {
      pageUrl.searchParams.set('from_date[gte]', startDate);
    }
    if (endDate) {
      pageUrl.searchParams.set('to_date[lte]', endDate);
    }

    pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT));
    pageUrl.searchParams.set('offset', String(offset));

    const payload = await fetchJson(pageUrl.toString(), 'Failed to load occurrences');
    const pageRows = getListData(payload);
    rows.push(...pageRows);

    if (pageRows.length < DEFAULT_PAGE_LIMIT) {
      break;
    }

    offset += DEFAULT_PAGE_LIMIT;
  }

  return rows;
}

function formatSpeciesMapDateBoundary(value, monthAndDay) {
  const year = normalizeSpeciesMapYear(value);
  return year === undefined ? undefined : `${year}-${monthAndDay}`;
}

function normalizeSpeciesMapYear(value) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const year = Number(value);
  return Number.isInteger(year) && year >= 1000 && year <= 3000
    ? year
    : undefined;
}

function updateSpeciesMapDateRangeLabel(element, startYear, endYear) {
  let label = element.querySelector('[data-tanvis-species-map-date-range]');
  if (!label) {
    label = document.createElement('small');
    label.dataset.tanvisSpeciesMapDateRange = '';
    label.className = 'tanvis-species-map-date-range';
  }

  const mapContainer = element.__tanvisSpeciesMapContainer;
  if (mapContainer?.parentNode === element) {
    element.insertBefore(label, mapContainer.nextSibling);
  } else {
    element.appendChild(label);
  }

  const startDate = formatSpeciesMapDateBoundary(startYear, '01-01');
  const endDate = formatSpeciesMapDateBoundary(endYear, '12-31');
  if (startDate && endDate) {
    label.textContent = `Records shown: ${startDate} to ${endDate}`;
  } else if (startDate) {
    label.textContent = `Records shown from ${startDate} onwards`;
  } else if (endDate) {
    label.textContent = `Records shown through ${endDate}`;
  } else {
    label.textContent = 'Records shown for all dates';
  }
}

function updateSpeciesMapDataProviders(element, rows) {
  const dataProviders = [...new Set(
    rows
      .map((row) => typeof row?.data_provider_name === 'string' ? row.data_provider_name.trim() : '')
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));

  element.__tanvisSpeciesMapDataProviders = dataProviders;
  element.dispatchEvent(new CustomEvent('data-providers-updated', {
    detail: { dataProviders }
  }));
}

export function createOccurrenceData(rows = [], opacity = 1, options = {}) {
  return new Promise(function (resolve) {
    const { dotColour = '', transformation = '', shape = 'circle' } = options || {};

    if (!hasD3Dependency()) {
      throw new Error(D3_DEPENDENCY_MESSAGE);
    }

    // rows contains occurrence data which obviously can include many
    // records for a single grid reference. So we need to convert this to
    // have one record per grid reference, with the number of occurrences 
    // for each grid reference. This is done by grouping the data by grid 
    // reference and counting the occurrences.
    let recs = [];
    (Array.isArray(rows) ? rows : []).forEach(r => {
      // Filter out records with no grid reference
      if (!r.grid_ref_2km) {
        return;
      } 

      // Filter out records with invalid tetrad grid reference
      if (!/^[A-HJ-Z]{2}\d{2}[A-NP-Z]$/.test(r.grid_ref_2km)) {
        return;
      }

      const existing = recs.find(item => item.gr === r.grid_ref_2km);
      if (existing) {
        existing.val += 1;
      } else {
        recs.push({ 
          gr: r.grid_ref_2km, 
          val: 1
        });
      }
    });

    // Enrich with colour and caption
    recs.forEach(r => {
      r.caption = `${r.gr}: ${r.val} records`;
    });

    const resolvedTransform = transformation || '';
    const resolvedColourScale = dotColour || 'black';
    recs = resolveColours(recs, resolvedTransform, resolvedColourScale);

    resolve({ records: recs, size: 1, precision: 2000, shape, opacity });
  });
}

