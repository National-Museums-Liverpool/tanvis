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

    const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => {});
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
      region: 'vc-58',
      width: 500,
      height: 300
    });

    await vi.waitFor(() => expect(temporal).toHaveBeenCalledTimes(1));

    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.pathname).toBe('/api/v1/occurrences');
    expect(requestUrl.searchParams.get('taxon_identifier[eq]')).toBe('NHMSYS0001234567');
    expect(requestUrl.searchParams.get('higher_geography_identifier[eq]')).toBe('58');
    expect(requestUrl.searchParams.get('limit')).toBe('10000');
    expect(requestUrl.searchParams.get('offset')).toBe('0');

    const options = temporal.mock.calls[0][0];
    expect(options).toMatchObject({
      periodType: 'week',
      chartStyle: 'bar',
      missingValues: 0,
      width: 500,
      height: 300,
      metrics: [{ prop: 'count', label: 'Records', colour: '#1d4ed8' }]
    });
    expect(options.metrics).toHaveLength(1);
    expect(options.data).toHaveLength(52);
    expect(options.data[0]).toEqual({ period: 1, count: 2 });
    expect(options.data[4]).toEqual({ period: 5, count: 1 });
    expect(options.data[51]).toEqual({ period: 52, count: 1 });
    expect(options.data.reduce((total, row) => total + row.count, 0)).toBe(4);
    expect(consoleLog).toHaveBeenCalledWith(
      '[temporal-phenology-chart] exact-date occurrence in edge week',
      { date: '2020-01-01', week: 1 }
    );
    expect(consoleLog).toHaveBeenCalledWith(
      '[temporal-phenology-chart] exact-date occurrence in edge week',
      { date: '2020-12-24', week: 52 }
    );
    expect(consoleLog).toHaveBeenCalledWith(
      '[temporal-phenology-chart] exact-date occurrence in edge week',
      { date: '2020-12-31', week: 53 }
    );
  });

  it('refreshes for linked region and taxon changes', async () => {
    window.d3 = {};
    const chartInstance = { setChartOpts: vi.fn() };
    const temporal = vi.fn(() => chartInstance);
    window.brccharts = { temporal };
    document.head.innerHTML += '<link rel="stylesheet" href="brccharts.umd.css">';

    const requestedUrls = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (request) => {
      requestedUrls.push(new URL(request));
      return {
        ok: true,
        json: async () => ({ data: [] })
      };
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
      taxonIdSource: source.id
    });

    await vi.waitFor(() => expect(requestedUrls).toHaveLength(1));
    await vi.waitFor(() => expect(temporal).toHaveBeenCalledTimes(1));
    expect(requestedUrls[0].searchParams.get('higher_geography_identifier[eq]')).toBe('58');

    publishControlEvent(control.id, { type: 'region-change', region: 59 });
    await vi.waitFor(() => expect(requestedUrls).toHaveLength(2));
    await vi.waitFor(() => expect(chartInstance.setChartOpts).toHaveBeenCalledTimes(1));
    expect(requestedUrls[1].searchParams.get('higher_geography_identifier[eq]')).toBe('59');

    source.dispatchEvent(new CustomEvent('taxon-identified', {
      detail: { speciesId: 'TAXON-2' }
    }));
    await vi.waitFor(() => expect(requestedUrls).toHaveLength(3));
    expect(requestedUrls[2].searchParams.get('taxon_identifier[eq]')).toBe('TAXON-2');
    expect(requestedUrls[2].searchParams.get('higher_geography_identifier[eq]')).toBe('59');
    await vi.waitFor(() => expect(chartInstance.setChartOpts).toHaveBeenCalledTimes(2));
  });
});
