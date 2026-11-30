import { clearElement } from '../utils/dom.js';
import { normalizeErrorMessage } from '../utils/apiError.js';
import { createVisStatusReporter, ensureStylesheetDependency } from '../utils/visStatus.js';
import { fetchJson, getListData, resolveResourceUrl } from '../utils/api.js';
import { resolveApiBase } from '../config/apiBase.js';
import { getLatestControlEvent, subscribeToControl } from '../controls/controlBus.js';
import { normalizeRegionContractValue } from '../controls/regionControls.js';
import { ensureSharedStyles } from '../styles/sharedStyles.js';

const OCCURRENCES_RESOURCE = 'occurrences';
const DEFAULT_PAGE_LIMIT = 10000;
const WEEKS_PER_YEAR = 52;
const RECORDS_COLOUR = '#1d4ed8';

let chartIdCounter = 0;

export function createTemporalPhenologyChartAdapter() {
  return {
    name: 'temporal-phenology-chart',
    render(element, config) {
      clearTaxonIdSourceSubscription(element);
      clearControlSubscription(element);

      const renderConfig = {
        ...config,
        region: getEffectiveRegion(config)
      };
      const status = createVisStatusReporter(element);

      clearElement(element);
      element.__tanvisTemporalPhenologyChartInstance = null;
      element.__tanvisTemporalPhenologyChartContainer = null;
      element.__tanvisTemporalPhenologyConfig = renderConfig;
      element.dataset.visTaxonid = renderConfig.taxonId || '';
      element.dataset.visRegion = String(renderConfig.region ?? '');

      const refresh = (nextConfig) => {
        const currentConfig = {
          ...nextConfig,
          region: normalizeRegionContractValue(nextConfig.region)
        };
        element.__tanvisTemporalPhenologyConfig = currentConfig;
        element.dataset.visTaxonid = currentConfig.taxonId || '';
        element.dataset.visRegion = String(currentConfig.region ?? '');

        const loadId = (element.__tanvisTemporalPhenologyLoadId || 0) + 1;
        element.__tanvisTemporalPhenologyLoadId = loadId;
        status.showInfo('Loading...');

        loadTemporalPhenologyChart(element, currentConfig, status, loadId)
          .catch((error) => {
            if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
              return;
            }

            status.showError(normalizeErrorMessage(error, 'Failed to render temporal phenology chart'));
          });
      };

      if (renderConfig.control) {
        const controlCleanup = subscribeToControl(renderConfig.control, (event) => {
          if (!event || event.type !== 'region-change') {
            return;
          }

          const currentConfig = element.__tanvisTemporalPhenologyConfig || renderConfig;
          const nextRegion = event.region === undefined || event.region === null
            ? currentConfig.region
            : normalizeRegionContractValue(event.region);

          if (nextRegion === normalizeRegionContractValue(currentConfig.region)) {
            return;
          }

          refresh({
            ...currentConfig,
            region: nextRegion,
            taxonId: element.dataset.visTaxonid || currentConfig.taxonId
          });
        });

        element.__tanvisTemporalPhenologyControlCleanup = controlCleanup;
      }

      if (renderConfig.taxonIdSource) {
        element.__tanvisTemporalPhenologyTaxonIdSourceCleanup = subscribeToTaxonIdSource(
          renderConfig.taxonIdSource,
          (speciesId) => {
            const currentConfig = element.__tanvisTemporalPhenologyConfig || renderConfig;
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            refresh({
              ...currentConfig,
              taxonId: speciesId
            });
          }
        );
      }

      refresh(renderConfig);
    }
  };
}

async function loadTemporalPhenologyChart(element, config, status, loadId) {
  const brcCharts = getBrcChartsGlobal();
  if (!brcCharts) {
    throw new Error('BRC Charts is not available. Include brccharts.min.umd.js before Tanvis.');
  }

  if (!getD3Global()) {
    throw new Error('D3 is not available. Include d3.v7.min.js and brccharts.min.umd.js before using the Tanvis temporal phenology chart.');
  }

  if (typeof brcCharts.temporal !== 'function') {
    throw new Error('BRC Charts temporal chart is not available. Include a compatible brccharts.min.umd.js bundle.');
  }

  const hasStylesheet = ensureStylesheetDependency(status, {
    libraryName: 'BRC Charts',
    stylesheetHints: ['brccharts.umd.css'],
    message: 'BRC Charts stylesheet is missing. Include brccharts.umd.css to ensure the chart is styled correctly.'
  });
  ensureSharedStyles();

  const occurrences = await fetchPhenologyOccurrences({
    apiBase: resolveApiBase(),
    taxonIdentifier: config.taxonId,
    region: config.region
  });

  if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
    return;
  }

  const data = aggregateOccurrencesByWeek(occurrences);
  let chartContainer = element.__tanvisTemporalPhenologyChartContainer;
  let chartInstance = element.__tanvisTemporalPhenologyChartInstance;

  if (chartInstance && typeof chartInstance.setChartOpts === 'function' && chartContainer?.parentNode === element) {
    const chartOptions = createTemporalPhenologyChartOptions(config, chartContainer, data);
    const updateResult = chartInstance.setChartOpts(chartOptions);
    if (updateResult && typeof updateResult.then === 'function') {
      await updateResult;
    }
  } else {
    if (chartContainer?.parentNode === element) {
      chartContainer.remove();
    }

    chartContainer = createTemporalPhenologyChartContainer(element);
    element.appendChild(chartContainer);
    chartInstance = brcCharts.temporal(createTemporalPhenologyChartOptions(config, chartContainer, data));
  }

  if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
    return;
  }

  element.__tanvisTemporalPhenologyChartContainer = chartContainer;
  element.__tanvisTemporalPhenologyChartInstance = chartInstance;
  element.__tanvisTemporalPhenologyLatestData = data;

  if (hasStylesheet) {
    status.clear();
  }
}

