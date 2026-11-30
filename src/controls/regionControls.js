import { createControlsPanel } from './panel.js';
import { createRadioGroup } from './radioGroup.js';
import { DEFAULT_CONTROL_REGION_VALUES, REGION_ATTRIBUTE_VALUES, normalizeRegionContractValue } from '../utils/region.js';

export { normalizeRegionContractValue };

const REGION_CONTROL_LABELS = {
  gmlrc: 'GMLRC',
  lern: 'LERN',
  mb: 'MBB',
  record: 'RECORD'
};

function normalizeRegionSelectionValue(value) {
  const normalized = normalizeRegionContractValue(value);
  if (normalized === '') {
    return '';
  }

  return String(normalized);
}

function createRegionOptions(regions) {
  const values = Array.isArray(regions)
    ? regions
    : typeof regions === 'string'
      ? regions.split(/\s+/)
      : DEFAULT_CONTROL_REGION_VALUES;
  const seen = new Set();
  const options = [];

  for (const value of values) {
    const regionValue = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!REGION_ATTRIBUTE_VALUES.includes(regionValue) || seen.has(regionValue)) {
      continue;
    }

    seen.add(regionValue);
    const normalized = normalizeRegionContractValue(regionValue);
    if (normalized === '') {
      options.push({ label: 'all', value: '' });
    } else if (typeof normalized === 'number') {
      options.push({ label: `vc${normalized}`, value: String(normalized) });
    } else {
      options.push({
        label: REGION_CONTROL_LABELS[regionValue] || normalized,
        value: normalized
      });
    }
  }

  return options.length > 0 ? options : createRegionOptions(DEFAULT_CONTROL_REGION_VALUES);
}

export const regionOptions = createRegionOptions(DEFAULT_CONTROL_REGION_VALUES);

export function createRegionControls({ element, selectedValue, regions, onRegionChange, body }) {
  const targetBody = body || createControlsPanel({
    label: 'Data options',
    ariaLabel: 'Toggle map controls'
  }).body;

  if (body) {
    body.dataset.tanvisControls = 'region';
  }

  const groupName = element?.id ? `${element.id}-region` : 'tanvis-control-block-region';
  const items = createRegionOptions(regions);
  const requestedValue = normalizeRegionSelectionValue(selectedValue);
  const selectedOption = items.find((item) => item.value === requestedValue)
    || items.find((item) => item.value === '')
    || items[0];
  const selectedRegion = normalizeRegionContractValue(selectedOption?.value ?? '');
  if (element?.dataset) {
    element.dataset.visRegion = selectedRegion === '' ? '' : String(selectedRegion);
  }

  const group = createRadioGroup({
    name: groupName,
    selectedValue: selectedOption?.value ?? '',
    items,
    onChange: (value) => {
      const normalizedRegion = normalizeRegionContractValue(value);

      if (element?.dataset) {
        element.dataset.visRegion = normalizedRegion === '' ? '' : String(normalizedRegion);
      }

      if (typeof onRegionChange === 'function') {
        onRegionChange(normalizedRegion);
      }
    }
  });

  targetBody.appendChild(group);

  return targetBody;
}
