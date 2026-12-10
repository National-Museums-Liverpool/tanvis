import { clearElement } from '../utils/dom.js';
import { getLatestControlEvent, subscribeToControl } from '../controls/controlBus.js';
import { normalizeErrorMessage } from '../utils/apiError.js';
import { fetchJson, getListData, resolveResourceUrl } from '../utils/api.js';
import { createVisStatusReporter, ensureStylesheetDependency } from '../utils/visStatus.js';
import { resolveApiBase } from '../config/apiBase.js';
import { normalizeRegionContractValue, getRegionApiIdentifier, formatRegionLabel } from '../utils/region.js';
import { parseTaxonGroupDisplayNames } from '../utils/taxonGroupLabels.js';
import {
  formatGbRarityStatus,
  formatGbThreatStatus,
  formatFrequencyTrend,
  formatPercentage,
  formatRarityCategory
} from '../utils/taxonDisplay.js';

const TAXON_STATS_RESOURCE = 'taxon-stats';
const COLUMNS = [
  { title: 'Order', field: 'order__scientific_name' },
  { title: 'Superfamily', field: 'superfamily__scientific_name' },
  { title: 'Family', field: 'family__scientific_name' },
  { title: 'Species', field: 'taxon__scientific_name' },
  { title: 'Authority', field: 'taxon__scientific_name_authorship' },
  { title: 'Vernacular', field: 'taxon__vernacular_name' },
  { title: 'GB threat status', field: 'taxon__gb_red_list', formatter: (cell) => formatGbThreatStatus(cell.getValue()) },
  { title: 'GB rarity status', field: 'taxon__gb_status', formatter: (cell) => formatGbRarityStatus(cell.getValue()) },
  { title: 'Regional frequency', field: 'taxon__rarity_category', formatter: (cell) => formatRarityCategory(cell.getValue()) },
  { title: 'Occurrences', field: 'occurrences_count' },
  { title: 'Tetrads', field: 'grid_square_count' },
  { title: 'Occupied square percentage', field: 'occupied_square_percentage', formatter: (cell) => formatPercentage(cell.getValue()) },
  { title: 'Frequency trend', field: 'frequency_trend_state', formatter: (cell) => formatFrequencyTrend(cell.getValue()) },
  { title: 'First record date', field: 'first_record_date' },
  { title: 'Last record date', field: 'last_record_date' },
  { title: 'Recs per year (all years)', field: 'mean_occurrences_per_year', formatter: (cell) => formatMeanOccurrencesPerYear(cell.getValue()) },
  { title: 'TVK', field: 'taxon__scientific_name_identifier' },
  { title: 'Taxon ID', field: 'taxon_identifier' }
];

