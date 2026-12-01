import { clearElement } from '../utils/dom.js';
import { subscribeToControl, getLatestControlEvent } from '../controls/controlBus.js';
import { normalizeRegionContractValue } from '../controls/regionControls.js';
import { formatRegionLabel } from '../utils/region.js';
import { createApiError, normalizeErrorMessage, parseJsonSafe } from '../utils/apiError.js';
import { createVisStatusReporter } from '../utils/visStatus.js';
import { logApiRequest } from '../utils/apiRequest.js';
import { resolveApiBase } from '../config/apiBase.js';

const TAXON_STATS_RESOURCE = 'taxon-stats';
const TAXON_YEAR_STATS_RESOURCE = 'taxon-year-stats';
const DEFAULT_PAGE_LIMIT = 10000;
const AVE_RECS_YEAR_SPAN = 10;

// Adjust these to change the spacing between info rows and between each label and its value.
const ROW_SPACING_PX = 6;
const LABEL_VALUE_GAP_PX = 8;

export function createSpeciesInfoBlockAdapter() {
  return {
    name: 'species-info-block',
    render(element, config) {
      const effectiveRegion = getEffectiveRegion(config);
      const renderConfig = {
        ...config,
        region: normalizeRegionContractValue(effectiveRegion)
      };

      const taxonIdSourceId = renderConfig.taxonIdSource || '';
      const shouldPreserveTaxonIdSourceSubscription = Boolean(
        element.__tanvisTaxonIdSourceCleanup
        && element.__tanvisTaxonIdSourceId === taxonIdSourceId
      );
      const shouldPreserveControlSubscription = Boolean(
        element.__tanvisControlCleanup
        && element.__tanvisControlId === renderConfig.control
      );

      if (!shouldPreserveTaxonIdSourceSubscription) {
        clearTaxonIdSourceSubscription(element);
      }
      if (!shouldPreserveControlSubscription) {
        clearControlSubscription(element);
      }

      if (renderConfig.control && !shouldPreserveControlSubscription) {
        const controlBusCleanup = subscribeToControl(renderConfig.control, (event) => {
          if (!event || event.type !== 'region-change') {
            return;
          }

          const nextRegion = normalizeRegionContractValue(
            event.region === undefined || event.region === null ? renderConfig.region : event.region
          );
          const currentRegion = normalizeRegionContractValue(element.dataset.visRegion);
          if (nextRegion === currentRegion) {
            return;
          }

          element.dataset.visRegion = normalizeRegionDatasetValue(nextRegion);
          createSpeciesInfoBlockAdapter().render(element, {
            ...renderConfig,
            region: nextRegion,
            taxonId: element.dataset.visTaxonid || renderConfig.taxonId
          });
        });

        element.__tanvisControlCleanup = () => {
          controlBusCleanup?.();
        };
        element.__tanvisControlId = renderConfig.control;
      }

      if (renderConfig.taxonIdSource && !shouldPreserveTaxonIdSourceSubscription) {
        element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource(taxonIdSourceId, (speciesId) => {
          if (!speciesId || speciesId === element.dataset.visTaxonid) {
            return;
          }

          element.dataset.visTaxonid = speciesId;
          createSpeciesInfoBlockAdapter().render(element, {
            ...renderConfig,
            taxonId: speciesId
          });
        });
        element.__tanvisTaxonIdSourceId = taxonIdSourceId;
      }

      const status = createVisStatusReporter(element);
      const taxonIdentifier = resolveTaxonIdentifier(element, renderConfig);
      const content = ensureContentStructure(element);

      element.dataset.visRegion = normalizeRegionDatasetValue(renderConfig.region);

      if (!taxonIdentifier) {
        status.clear();
        renderSpeciesInfoText(content, [], renderConfig.region, []);
        return;
      }

      const loadId = (element.__tanvisSpeciesInfoBlockLoadId || 0) + 1;
      element.__tanvisSpeciesInfoBlockLoadId = loadId;
      element.dataset.visTaxonid = taxonIdentifier;

      Promise.all([
        fetchTaxonStats({
          apiBase: resolveApiBase(),
          taxonIdentifier,
          region: renderConfig.region
        }),
        fetchAveRecsRows({
          apiBase: resolveApiBase(),
          taxonIdentifier,
          region: renderConfig.region
        })
      ])
        .then(([stats, aveRecsRows]) => {
          if (element.__tanvisSpeciesInfoBlockLoadId !== loadId) {
            return;
          }

          renderSpeciesInfoText(content, stats, renderConfig.region, aveRecsRows);
          status.clear();
        })
        .catch((error) => {
          if (element.__tanvisSpeciesInfoBlockLoadId !== loadId) {
            return;
          }

          status.showError(normalizeErrorMessage(error, 'Failed to load taxon stats'));
        });
    }
  };
}

