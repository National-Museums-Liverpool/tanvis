import { getLatestControlEvent } from '../controls/controlBus.js';

const TAXON_GROUP_FILTER_KEY = 'taxon_group__external_key[eq]';
const TAXON_ORDER_FILTER_KEY = 'order__scientific_name[eq]';
const TAXON_FAMILY_FILTER_KEY = 'family__scientific_name[eq]';

export function getEffectiveTaxonFilter(config) {
  const controlElement = config?.control && typeof document !== 'undefined'
    ? document.getElementById(config.control)
    : null;

  const controlSelections = [
    ['visTaxonFamily', 'taxonFamily', TAXON_FAMILY_FILTER_KEY],
    ['visTaxonOrder', 'taxonOrder', TAXON_ORDER_FILTER_KEY],
    ['visTaxonGroup', 'taxonGroup', TAXON_GROUP_FILTER_KEY]
  ];

  for (const [datasetName, eventProperty, key] of controlSelections) {
    const value = getControlTaxonValue(config, controlElement, datasetName, eventProperty);
    if (value) {
      return { key, value };
    }
  }

  const configuredSelections = [
    [config?.familyName, TAXON_FAMILY_FILTER_KEY],
    [config?.orderName, TAXON_ORDER_FILTER_KEY],
    [config?.groupId, TAXON_GROUP_FILTER_KEY]
  ];

  for (const [value, key] of configuredSelections) {
    const normalizedValue = normalizeTaxonFilterValue(value);
    if (normalizedValue) {
      return { key, value: normalizedValue };
    }
  }

  return null;
}

export function getTaxonGroupExternalKey(taxonFilter) {
  return taxonFilter?.key === TAXON_GROUP_FILTER_KEY ? taxonFilter.value : '';
}

export function getTaxonFilterIdentity(taxonFilter) {
  return taxonFilter ? `${taxonFilter.key}:${taxonFilter.value}` : '';
}

export function getHigherTaxonSummaryParts(taxonFilter, taxonGroupName = '') {
  if (taxonFilter?.key === TAXON_FAMILY_FILTER_KEY) {
    return [' for family ', { emphasis: taxonFilter.value }];
  }
  if (taxonFilter?.key === TAXON_ORDER_FILTER_KEY) {
    return [' for order ', { emphasis: taxonFilter.value }];
  }
  if (getTaxonGroupExternalKey(taxonFilter) && taxonGroupName) {
    return [' for taxon group ', { emphasis: taxonGroupName }];
  }
  return [];
}

function getControlTaxonValue(config, controlElement, datasetName, eventProperty) {
  if (controlElement
    && Object.prototype.hasOwnProperty.call(controlElement.dataset, datasetName)) {
    return normalizeTaxonFilterValue(controlElement.dataset[datasetName]);
  }

  const latestEvent = config?.control ? getLatestControlEvent(config.control) : null;
  if (latestEvent?.type === 'higher-taxon-change' && latestEvent[eventProperty] !== undefined) {
    return normalizeTaxonFilterValue(latestEvent[eventProperty]);
  }

  return '';
}

function normalizeTaxonFilterValue(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}