export function createTaxonomyChecklistTableAdapter() {
  return {
    name: 'taxonomy-checklist-table',
    render(element, config) {
      clearControlSubscription(element);
      destroyTable(element);
      clearElement(element);
      delete element.__tanvisTaxonomyChecklistSummaryElement;
      delete element.__tanvisTaxonomyChecklistSummaryState;

      const status = createVisStatusReporter(element);
      const loadId = (element.__tanvisTaxonomyChecklistLoadId || 0) + 1;
      element.__tanvisTaxonomyChecklistLoadId = loadId;

      const effectiveRegion = getEffectiveRegion(config);
      const taxonFilter = getEffectiveTaxonFilter(config);
      const regionValue = effectiveRegion === undefined || effectiveRegion === null ? '' : String(effectiveRegion);
      const taxonFilterValue = taxonFilter ? `${taxonFilter.key}:${taxonFilter.value}` : '';
      const taxonGroupName = getEffectiveTaxonGroupName(config, taxonFilter);
      element.dataset.visRegion = regionValue;
      element.__tanvisTaxonomyChecklistFilter = taxonFilterValue;
      element.__tanvisTaxonomyChecklistGroupName = taxonGroupName;

      if (config.control) {
        element.__tanvisControlCleanup = subscribeToControl(config.control, (event) => {
          if (event?.type === 'language-change') {
            const nextTaxonGroupName = getEffectiveTaxonGroupName(
              config,
              getEffectiveTaxonFilter(config)
            );
            if (nextTaxonGroupName !== element.__tanvisTaxonomyChecklistGroupName) {
              element.__tanvisTaxonomyChecklistGroupName = nextTaxonGroupName;
              if (element.__tanvisTaxonomyChecklistSummaryState) {
                element.__tanvisTaxonomyChecklistSummaryState.groupName = nextTaxonGroupName;
              }
              updateChecklistTitle(element);
            }
            return;
          }

          if (event?.type !== 'region-change' && event?.type !== 'higher-taxon-change') {
            return;
          }

          const nextRegion = getEffectiveRegion(config);
          const nextTaxonFilter = getEffectiveTaxonFilter(config);
          const nextRegionValue = nextRegion === undefined || nextRegion === null ? '' : String(nextRegion);
          const nextTaxonFilterValue = nextTaxonFilter ? `${nextTaxonFilter.key}:${nextTaxonFilter.value}` : '';
          const nextTaxonGroupName = getEffectiveTaxonGroupName(config, nextTaxonFilter);
          if (nextRegionValue === element.dataset.visRegion
            && nextTaxonFilterValue === element.__tanvisTaxonomyChecklistFilter) {
            if (nextTaxonGroupName !== element.__tanvisTaxonomyChecklistGroupName) {
              element.__tanvisTaxonomyChecklistGroupName = nextTaxonGroupName;
              if (element.__tanvisTaxonomyChecklistSummaryState) {
                element.__tanvisTaxonomyChecklistSummaryState.groupName = nextTaxonGroupName;
              }
              updateChecklistTitle(element);
            }
            return;
          }

          createTaxonomyChecklistTableAdapter().render(element, config);
        });
      }

      if (!taxonFilter) {
        status.clear();
        renderPlaceholder(element);
        return;
      }

      const Tabulator = getTabulatorGlobal();
      if (!Tabulator) {
        status.showError('Tabulator is not available. Include the Tabulator script before Tanvis.');
        return;
      }

      status.showInfo('Loading...');
      const apiBase = resolveApiBase();
      const higherGeographyIdentifier = getRegionApiIdentifier(effectiveRegion);
      const url = buildTaxonomyChecklistUrl(apiBase, higherGeographyIdentifier, taxonFilter);

      fetchJson(url.toString(), 'Failed to load taxonomy checklist')
        .then((payload) => {
          if (element.__tanvisTaxonomyChecklistLoadId !== loadId) {
            return;
          }

          const rows = getListData(payload);
          const currentTaxonGroupName = getEffectiveTaxonGroupName(config, taxonFilter, rows);
          element.__tanvisTaxonomyChecklistGroupName = currentTaxonGroupName;
          const summary = document.createElement('div');
          summary.classList.add('tanvis-table-header-text');
          element.appendChild(summary);
          element.__tanvisTaxonomyChecklistSummaryElement = summary;
          element.__tanvisTaxonomyChecklistSummaryState = {
            count: rows.length,
            taxonFilter,
            region: effectiveRegion,
            groupName: currentTaxonGroupName
          };
          updateChecklistTitle(element);

          const container = document.createElement('div');
          element.appendChild(container);
          element.__tanvisTaxonomyChecklistTable = new Tabulator(container, {
            columns: getChecklistColumns(rows),
            data: sortChecklistRows(rows),
            layout: 'fitDataFill',
            pagination: true,
            paginationMode: 'local',
            paginationSize: getPageSize(config),
            responsiveLayout: config.tableResponsive === 'false'
              ? false
              : config.tableResponsive ?? 'collapse'
          });
          container.dataset.tanvisTableContainer = 'true';

          if (config.downloadButton === true) {
            const button = document.createElement('button');
            button.type = 'button';
            button.classList.add('tanvis-table-download-button');
            button.textContent = 'Download';
            button.addEventListener('click', () => {
              const state = element.__tanvisTaxonomyChecklistSummaryState;
              const higherGroup = getChecklistHigherGroup(state.taxonFilter, state.groupName);
              const filename = buildChecklistFilename(state.region, higherGroup);
              element.__tanvisTaxonomyChecklistTable.download('csv', filename);
            });
            element.appendChild(button);
          }

          const hasStylesheet = ensureStylesheetDependency(status, {
            libraryName: 'Tabulator',
            stylesheetHints: ['tabulator.min.css'],
            message: 'Tabulator stylesheet is missing. Include tabulator.min.css to ensure the table is styled correctly.'
          });
          if (hasStylesheet) {
            status.clear();
          }
        })
        .catch((error) => {
          if (element.__tanvisTaxonomyChecklistLoadId !== loadId) {
            return;
          }

          destroyTable(element);
          clearElement(element);
          status.showError(normalizeErrorMessage(error, 'Failed to load taxonomy checklist'));
        });
    }
  };
}