function resolveTaxonIdentifier(element, config) {
  const fromDataset = normalizeValue(element?.dataset?.visTaxonid);
  if (fromDataset) {
    return fromDataset;
  }

  return normalizeValue(config?.taxonId);
}

function normalizeValue(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function normalizeRegionDatasetValue(region) {
  if (region === undefined || region === null) {
    return '';
  }

  return String(region);
}

function subscribeToTaxonIdSource(taxonIdSourceId, onSpeciesSelected) {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const taxonIdSourceElement = document.getElementById(taxonIdSourceId);
  if (!taxonIdSourceElement) {
    return undefined;
  }

  const onTaxonIdentified = (event) => {
    const speciesId = event?.detail?.speciesId;
    if (typeof speciesId !== 'string' || !speciesId.trim()) {
      return;
    }

    onSpeciesSelected(speciesId.trim());
  };

  taxonIdSourceElement.addEventListener('taxon-identified', onTaxonIdentified);
  return () => {
    taxonIdSourceElement.removeEventListener('taxon-identified', onTaxonIdentified);
  };
}

function clearTaxonIdSourceSubscription(element) {
  const cleanup = element?.__tanvisTaxonIdSourceCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }

  delete element.__tanvisTaxonIdSourceCleanup;
  delete element.__tanvisTaxonIdSourceId;
}

function clearControlSubscription(element) {
  const cleanup = element?.__tanvisControlCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }

  delete element.__tanvisControlCleanup;
  delete element.__tanvisControlId;
}

function getEffectiveRegion(config) {
  if (!config.control || typeof document === 'undefined') {
    return normalizeRegionContractValue(config.region);
  }

  const controlElement = document.getElementById(config.control);
  const controlRegionValue = controlElement?.dataset?.visRegion;
  const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
  if (
    controlElement
    && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')
    && normalizedControlRegionValue !== undefined
    && normalizedControlRegionValue !== null
    && normalizedControlRegionValue !== ''
  ) {
    return normalizedControlRegionValue;
  }

  const latestEvent = getLatestControlEvent(config.control);
  if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
    return normalizeRegionContractValue(latestEvent.region);
  }

  return normalizeRegionContractValue(config.region);
}

async function fetchTaxonStats({ apiBase, taxonIdentifier, region }) {
  const resourceUrl = resolveResourceUrl(apiBase, TAXON_STATS_RESOURCE);
  const pageUrl = new URL(resourceUrl.toString());
  pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);

  if (region) {
    pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
  }

  pageUrl.searchParams.set('include', 'taxon');
  pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT));

  const payload = await fetchJson(pageUrl.toString(), 'Failed to load taxon-stats');
  return getRecords(payload);
}

async function fetchAveRecsRows({ apiBase, taxonIdentifier, region }) {
  const currentYear = new Date().getFullYear();
  const endYear = currentYear - 1;
  const startYear = currentYear - AVE_RECS_YEAR_SPAN;

  const resourceUrl = resolveResourceUrl(apiBase, TAXON_YEAR_STATS_RESOURCE);
  const pageUrl = new URL(resourceUrl.toString());
  pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);
  pageUrl.searchParams.set('year[gte]', String(startYear));
  pageUrl.searchParams.set('year[lte]', String(endYear));

  if (region) {
    pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
  }

  pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT));

  const payload = await fetchJson(pageUrl.toString(), 'Failed to load taxon-year-stats');
  const yearRows = getRecords(payload);
  return summariseAveRecsByRegion(yearRows);
}

function summariseAveRecsByRegion(yearRows) {
  const totalsByRegion = new Map();

  (Array.isArray(yearRows) ? yearRows : []).forEach((row) => {
    const key = getRowSortKey(row);
    const totals = totalsByRegion.get(key) || { sampleRow: row, sum: 0 };
    totals.sum += Number(row?.occurrences_count) || 0;
    totalsByRegion.set(key, totals);
  });

  return Array.from(totalsByRegion.values()).map(({ sampleRow, sum }) => ({
    ...sampleRow,
    average_records_per_year: sum / AVE_RECS_YEAR_SPAN
  }));
}

function resolveResourceUrl(apiBase, resourceName) {
  const baseUrl = new URL(apiBase, window.location.origin);
  const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
  baseUrl.pathname = `${pathname}${resourceName}`;
  baseUrl.search = '';
  baseUrl.hash = '';
  return baseUrl;
}

async function fetchJson(url, defaultErrorMessage) {
  logApiRequest(url, { method: 'GET' });

  let response;
  try {
    response = await fetch(url);
  } catch (cause) {
    throw createApiError({ defaultMessage: defaultErrorMessage, cause });
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    throw createApiError({ response, payload, defaultMessage: defaultErrorMessage });
  }

  return payload || {};
}

