import { clearElement } from '../utils/dom.js';
import { normalizeErrorMessage } from '../utils/apiError.js';
import { createVisStatusReporter, ensureStylesheetDependency } from '../utils/visStatus.js';
import { fetchJson, getListData, resolveResourceUrl } from '../utils/api.js';
import { resolveApiBase } from '../config/apiBase.js';
import { getLatestControlEvent, subscribeToControl } from '../controls/controlBus.js';
import { normalizeRegionContractValue } from '../controls/regionControls.js';
import { ensureSharedStyles } from '../styles/sharedStyles.js';
import { formatRegionLabel } from '../utils/region.js';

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
        const hasChart = element.__tanvisTemporalPhenologyChartContainer?.parentNode === element;
        if (hasChart) {
          showTemporalPhenologyLoadingIndicator(element, loadId);
        } else {
          status.showInfo('Loading...');
        }

        loadTemporalPhenologyChart(element, currentConfig, status, loadId)
          .then(() => {
            if (element.__tanvisTemporalPhenologyLoadId === loadId) {
              hideTemporalPhenologyLoadingIndicator(element, loadId);
            }
          })
          .catch((error) => {
            if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
              return;
            }

            hideTemporalPhenologyLoadingIndicator(element, loadId);
            status.showError(normalizeErrorMessage(error, 'Failed to render temporal phenology chart'));
          });
      };

      if (renderConfig.control) {
        const controlCleanup = subscribeToControl(renderConfig.control, (event) => {
          if (!event) {
            return;
          }

          const currentConfig = element.__tanvisTemporalPhenologyConfig || renderConfig;
          if (event.type === 'year-range-change') {
            const startYear = normalizePhenologyYear(event.startYear);
            const endYear = normalizePhenologyYear(event.endYear);
            if (startYear === undefined || endYear === undefined) {
              console.error('Ignoring invalid year-range-change event for temporal phenology chart', event);
              return;
            }

            refresh({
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

function showTemporalPhenologyLoadingIndicator(element, loadId) {
  ensureSharedStyles();
  element.classList.add('tanvis-map-data-container');

  let indicator = element.querySelector('[data-tanvis-phenology-loading]');
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.className = 'tanvis-map-loading';
    indicator.dataset.tanvisPhenologyLoading = '';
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
    element.appendChild(indicator);
  }

  indicator.dataset.loadId = String(loadId);
  const chartContainer = element.querySelector('[data-tanvis-temporal-phenology-chart="chart"]');
  const chartSurface = chartContainer?.querySelector('svg') || chartContainer || element;

  if (indicator.__tanvisPositionIndicator) {
    window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
  }

  const positionIndicator = () => {
    if (!chartSurface.isConnected || !element.isConnected) {
      return;
    }

    const surfaceBounds = chartSurface.getBoundingClientRect();
    const containerBounds = element.getBoundingClientRect();
    indicator.style.left = `${surfaceBounds.left - containerBounds.left}px`;
    indicator.style.top = `${surfaceBounds.top - containerBounds.top}px`;
    indicator.style.width = `${surfaceBounds.width}px`;
    indicator.style.height = `${surfaceBounds.height}px`;
  };

  indicator.__tanvisPositionIndicator = positionIndicator;
  positionIndicator();
  window.addEventListener('resize', positionIndicator);
}

function hideTemporalPhenologyLoadingIndicator(element, loadId) {
  const indicator = element.querySelector('[data-tanvis-phenology-loading]');
  if (indicator?.dataset.loadId === String(loadId)) {
    if (indicator.__tanvisPositionIndicator) {
      window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
    }
    indicator.remove();
  }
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
    region: config.region,
    startYear: config.startYear,
    endYear: config.endYear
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

async function fetchPhenologyOccurrences({ apiBase, taxonIdentifier, region, startYear, endYear }) {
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
    const startDate = formatCalendarYearBoundary(startYear, '01-01');
    const endDate = formatCalendarYearBoundary(endYear, '12-31');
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

function formatCalendarYearBoundary(value, monthAndDay) {
  const year = normalizePhenologyYear(value);
  return year === undefined ? undefined : `${year}-${monthAndDay}`;
}

function normalizePhenologyYear(value) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const year = Number(value);
  return Number.isInteger(year) && year >= 1000 && year <= 3000
    ? year
    : undefined;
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
    metrics: [{
      prop: 'count',
      label: `Records (${formatRegionLabel(config.region)})`,
      colour: config.recordsColour || RECORDS_COLOUR
    }],
    periodType: 'week',
    // minPeriodTrans: 1,
    // maxPeriodTrans: WEEKS_PER_YEAR,
    footer: formatPhenologyDateRange(config.startYear, config.endYear),
    missingValues: 0,
    lineInterpolator: 'curveMonotoneX',
    chartStyle: config.chartType || 'line',
    showLegend: true,
    interactivity: 'none',
    axisLabelFontSize: 12,
    minY: 0,
    perRow: 1,
    margin: { left: 40, right: 0, top: 20, bottom: 15 },
    ...(config.expand !== undefined ? { expand: config.expand } : {}),
    ...(config.width !== undefined ? { width: config.width } : {}),
    ...(config.height !== undefined ? { height: config.height } : {})
  };
}

function formatPhenologyDateRange(startYear, endYear) {
  const startDate = formatCalendarYearBoundary(startYear, '01-01');
  const endDate = formatCalendarYearBoundary(endYear, '12-31');

  if (startDate && endDate) {
    return `Records from ${startDate} to ${endDate}`;
  }
  if (startDate) {
    return `Records from ${startDate} onwards`;
  }
  if (endDate) {
    return `Records through ${endDate}`;
  }
  return 'Records from all dates';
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