function getEffectiveTaxonGroupName(config, taxonFilter, rows = []) {
  if (taxonFilter?.key !== 'taxon_group__external_key[eq]') {
    return '';
  }

  const groupId = taxonFilter.value;
  let labelMode = 'scientific';
  if (config.control && typeof document !== 'undefined') {
    const controlElement = document.getElementById(config.control);
    if (controlElement) {
      labelMode = controlElement.dataset.visTaxonGroupLabelMode
        || controlElement.dataset.visLanguage
        || labelMode;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'higher-taxon-change'
      && latestEvent.taxonGroup === groupId
      && latestEvent.taxonGroupName) {
      return latestEvent.taxonGroupName;
    }

    if (controlElement?.dataset.visTaxonGroup === groupId && controlElement.dataset.visTaxonGroupName) {
      return controlElement.dataset.visTaxonGroupName;
    }
  }

  const groupRow = rows.find((row) => hasValue(row?.taxon_group__title));
  if (groupRow) {
    const names = parseTaxonGroupDisplayNames({
      title: groupRow.taxon_group__title,
      friendly: groupRow.taxon_group__friendly
    });
    const displayName = labelMode === 'vernacular'
      ? (names.vernacularName || names.scientificName)
      : (names.scientificName || names.vernacularName);
    if (displayName) {
      return displayName;
    }
  }

  return groupId;
}

function updateChecklistTitle(element) {
  const summary = element.__tanvisTaxonomyChecklistSummaryElement;
  const state = element.__tanvisTaxonomyChecklistSummaryState;
  if (!summary || !state) {
    return;
  }

  const higherGroup = getChecklistHigherGroup(state.taxonFilter, state.groupName);
  clearElement(summary);
  summary.appendChild(document.createTextNode(
    `Checklist of ${state.count} species belonging to ${higherGroup.label} `
  ));
  summary.appendChild(createEmphasis(higherGroup.name));
  summary.appendChild(document.createTextNode(' which have been recorded in '));
  summary.appendChild(createEmphasis(formatRegionLabel(state.region)));
}

function getChecklistHigherGroup(taxonFilter, groupName) {
  if (taxonFilter.key === 'family__scientific_name[eq]') {
    return { label: 'the family', name: taxonFilter.value };
  }
  if (taxonFilter.key === 'order__scientific_name[eq]') {
    return { label: 'the order', name: taxonFilter.value };
  }
  return { label: 'the group', name: groupName || taxonFilter.value };
}

function createEmphasis(text) {
  const emphasis = document.createElement('em');
  emphasis.textContent = text;
  return emphasis;
}

function buildChecklistFilename(region, higherGroup) {
  const regionPart = sanitizeFilenamePart(formatRegionLabel(region));
  const taxonPart = sanitizeFilenamePart(
    `${higherGroup.label.replace(/^the /, '')}-${higherGroup.name}`
  );
  return `taxonomy-checklist-${regionPart}-${taxonPart}.csv`;
}