function getRecords(payload) {
  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    return [payload.data];
  }

  if (payload && typeof payload === 'object') {
    return [payload];
  }

  return [];
}

function ensureContentStructure(element) {
  if (element.__tanvisSpeciesInfoBlockContent?.isConnected) {
    return element.__tanvisSpeciesInfoBlockContent;
  }

  clearElement(element);
  const doc = element?.ownerDocument || document;
  const content = doc.createElement('table');
  content.dataset.tanvisSpeciesInfoBlock = 'content';
  const body = doc.createElement('tbody');

  const gbThreatStatusValueCell = appendInfoRow(doc, body, 'GB threat status');
  const gbRarityStatusValueCell = appendInfoRow(doc, body, 'GB rarity status');
  const rarityCategoryValueCell = appendInfoRow(doc, body, 'Regional frequency');
  const occurrencesValueCell = appendInfoRow(doc, body, 'Occurrences');
  const gridSquaresValueCell = appendInfoRow(doc, body, 'Tetrads');
  const occupiedSquarePercentageValueCell = appendInfoRow(doc, body, 'Occupied square\npercentage');
  const frequencyTrendValueCell = appendInfoRow(doc, body, 'Frequency trend');
  const firstRecordValueCell = appendInfoRow(doc, body, 'First record');
  const lastRecordValueCell = appendInfoRow(doc, body, 'Last record');
  const aveRecsValueCell = appendInfoRow(doc, body, 'Recs per year\n(10 year average)');

  content.appendChild(body);
  element.appendChild(content);

  content.__tanvisSpeciesInfoBlockNodes = {
    gbThreatStatusValueCell,
    gbRarityStatusValueCell,
    rarityCategoryValueCell,
    occurrencesValueCell,
    gridSquaresValueCell,
    occupiedSquarePercentageValueCell,
    frequencyTrendValueCell,
    firstRecordValueCell,
    lastRecordValueCell,
    aveRecsValueCell
  };

  element.__tanvisSpeciesInfoBlockContent = content;
  return content;
}

function renderSpeciesInfoText(content, statsRows, region, aveRecsRows) {
  const nodes = content.__tanvisSpeciesInfoBlockNodes;
  const rows = Array.isArray(statsRows) ? statsRows : [];
  const sortedRows = sortStatsRowsForDisplay(rows, region);
  const firstRow = sortedRows[0] || {};

  renderCountCell(content, nodes.occurrencesValueCell, sortedRows, 'occurrences_count', region, toDisplayNumber);
  renderCountCell(content, nodes.gridSquaresValueCell, sortedRows, 'grid_square_count', region, toDisplayNumber);
  renderCountCell(
    content,
    nodes.occupiedSquarePercentageValueCell,
    sortedRows,
    'occupied_square_percentage',
    region,
    toDisplayPercentage
  );
  renderCountCell(content, nodes.frequencyTrendValueCell, sortedRows, 'frequency_trend_state', region, toDisplayValue);
  renderCountCell(content, nodes.firstRecordValueCell, sortedRows, 'first_record_date', region, toDisplayValue);
  renderCountCell(content, nodes.lastRecordValueCell, sortedRows, 'last_record_date', region, toDisplayValue);
  renderCountCell(content, nodes.aveRecsValueCell, aveRecsRows, 'average_records_per_year', region, toDisplayAverage);
  const gbThreatStatus = toDisplayStatus(firstRow?.taxon__gb_red_list);
  const gbRarityStatus = toDisplayGBStatus(firstRow?.taxon__gb_status);
  const rarityCategory = toDisplayRarity(firstRow?.taxon__rarity_category);

  renderItalicCell(nodes.gbThreatStatusValueCell, content, gbThreatStatus);
  renderItalicCell(nodes.gbRarityStatusValueCell, content, gbRarityStatus);
  renderItalicCell(nodes.rarityCategoryValueCell, content, rarityCategory);
}

function toDisplayAverage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return '0';
  }
  return parsed.toFixed(0);
}

function toDisplayPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return '0.0%';
  }
  return `${parsed.toFixed(1)}%`;
}

function toDisplayValue(value) {
  if (value === undefined || value === null || value === '') {
    return 'None specified';
  }
  return String(value);
}

function appendInfoRow(doc, body, labelText) {
  const row = doc.createElement('tr');
  const labelCell = doc.createElement('td');
  const valueCell = doc.createElement('td');

  labelCell.textContent = `${labelText}:`;
  labelCell.style.textAlign = 'right';
  labelCell.style.whiteSpace = labelText.includes('\n') ? 'pre-line' : 'nowrap';
  labelCell.style.paddingBottom = `${ROW_SPACING_PX}px`;
  labelCell.style.paddingRight = `${LABEL_VALUE_GAP_PX}px`;
  valueCell.style.paddingBottom = `${ROW_SPACING_PX}px`;

  row.appendChild(labelCell);
  row.appendChild(valueCell);
  body.appendChild(row);

  return valueCell;
}

