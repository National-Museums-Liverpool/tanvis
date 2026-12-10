import { createRadioGroup } from '../../controls/radioGroup.js';
import { resolveAssetBase } from '../../config/assetBase.js';
import { strToU8, zipSync } from 'fflate';

export function normalizeMapTypeMode(value) {
  const normalized = String(value || '').trim().toLowerCase();

  if (normalized === 'leaflet') {
    return 'leaflet';
  }

  if (normalized === 'switch') {
    return 'switch';
  }

  return 'static';
}

export function normalizeBaseMapType(value) {
  return String(value || '').trim().toLowerCase() === 'leaflet' ? 'leaflet' : 'static';
}

function getStoredBaseMapType(value) {
  const normalized = String(value || '').trim().toLowerCase();

  if (normalized === 'leaflet') {
    return 'leaflet';
  }

  if (normalized === 'static') {
    return 'static';
  }

  return '';
}

export function resolveActiveMapType(mapElement, mapTypeMode, datasetKey) {
  if (mapTypeMode !== 'switch') {
    return mapTypeMode;
  }

  const savedMapType = getStoredBaseMapType(getDatasetValue(mapElement, datasetKey));
  const fallbackMapType = getStoredBaseMapType(getDatasetValue(mapElement?.parentElement, datasetKey));
  const effectiveMapType = savedMapType || fallbackMapType || 'static';

  setDatasetValue(mapElement, datasetKey, effectiveMapType);
  if (!savedMapType && fallbackMapType && mapElement?.parentElement) {
    setDatasetValue(mapElement.parentElement, datasetKey, fallbackMapType);
  }

  return effectiveMapType;
}

export function ensureMapControlsContainer(hostElement, className = 'tanvis-grid-stats-map-controls') {
  for (const child of hostElement.children) {
    if (child.classList?.contains(className)) {
      return child;
    }
  }

  const controls = document.createElement('div');
  controls.className = className;
  hostElement.appendChild(controls);
  return controls;
}

export function createMapTypeSwitchControl({
  mapElement,
  activeMapType,
  onChange,
  fallbackId = 'tanvis-map',
  controlClassName = 'tanvis-grid-stats-map-type-switch'
}) {
  const group = createRadioGroup({
    name: getMapTypeSwitchName(mapElement, fallbackId),
    selectedValue: activeMapType,
    items: [
      { value: 'static', label: 'Static' },
      { value: 'leaflet', label: 'Leaflet' }
    ],
    onChange: (value) => {
      const nextMapType = normalizeBaseMapType(value);
      if (nextMapType === activeMapType) {
        return;
      }

      onChange(nextMapType);
    }
  });

  group.classList.add(controlClassName);
  return group;
}

function getMapTypeSwitchName(mapElement, fallbackId) {
  const base = mapElement.id || fallbackId;
  return `${base}-map-type-switch`;
}

export function createDownloadButton({
  map,
  getDataProviders,
  getDateRangeText,
  controlClassName = 'tanvis-map-download-button'
} = {}) {
  const basePath = resolveAssetBase();

  const button = document.createElement('button');
  button.type = 'button';
  button.className = controlClassName;
  button.textContent = 'Download';
  button.addEventListener('click', async () => {
    console.log('download');

    if (typeof map?.saveMap !== 'function') {
      return;
    }

    try {
      const dateRangeText = typeof getDateRangeText === 'function'
        ? String(getDateRangeText() || '').trim()
        : '';
      const svgInfo = {
        text: [
          'Map produced by Tanyptera Project using data from iRecord and NBN Atlas.',
          dateRangeText
        ].filter(Boolean).join('\n'),
        margin: 10,
        img: `${basePath}data/images/logo2.png`
      };

      if (typeof getDataProviders === 'function') {
        const imageResult = await map.saveMap(false, svgInfo, false);
        const imageBytes = await getImageBytes(imageResult);
        const dataProviders = getDataProviders();
        const providerNames = Array.isArray(dataProviders)
          ? dataProviders.filter((provider) => typeof provider === 'string').map((provider) => provider.trim()).filter(Boolean)
          : [];
        const providerText = providerNames.length ? `${providerNames.join('\n')}\n` : '';
        const archive = zipSync({
          'tanvis-map.png': imageBytes,
          'data-providers.txt': strToU8(providerText)
        }, { level: 0 });
        const archiveUrl = URL.createObjectURL(new Blob([archive], { type: 'application/zip' }));
        const link = document.createElement('a');
        link.href = archiveUrl;
        link.download = 'tanvis-map.zip';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => {
          if (typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(archiveUrl);
          }
        }, 0);
        return;
      }

      await map.saveMap(false, svgInfo, 'tanvis-map');
    } catch (error) {
      console.error('[Tanvis] Failed to download map:', error);
    }
  });
  return button;
}

async function getImageBytes(imageResult) {
  if (typeof Blob !== 'undefined' && imageResult instanceof Blob) {
    return new Uint8Array(await imageResult.arrayBuffer());
  }

  if (typeof imageResult !== 'string') {
    throw new TypeError('Map export did not return an image Blob or data URL.');
  }

  const response = await fetch(imageResult);
  if (!response.ok) {
    throw new Error(`Failed to read exported map image (${response.status}).`);
  }

  return new Uint8Array(await response.arrayBuffer());
}

export function createControlsRow(children, className = 'tanvis-map-controls-row') {
  const row = document.createElement('div');
  row.className = className;
  children.filter(Boolean).forEach((child) => row.appendChild(child));
  return row;
}

function getDatasetValue(element, datasetKey) {
  if (!element) {
    return '';
  }

  const attributeName = `data-${datasetKey.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
  const attributeValue = element.getAttribute?.(attributeName);
  if (attributeValue !== null && attributeValue !== undefined && attributeValue !== '') {
    return attributeValue;
  }

  return element.dataset?.[datasetKey] || '';
}

function setDatasetValue(element, datasetKey, value) {
  if (!element) {
    return;
  }

  const attributeName = `data-${datasetKey.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
  element.setAttribute?.(attributeName, value);
  if (element.dataset) {
    element.dataset[datasetKey] = value;
  }
}
