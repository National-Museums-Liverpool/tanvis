export const REGION_ATTRIBUTE_VALUES = [
  'vc-58',
  'vc-59',
  'vc-60',
  'vc-all',
  'gmlrc',
  'lern',
  'mb',
  'record'
];

export const DEFAULT_CONTROL_REGION_VALUES = [
  'vc-58',
  'vc-59',
  'vc-60',
  'vc-all'
];

const VICE_COUNTY_NUMBERS = new Set([58, 59, 60]);
const API_REGION_CODES = new Set(['GMLRC', 'LERN', 'MB', 'RECORD']);

export function normalizeRegionContractValue(value) {
  if (value === '' || value === undefined || value === null) {
    return '';
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || trimmed === 'vc-all' || trimmed === 'all') {
      return '';
    }

    if (/^vc-\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed.substring(3), 10);
    }

    if (/^\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed, 10);
    }

    const regionCode = trimmed.toUpperCase();
    if (API_REGION_CODES.has(regionCode)) {
      return regionCode;
    }
  }

  return value;
}

export function getRegionApiIdentifier(value) {
  const normalized = normalizeRegionContractValue(value);
  if (typeof normalized === 'number' && VICE_COUNTY_NUMBERS.has(normalized)) {
    return normalized;
  }

  if (typeof normalized === 'string' && API_REGION_CODES.has(normalized)) {
    return normalized;
  }

  return undefined;
}

export function formatRegionLabel(value) {
  const normalized = normalizeRegionContractValue(value);
  if (normalized === '') {
    return 'all regions';
  }

  if (typeof normalized === 'number') {
    return `vc${normalized}`;
  }

  if (typeof normalized === 'string') {
    if (API_REGION_CODES.has(normalized)) {
      return normalized === 'MB' ? 'MBB' : normalized;
    }

    const candidate = normalized.trim();
    if (/^vc\d+$/i.test(candidate)) {
      return candidate.toLowerCase();
    }

    if (/^\d+$/.test(candidate)) {
      return `vc${candidate}`;
    }

    return candidate;
  }

  return String(normalized);
}