function sanitizeFilenamePart(value) {
  return String(value)
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildTaxonomyChecklistUrl(apiBase, higherGeographyIdentifier, taxonFilter) {
  const url = resolveResourceUrl(apiBase, TAXON_STATS_RESOURCE);
  const includesTaxonGroup = taxonFilter.key === 'taxon_group__external_key[eq]';
  url.searchParams.set('include', includesTaxonGroup
    ? 'taxon,taxon-rank,parent-taxa,taxon-group'
    : 'taxon,taxon-rank,parent-taxa');
  url.searchParams.set('occurrences_count[gte]', '1');
  url.searchParams.set('taxon_rank[eq]', 'species');
  url.searchParams.set('higher_geography_identifier[eq]', String(higherGeographyIdentifier ?? null));
  url.searchParams.set(taxonFilter.key, taxonFilter.value);
  url.searchParams.set('limit', '5000');
  return url;
}

function getEffectiveRegion(config) {
  if (!config.control || typeof document === 'undefined') {
    return normalizeRegionContractValue(config.region);
  }

  const controlElement = document.getElementById(config.control);
  if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')) {
    return normalizeRegionContractValue(controlElement.dataset.visRegion);
  }

  const latestEvent = getLatestControlEvent(config.control);
  if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
    return normalizeRegionContractValue(latestEvent.region);
  }

  return normalizeRegionContractValue(config.region);
}

function getEffectiveTaxonFilter(config) {
  const familyName = getEffectiveTaxonValue(config, 'visTaxonFamily', 'taxonFamily', config.familyName);
  if (familyName) {
    return { key: 'family__scientific_name[eq]', value: familyName };
  }

  const orderName = getEffectiveTaxonValue(config, 'visTaxonOrder', 'taxonOrder', config.orderName);
  if (orderName) {
    return { key: 'order__scientific_name[eq]', value: orderName };
  }

  const groupId = getEffectiveTaxonValue(config, 'visTaxonGroup', 'taxonGroup', config.groupId);
  return groupId
    ? { key: 'taxon_group__external_key[eq]', value: groupId }
    : null;
}

function getEffectiveTaxonValue(config, datasetName, eventProperty, configValue) {
  if (config.control && typeof document !== 'undefined') {
    const controlElement = document.getElementById(config.control);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, datasetName)) {
      return normalizeTaxonFilterValue(controlElement.dataset[datasetName]);
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'higher-taxon-change' && latestEvent[eventProperty] !== undefined) {
      return normalizeTaxonFilterValue(latestEvent[eventProperty]);
    }
  }

  return normalizeTaxonFilterValue(configValue);
}

function normalizeTaxonFilterValue(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

function clearControlSubscription(element) {
  const cleanup = element?.__tanvisControlCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }
  delete element.__tanvisControlCleanup;
}

function destroyTable(element) {
  element.__tanvisTaxonomyChecklistTable?.destroy?.();
  delete element.__tanvisTaxonomyChecklistTable;
}

function getTabulatorGlobal() {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.Tabulator || null;
}

function getPageSize(config) {
  const pageSize = Number(config?.pageSize ?? 50);
  return Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 50;
}

function getChecklistColumns(rows) {
  const hasSuperfamily = rows.some((row) => hasValue(row?.superfamily__scientific_name));
  return COLUMNS
    .filter((column) => column.field !== 'superfamily__scientific_name' || hasSuperfamily)
    .map((column) => ({ ...column, headerSort: false }));
}

function sortChecklistRows(rows) {
  const sortFields = ['order__scientific_name', 'family__scientific_name', 'taxon__scientific_name'];
  return [...rows].sort((left, right) => {
    for (const field of sortFields) {
      const leftValue = String(left?.[field] ?? '').trim();
      const rightValue = String(right?.[field] ?? '').trim();
      if (!leftValue && rightValue) {
        return 1;
      }
      if (leftValue && !rightValue) {
        return -1;
      }

      const comparison = leftValue.localeCompare(rightValue, undefined, {
        numeric: true,
        sensitivity: 'base'
      });
      if (comparison !== 0) {
        return comparison;
      }
    }

    return 0;
  });
}

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

function renderPlaceholder(element) {
  const doc = element?.ownerDocument || document;
  const placeholder = doc.createElement('div');
  placeholder.dataset.tanvisTaxonomyChecklistTable = 'placeholder';
  placeholder.textContent = 'No taxon group, order or family specified.';
  element.appendChild(placeholder);
}

function formatMeanOccurrencesPerYear(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(1) : '0.0';
}
