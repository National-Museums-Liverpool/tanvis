import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderTemporalPhenologyChart } from '../../src/renderers/temporalPhenologyChart.js';
import { publishControlEvent } from '../../src/controls/controlBus.js';

describe('renderTemporalPhenologyChart', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.d3;
    delete window.brccharts;
    document.body.innerHTML = '';
    document.head.querySelectorAll('link[rel="stylesheet"]').forEach((link) => link.remove());
  });

  it('fetches occurrences and charts exact-date records by week with one metric', async () => {
    window.d3 = {};
    const temporal = vi.fn(() => ({}));
    window.brccharts = { temporal };
    document.head.innerHTML += '<link rel="stylesheet" href="brccharts.umd.css">';

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { from_date: '2020-01-01', to_date: '2020-01-01' },
          { from_date: '2020-01-02', to_date: '2020-01-02' },
          { from_date: '2020-02-01', to_date: '2020-02-01' },
          { from_date: '2020-02-03', to_date: '2020-02-04' },
          { from_date: '2020-12-24', to_date: '2020-12-24' },
          { from_date: '2020-12-31', to_date: '2020-12-31' },
          { from_date: 'not-a-date', to_date: 'not-a-date' }
        ]
      })
    });

    const element = document.createElement('div');
    element.id = 'temporal-phenology';
    document.body.appendChild(element);

    renderTemporalPhenologyChart(element, {
      type: 'temporal-phenology-chart',
      taxonId: 'NHMSYS0001234567',
      chartType: 'bar',
      recordsColour: '#9333ea',
      region: 'mb',
      startYear: 2020,
      endYear: 2020,
      width: 500,
      height: 300
    });

    await vi.waitFor(() => expect(temporal).toHaveBeenCalledTimes(1));

    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.pathname).toBe('/api/v1/occurrences');
    expect(requestUrl.searchParams.get('taxon_identifier[eq]')).toBe('NHMSYS0001234567');
    expect(requestUrl.searchParams.get('higher_geography_identifier[eq]')).toBe('MB');
    expect(requestUrl.searchParams.get('from_date[gte]')).toBe('2020-01-01');
    expect(requestUrl.searchParams.get('to_date[lte]')).toBe('2020-12-31');
    expect(requestUrl.searchParams.get('limit')).toBe('10000');
    expect(requestUrl.searchParams.get('offset')).toBe('0');

    const options = temporal.mock.calls[0][0];
    expect(options).toMatchObject({
      periodType: 'week',
      chartStyle: 'bar',
      missingValues: 0,
      showLegend: true,
      margin: { left: 40 },
      width: 500,
      height: 300,
      footer: 'Records from 2020-01-01 to 2020-12-31',
      metrics: [{ prop: 'count', label: 'Records (MBB)', colour: '#9333ea' }]
    });
    expect(options).not.toHaveProperty('axisLeftLabel');
    expect(options.metrics).toHaveLength(1);
    expect(options.data).toHaveLength(52);
    expect(options.data[0]).toEqual({ period: 1, count: 2 });
    expect(options.data[4]).toEqual({ period: 5, count: 1 });
    expect(options.data[51]).toEqual({ period: 52, count: 1 });
    expect(options.data.reduce((total, row) => total + row.count, 0)).toBe(4);
  });

  it('refreshes for linked region and taxon changes', async () => {
    window.d3 = {};
    const chartInstance = { setChartOpts: vi.fn() };
    const temporal = vi.fn(() => chartInstance);
    window.brccharts = { temporal };
    document.head.innerHTML += '<link rel="stylesheet" href="brccharts.umd.css">';

    const requestedUrls = [];
    const pendingResponses = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation((request) => {
      requestedUrls.push(new URL(request));
      return new Promise((resolve) => pendingResponses.push(resolve));
    });

    const control = document.createElement('div');
    control.id = 'phenology-control';
    control.dataset.visRegion = '58';
    document.body.appendChild(control);

    const source = document.createElement('div');
    source.id = 'phenology-source';
    document.body.appendChild(source);

    const element = document.createElement('div');
    element.id = 'linked-phenology';
    document.body.appendChild(element);

    renderTemporalPhenologyChart(element, {
      type: 'temporal-phenology-chart',
      taxonId: 'TAXON-1',
      control: control.id,
      taxonIdSource: source.id,
      width: 300
    });

    await vi.waitFor(() => expect(requestedUrls).toHaveLength(1));
    pendingResponses[0]({ ok: true, json: async () => ({ data: [] }) });
    await vi.waitFor(() => expect(temporal).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(element.__tanvisTemporalPhenologyChartInstance).toBe(chartInstance));
    const chartContainer = element.querySelector('[data-tanvis-temporal-phenology-chart="chart"]');
    const chartSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chartContainer.appendChild(chartSvg);
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      right: 700,
      bottom: 500,
      width: 600,
      height: 400,
      x: 100,
      y: 100,
      toJSON: () => ({})
    });
    vi.spyOn(chartSvg, 'getBoundingClientRect').mockReturnValue({
      left: 250,
      top: 160,
      right: 550,
      bottom: 340,
      width: 300,
      height: 180,
      x: 250,
      y: 160,
      toJSON: () => ({})
    });
    expect(requestedUrls[0].searchParams.get('higher_geography_identifier[eq]')).toBe('58');

    publishControlEvent(control.id, { type: 'region-change', region: 59 });
    await vi.waitFor(() => expect(requestedUrls).toHaveLength(2));
    const loadingIndicator = element.querySelector('[data-tanvis-phenology-loading]');
    expect(loadingIndicator).not.toBeNull();
    expect(loadingIndicator.style.left).toBe('150px');
    expect(loadingIndicator.style.top).toBe('60px');
    expect(loadingIndicator.style.width).toBe('300px');
    expect(loadingIndicator.style.height).toBe('180px');
    expect(element.querySelector('[data-tanvis-temporal-phenology-chart="chart"]')).not.toBeNull();
    expect(element.querySelector('.tanvis-vis-status')).toBeNull();
    pendingResponses[1]({ ok: true, json: async () => ({ data: [] }) });
    await vi.waitFor(() => expect(chartInstance.setChartOpts).toHaveBeenCalledTimes(1));
    expect(chartInstance.setChartOpts.mock.calls[0][0].metrics[0].label).toBe('Records (vc59)');
    expect(element.querySelector('[data-tanvis-phenology-loading]')).toBeNull();
    expect(requestedUrls[1].searchParams.get('higher_geography_identifier[eq]')).toBe('59');

    source.dispatchEvent(new CustomEvent('taxon-identified', {
      detail: { speciesId: 'TAXON-2' }
    }));
    await vi.waitFor(() => expect(requestedUrls).toHaveLength(3));
    expect(element.querySelector('[data-tanvis-phenology-loading]')).not.toBeNull();
    expect(requestedUrls[2].searchParams.get('taxon_identifier[eq]')).toBe('TAXON-2');
    expect(requestedUrls[2].searchParams.get('higher_geography_identifier[eq]')).toBe('59');
    pendingResponses[2]({ ok: true, json: async () => ({ data: [] }) });
    await vi.waitFor(() => expect(chartInstance.setChartOpts).toHaveBeenCalledTimes(2));
    expect(element.querySelector('[data-tanvis-phenology-loading]')).toBeNull();
  });

  it('filters and refreshes for linked year-range changes', async () => {
    window.d3 = {};
    const chartInstance = { setChartOpts: vi.fn() };
    const temporal = vi.fn(() => chartInstance);
    window.brccharts = { temporal };
    document.head.innerHTML += '<link rel="stylesheet" href="brccharts.umd.css">';

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const control = document.createElement('div');
    control.id = 'phenology-year-control';
    control.dataset.visRegion = '58';
    document.body.appendChild(control);

    const element = document.createElement('div');
    element.id = 'phenology-year-chart';
    document.body.appendChild(element);

    renderTemporalPhenologyChart(element, {
      type: 'temporal-phenology-chart',
      taxonId: 'TAXON-1',
      control: control.id,
      startYear: 2018,
      endYear: 2020
    });

    await vi.waitFor(() => expect(temporal).toHaveBeenCalledTimes(1));
    const initialUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(initialUrl.searchParams.get('from_date[gte]')).toBe('2018-01-01');
    expect(initialUrl.searchParams.get('to_date[lte]')).toBe('2020-12-31');
    expect(temporal.mock.calls[0][0].footer).toBe('Records from 2018-01-01 to 2020-12-31');

    publishControlEvent(control.id, {
      type: 'year-range-change',
      startYear: 2021,
      endYear: 2023
    });

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(chartInstance.setChartOpts).toHaveBeenCalledTimes(1));

    const updatedUrl = new URL(fetchMock.mock.calls[1][0]);
    expect(updatedUrl.searchParams.get('from_date[gte]')).toBe('2021-01-01');
    expect(updatedUrl.searchParams.get('to_date[lte]')).toBe('2023-12-31');
    expect(chartInstance.setChartOpts.mock.calls[0][0].footer).toBe('Records from 2021-01-01 to 2023-12-31');

    element.__tanvisTemporalPhenologyControlCleanup?.();
    control.remove();
  });
});