function toDisplayNumber(value) {
  if (value === undefined || value === null || value === '') {
    return '0';
  }
  return String(value);
}

function renderCountCell(content, cell, rows, key, region, formatValue = toDisplayNumber) {
  clearElement(cell);
  const doc = content?.ownerDocument || document;

  const orderedRows = sortStatsRowsForDisplay(rows, region);
  if (orderedRows.length === 0) {
    appendCountEntry(cell, doc, formatValue(undefined), region ? formatVcLabel(region) : formatVcLabel(undefined));
    return;
  }

  orderedRows.forEach((row, index) => {
    if (index > 0) {
      cell.appendChild(doc.createTextNode(', '));
    }

    const count = formatValue(row?.[key]);
    const vcLabel = formatVcLabel(resolveRowVcValue(row));
    appendCountEntry(cell, doc, count, region ? formatVcLabel(region) : vcLabel);
  });
}

function appendCountEntry(cell, doc, count, label) {
  const entry = doc.createElement('span');
  entry.style.whiteSpace = 'nowrap';

  const strong = doc.createElement('strong');
  strong.textContent = String(count);
  entry.appendChild(strong);
  entry.appendChild(doc.createTextNode(` (${label})`));
  cell.appendChild(entry);
}

function renderItalicCell(cell, content, value) {
  clearElement(cell);
  const doc = content?.ownerDocument || document;
  const strong = doc.createElement('strong');
  const emphasis = doc.createElement('em');
  emphasis.textContent = value;
  strong.appendChild(emphasis);
  cell.appendChild(strong);
}

function sortStatsRowsForDisplay(rows, region) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [];
  }

  if (region) {
    return rows;
  }

  const preferredOrder = new Map([
    ['all', 0],
    ['vc58', 1],
    ['vc59', 2],
    ['vc60', 3]
  ]);

  return [...rows].sort((left, right) => {
    const leftKey = getRowSortKey(left);
    const rightKey = getRowSortKey(right);
    const leftOrder = preferredOrder.has(leftKey) ? preferredOrder.get(leftKey) : Number.POSITIVE_INFINITY;
    const rightOrder = preferredOrder.has(rightKey) ? preferredOrder.get(rightKey) : Number.POSITIVE_INFINITY;

    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return 0;
  });
}

function getRowSortKey(row) {
  const vcValue = resolveRowVcValue(row);
  if (vcValue === undefined || vcValue === null || vcValue === '' || vcValue === 'null') {
    return 'all';
  }

  return `vc${String(vcValue).trim()}`.toLowerCase();
}

function formatVcLabel(vcValue) {
  return formatRegionLabel(vcValue === 'null' ? '' : vcValue);
}

function resolveRowVcValue(row) {
  if (!row || typeof row !== 'object') {
    return undefined;
  }

  if (row.geographic_region__higher_geography !== undefined) {
    return row.geographic_region__higher_geography;
  }

  if (row.geographic_region_identifier !== undefined) {
    return row.geographic_region_identifier;
  }

  if (row.higher_geography_identifier !== undefined) {
    return row.higher_geography_identifier;
  }

  return undefined;
}

function toDisplayStatus(value) {
  if (value === undefined || value === null || value === '') {
    return 'None specified';
  }
  return translateStatusCode(String(value));
}

function toDisplayGBStatus(value) {
  if (value === undefined || value === null || value === '') {
    return 'None specified';
  }

  const statuses = String(value)
    .split(';')
    .map((status) => status.trim())
    .filter(Boolean);

  return statuses.length > 0
    ? statuses.map(translateStatusCode).join('; ')
    : 'None specified';
}

function translateStatusCode(value) {
  switch (value) {
    case 'DD':
      return 'Data Deficient';
    case 'LC':
      return 'Least Concern';
    case 'NT':
      return 'Near Threatened';
    case 'VU':
      return 'Vulnerable';
    case 'EN':
      return 'Endangered';
    case 'CR':
      return 'Critically Endangered';
    case 'RE':
      return 'Regionally Extinct';
    case 'EW':
      return 'Extinct in the Wild';
    case 'EX':
      return 'Extinct';
    case 'NE':
      return 'Not Evaluated';
    case 'NR':
      return 'Nationally Rare';
    case 'NS':
      return 'Nationally Scarce';
    default:
      return String(value);
  }
}

function toDisplayRarity(value) {
  if (value === undefined || value === null || value === '') {
    return 'None specified';
  }
  switch(value) {
    case '1':
      return 'Rare';
    case '2':
      return 'Scarce';
    case '3':
      return 'Uncommon';
    case '4':
      return 'Frequent';
    case '5':
      return 'Common';
    default:
      return String(value);
  }
}