async function fetchPhenologyOccurrences({ apiBase, taxonIdentifier, region }) {
  const normalizedTaxonIdentifier = typeof taxonIdentifier === 'string' ? taxonIdentifier.trim() : '';
  if (!normalizedTaxonIdentifier) {
    return [];
  }

  const resourceUrl = resolveResourceUrl(apiBase, OCCURRENCES_RESOURCE);
  const rows = [];
  let offset = 0;

  while (true) {
    const pageUrl = new URL(resourceUrl.toString());
    pageUrl.searchParams.set('taxon_identifier[eq]', normalizedTaxonIdentifier);
    if (region) {
      pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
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

function aggregateOccurrencesByWeek(occurrences) {
  const counts = Array(WEEKS_PER_YEAR).fill(0);

  for (const occurrence of occurrences) {
    const fromDate = normalizeOccurrenceDate(occurrence?.from_date);
    const toDate = normalizeOccurrenceDate(occurrence?.to_date);
    if (!fromDate || fromDate !== toDate) {
      continue;
    }

    const week = getIsoWeekNumber(fromDate);
    if (!week) {
      continue;
    }

    // if (week === 1 || week >= WEEKS_PER_YEAR) {
    //   console.log('[temporal-phenology-chart] exact-date occurrence in edge week', 
    //     {
    //     date: fromDate,
    //     week
    //   });
    // }

    if (week > WEEKS_PER_YEAR) {
      continue;
    }

    counts[week - 1] += 1;
  }

  return counts.map((count, index) => ({
    period: index + 1,
    count
  }));
}

function normalizeOccurrenceDate(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function getIsoWeekNumber(dateValue) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return null;
  }

  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const firstDayOfWeekYear = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date - firstDayOfWeekYear) / 86400000 + 1) / 7);
}

function createTemporalPhenologyChartOptions(config, chartContainer, data) {
  return {
    selector: `#${chartContainer.id}`,
    data,
    taxa: [''],
    metrics: [{ prop: 'count', label: 'Records', colour: RECORDS_COLOUR }],
    periodType: 'week',
    // minPeriodTrans: 1,
    // maxPeriodTrans: WEEKS_PER_YEAR,
    missingValues: 0,
    lineInterpolator: 'curveMonotoneX',
    chartStyle: config.chartType || 'line',
    showLegend: true,
    interactivity: 'none',
    axisLeftLabel: 'Number of records per week',
    axisLabelFontSize: 12,
    showLegend: false,
    minY: 0,
    perRow: 1,
    margin: { left: 48, right: 0, top: 20, bottom: 15 },
    ...(config.expand !== undefined ? { expand: config.expand } : {}),
    ...(config.width !== undefined ? { width: config.width } : {}),
    ...(config.height !== undefined ? { height: config.height } : {})
  };
}

function createTemporalPhenologyChartContainer(element) {
  const container = document.createElement('div');
  container.dataset.tanvisTemporalPhenologyChart = 'chart';

  if (!element.id) {
    chartIdCounter += 1;
    element.id = `tanvis-temporal-phenology-chart-${chartIdCounter}`;
  }

  container.id = `${element.id}__chart`;
  return container;
}

function getEffectiveRegion(config) {
  const configuredRegion = normalizeRegionContractValue(config.region);
  if (!config.control || typeof document === 'undefined') {
    return configuredRegion;
  }

  const controlElement = document.getElementById(config.control);
  if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')) {
    return normalizeRegionContractValue(controlElement.dataset.visRegion);
  }

  const latestEvent = getLatestControlEvent(config.control);
  if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
    return normalizeRegionContractValue(latestEvent.region);
  }

  return configuredRegion;
}

function subscribeToTaxonIdSource(taxonIdSourceId, onSpeciesSelected) {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const sourceElement = document.getElementById(taxonIdSourceId);
  if (!sourceElement) {
    return undefined;
  }

  const onTaxonIdentified = (event) => {
    const speciesId = event?.detail?.speciesId;
    if (typeof speciesId === 'string' && speciesId.trim()) {
      onSpeciesSelected(speciesId.trim());
    }
  };

  sourceElement.addEventListener('taxon-identified', onTaxonIdentified);
  return () => sourceElement.removeEventListener('taxon-identified', onTaxonIdentified);
}

function clearTaxonIdSourceSubscription(element) {
  const cleanup = element?.__tanvisTemporalPhenologyTaxonIdSourceCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }
  delete element.__tanvisTemporalPhenologyTaxonIdSourceCleanup;
}

function clearControlSubscription(element) {
  const cleanup = element?.__tanvisTemporalPhenologyControlCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }
  delete element.__tanvisTemporalPhenologyControlCleanup;
}

function getBrcChartsGlobal() {
  return typeof window === 'undefined' ? null : window.brccharts || null;
}

function getD3Global() {
  if (typeof globalThis !== 'undefined' && globalThis.d3) {
    return globalThis.d3;
  }
  return typeof window === 'undefined' ? null : window.d3 || null;
}
