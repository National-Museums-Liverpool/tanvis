import * as d3 from 'd3';
import { beforeEach, describe, it, expect, vi, afterEach } from 'vitest';
import { renderGridStatsMap } from '../../src/renderers/gridStatsMap.js';
import { publishControlEvent } from '../../src/controls/controlBus.js';

describe('renderGridStatsMap', () => {
  beforeEach(() => {
    globalThis.d3 = d3;
    globalThis.L = {};
    window.L = globalThis.L;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.brcatlas;
    delete window.L;
    delete globalThis.L;
  });

  it('uses setMapType and redrawMap when switching to Species without recreating map', async () => {
    const svgMapCalls = [];
    const setMapTypeCalls = [];
    let redrawCalls = 0;

    window.brcatlas = {
      svgMap: (opts) => {
        svgMapCalls.push(opts);
        return {
          setMapType: (value) => setMapTypeCalls.push(value),
          redrawMap: () => {
            redrawCalls += 1;
          }
        };
      }
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            square: 'SJ58'
          }
        ]
      })
    });

    const element = document.createElement('div');
    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'vc-58',
      gridStatsType: 'switch'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(svgMapCalls).toHaveLength(1);
    expect(svgMapCalls[0].mapTypesKey).toBe('grid-stats-records');

    const speciesInput = element.querySelector('input[type="radio"][value="species"]');
    expect(speciesInput).not.toBeNull();

    speciesInput.checked = true;
    speciesInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect(setMapTypeCalls).toEqual(['grid-stats-species']);
    expect(redrawCalls).toBe(2);
    expect(svgMapCalls).toHaveLength(1);
  });

  it('hides the switch and defaults mapTypesKey to species when gridStatsType is species', async () => {
    const svgMapCalls = [];

    window.brcatlas = {
      svgMap: (opts) => {
        svgMapCalls.push(opts);
        return {
          redrawMap: () => {}
        };
      }
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'vc-58',
      gridStatsType: 'species'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(svgMapCalls).toHaveLength(1);
    expect(svgMapCalls[0].mapTypesKey).toBe('grid-stats-species');
    expect(element.querySelector('.tanvis-grid-stats-switch')).toBeNull();
  });

  it('uses the rarity map type when gridStatsType is rarity', async () => {
    const svgMapCalls = [];

    window.brcatlas = {
      svgMap: (opts) => {
        svgMapCalls.push(opts);
        return {
          redrawMap: () => {}
        };
      }
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'vc-58',
      gridStatsType: 'rarity'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(svgMapCalls).toHaveLength(1);
    expect(svgMapCalls[0].mapTypesKey).toBe('grid-stats-rarity');
    expect(element.querySelector('.tanvis-grid-stats-switch')).toBeNull();
  });

  it('uses control-driven vc values to filter grid-square stats by the corresponding geographic region identifier', async () => {
    const requestedUrls = [];

    window.brcatlas = {
      svgMap: (opts) => ({
        setMapType() {},
        redrawMap() {}
      })
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      requestedUrls.push(String(url));
      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'control';
    controlElement.dataset.visRegion = 'vc-all';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'vc-all',
      gridStatsType: 'switch',
      control: 'control'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    publishControlEvent('control', { type: 'region-change', region: 'vc-58' });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(requestedUrls.at(-1)).toContain('higher_geography_identifier%5Bin%5D=58');

    controlElement.remove();
  });

  it('uppercases named regions in grid stats queries', async () => {
    const requestedUrls = [];
    window.brcatlas = {
      svgMap: () => ({ setMapType() {}, redrawMap() {} })
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      requestedUrls.push(new URL(url));
      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'lern',
      gridStatsType: 'species'
    });

    await vi.waitFor(() => {
      expect(requestedUrls.some((url) => url.pathname.endsWith('/grid-square-stats'))).toBe(true);
    });

    const requestUrl = requestedUrls.find((url) => url.pathname.endsWith('/grid-square-stats'));
    expect(requestUrl.searchParams.get('higher_geography_identifier[in]')).toBe('LERN');
  });

  it('supports mapType switch with initial static render and toggles to leaflet without refetching', async () => {
    const svgMapCalls = [];
    const leafletMapCalls = [];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            square: 'SJ58',
            occurrences_count: 12,
            species_count: 4
          }
        ]
      })
    });

    window.brcatlas = {
      svgMap: (opts) => {
        svgMapCalls.push(opts);
        return {
          setMapType: () => {},
          redrawMap: () => {}
        };
      },
      leafletMap: (opts) => {
        leafletMapCalls.push(opts);
        return {
          lmap: {
            setView: () => {}
          },
          setMapType: () => {},
          redrawMap: () => {}
        };
      }
    };

    const element = document.createElement('div');
    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'switch',
      region: 'vc-58',
      gridStatsType: 'switch',
      downloadButton: true
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(svgMapCalls).toHaveLength(1);
    expect(leafletMapCalls).toHaveLength(0);

    const controls = element.querySelector('.tanvis-grid-stats-map-controls');
    expect(controls).not.toBeNull();
    const row = controls.children[0];
    expect(row.classList.contains('tanvis-map-controls-row')).toBe(true);
    expect(row.children[0].classList.contains('tanvis-grid-stats-map-type-switch')).toBe(true);
    expect(row.children[1].classList.contains('tanvis-map-download-button')).toBe(true);
    expect(controls.children[1].classList.contains('tanvis-grid-stats-switch')).toBe(true);

    const leafletInput = element.querySelector('input[type="radio"][value="leaflet"]');
    expect(leafletInput).not.toBeNull();
    leafletInput.checked = true;
    leafletInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(svgMapCalls).toHaveLength(1);
    expect(leafletMapCalls).toHaveLength(1);
    expect(leafletMapCalls[0].mapTypesKey).toBe('grid-stats-records');
  });

  it('includes a rarity option and resolves a rarity payload for it', async () => {
    const mapTypeHandlers = {};

    window.brcatlas = {
      svgMap: (opts) => {
        Object.assign(mapTypeHandlers, opts.mapTypesSel);
        return {
          setMapType() {},
          redrawMap() {}
        };
      }
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            square: 'SJ58',
            occurrences_count: 12,
            species_count: 4
          }
        ]
      })
    });

    const element = document.createElement('div');

    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'vc-58',
      gridStatsType: 'switch'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const rarityInput = element.querySelector('input[type="radio"][value="rarity"]');
    expect(rarityInput).not.toBeNull();

    const payload = await mapTypeHandlers['grid-stats-rarity']();

    expect(payload.records).toEqual([
      expect.objectContaining({
        gr: 'SJ58',
        val: undefined,
        colour: 'black'
      })
    ]);
  });

  it('uses host element dataset values for grid stats dot styling', async () => {
    const mapTypeHandlers = {};

    window.brcatlas = {
      svgMap: (opts) => {
        Object.assign(mapTypeHandlers, opts.mapTypesSel);
        return {
          setMapType() {},
          redrawMap() {}
        };
      }
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            square: 'SJ58',
            occurrences_count: 12,
            species_count: 4
          }
        ]
      })
    });

    const element = document.createElement('div');
    element.dataset.visDotColour = 'magenta';
    element.dataset.visTransformation = 'sqrt';
    element.dataset.visDotShape = 'square';

    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'static',
      region: 'vc-58',
      gridStatsType: 'records'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const payload = await mapTypeHandlers['grid-stats-records']();

    expect(payload.shape).toBe('square');
    expect(payload.records[0]).toMatchObject({
      gr: 'SJ58',
      colour: 'magenta'
    });
  });

  it('preserves dataset dot styling when switching from static to leaflet', async () => {
    const mapTypeHandlers = {};

    window.brcatlas = {
      svgMap: (opts) => {
        Object.assign(mapTypeHandlers, opts.mapTypesSel);
        return {
          setMapType() {},
          redrawMap() {}
        };
      },
      leafletMap: (opts) => {
        Object.assign(mapTypeHandlers, opts.mapTypesSel);
        return {
          setMapType() {},
          redrawMap() {}
        };
      }
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            square: 'SJ58',
            occurrences_count: 12,
            species_count: 4
          }
        ]
      })
    });

    const element = document.createElement('div');
    element.dataset.visDotColour = 'magenta';
    element.dataset.visTransformation = 'sqrt';
    element.dataset.visDotShape = 'square';

    renderGridStatsMap(element, {
      type: 'grid-stats-map',
      mapType: 'switch',
      region: 'vc-58',
      gridStatsType: 'records'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const leafletInput = element.querySelector('input[type="radio"][value="leaflet"]');
    leafletInput.checked = true;
    leafletInput.dispatchEvent(new Event('change', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 0));

    const payload = await mapTypeHandlers['grid-stats-records']();

    expect(payload.shape).toBe('square');
    expect(payload.records[0]).toMatchObject({ colour: 'magenta' });
  });
});
