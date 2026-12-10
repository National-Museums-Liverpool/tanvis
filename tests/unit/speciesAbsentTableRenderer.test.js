import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderSpeciesAbsentTable } from '../../src/renderers/speciesAbsentTable.js';
import { publishControlEvent } from '../../src/controls/controlBus.js';

describe('renderSpeciesAbsentTable', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.Tabulator;
  });

  it('fetches records with a last_record_date cutoff and renders a table', async () => {
    const tabulatorCalls = [];
    window.Tabulator = function Tabulator(container, options) {
      const handlers = {};
      tabulatorCalls.push({ container, options, handlers });
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on(eventName, handler) {
          handlers[eventName] = handler;
        },
        setData() {}
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            taxon_identifier: 'NHMSYS0000001001',
            scientific_name: 'Eristalis arbustorum',
            vernacular_name: 'Marmalade Hoverfly',
            vernacular_names: ['Marmalade Hoverfly'],
            last_record_date: '2023-08-12',
            geographic_region_identifier: 58
          }
        ]
      })
    });

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      tableResponsive: 'collapse'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('last_record_date%5Blte%5D=2024-12-31');
    expect(String(fetchMock.mock.calls[0][0])).toContain('include=taxon');
    expect(String(fetchMock.mock.calls[0][0])).toContain('limit=10');
    expect(String(fetchMock.mock.calls[0][0])).toContain('offset=0');
    expect(tabulatorCalls).toHaveLength(1);
    expect(tabulatorCalls[0].options.responsiveLayout).toBe('collapse');
    expect(tabulatorCalls[0].options.columns).toHaveLength(8);
    expect(tabulatorCalls[0].options.data).toBeUndefined();
    expect(element.querySelector('[data-tabulator-mounted="true"]')).not.toBeNull();
    expect(element.textContent).toContain('on or before 2024');
  });

  it('includes the selected region in the header text', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      region: 'vc59'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const header = element.querySelector('.tanvis-table-header-text');
    expect(header).not.toBeNull();
    expect(header?.tagName).toBe('DIV');
    expect(header?.textContent).toContain('for vc59');
    expect(Array.from(header.querySelectorAll('em'), (node) => node.textContent)).toEqual(['2024', 'vc59']);
  });

  it('emits taxon-identified with speciesId on row click', async () => {
    const tabulatorCalls = [];
    window.Tabulator = function Tabulator(container, options) {
      const handlers = {};
      tabulatorCalls.push({ container, options, handlers });
      return {
        on(eventName, handler) {
          handlers[eventName] = handler;
        }
      };
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            taxon_identifier: 'NHMSYS0000001002',
            scientific_name: 'Criorhina berberina',
            vernacular_name: 'Hairy-eyed Hoverfly',
            vernacular_names: ['Hairy-eyed Hoverfly'],
            last_record_date: '2022-05-03',
            geographic_region_identifier: 59
          }
        ]
      })
    });

    const element = document.createElement('div');
    const selectedSpeciesIds = [];
    element.addEventListener('taxon-identified', (event) => {
      selectedSpeciesIds.push(event.detail?.speciesId);
    });

    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const rowClickHandler = tabulatorCalls[0].handlers.rowClick;
    rowClickHandler({}, {
      getData() {
        return { speciesId: 'NHMSYS0000001002' };
      }
    });

    expect(selectedSpeciesIds).toEqual(['NHMSYS0000001002']);
  });

  it('shows a clear error when Tabulator is not available', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.textContent).toContain('Tabulator is not available');
  });

  it('renders a Group column and updates it when the label mode toggle changes without refetching', async () => {
    const tabulatorInstances = [];

    window.Tabulator = function Tabulator(container, options) {
      const instance = {
        on() {},
        getData() {
          return Array.isArray(instance.__rows) ? instance.__rows : [];
        },
        setData(rows) {
          instance.__rows = rows;
        }
      };
      tabulatorInstances.push({ container, options, instance });
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return instance;
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            taxon_identifier: 'NHMSYS0000001001',
            taxon__scientific_name: 'Eristalis arbustorum',
            taxon__vernacular_name: 'Marmalade Hoverfly',
            taxon_group__title: 'Diptera',
            taxon_group__friendly: 'Flies',
            last_record_date: '2023-08-12'
          }
        ]
      })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent-label';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonGroupLabelMode = 'scientific';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      control: 'vc-control-species-absent-label'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const groupColumn = tabulatorInstances[0].options.columns.find((column) => column.title === 'Group');
    expect(groupColumn).toBeDefined();
    expect(element.__tanvisLatestRows[0].taxonGroup).toBe('Diptera');

    publishControlEvent('vc-control-species-absent-label', {
      type: 'language-change',
      labelMode: 'vernacular'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.__tanvisLatestRows[0].taxonGroup).toBe('Flies');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    controlElement.remove();
  });

  it('uses the table adapter groupId to filter requests when no control-block value is present', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const isTaxonGroupsRequest = new URL(String(input)).pathname.endsWith('/taxon-groups');
      return {
        ok: true,
        json: async () => ({
          data: isTaxonGroupsRequest
            ? [{ external_key: 'diptera', title: 'Diptera', friendly: 'Flies' }]
            : []
        })
      };
    });

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      groupId: 'diptera'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    // A taxon-groups lookup (for the summary's friendly name) may be fetched
    // ahead of the data request, so search all calls rather than assuming index 0.
    const requestedUrls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(requestedUrls.some((url) => url.includes('taxon_group__external_key%5Beq%5D=diptera'))).toBe(true);
    const summary = element.querySelector('.tanvis-table-header-text');
    expect(summary?.textContent).toContain('for taxon group Diptera');
    expect(Array.from(summary.querySelectorAll('em'), (node) => node.textContent))
      .toEqual(['2024', 'all regions', 'Diptera']);
  });

  it('includes control-block taxon-group and refetches when the group changes', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      control: 'vc-control-species-absent'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    controlElement.dataset.visTaxonGroup = 'diptera';
    publishControlEvent('vc-control-species-absent', {
      type: 'higher-taxon-change',
      taxonGroup: 'diptera',
      taxonOrder: '',
      taxonFamily: ''
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('taxon_group__external_key%5Beq%5D=diptera');
    expect(String(fetchMock.mock.calls[1][0])).toContain('include=taxon');
  });

  it('uses only endYear from year-range-change and preserves it when the region changes', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent-years';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2020,
      control: controlElement.id
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    publishControlEvent(controlElement.id, {
      type: 'year-range-change',
      startYear: 2010,
      endYear: 2024
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('last_record_date%5Blte%5D=2020-12-31');
    expect(String(fetchMock.mock.calls[1][0])).toContain('last_record_date%5Blte%5D=2024-12-31');
    expect(element.querySelector('.tanvis-table-header-text')?.textContent).toContain('on or before 2024');
    expect(Array.from(element.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['2024', 'all regions']);

    controlElement.dataset.visRegion = '59';
    publishControlEvent(controlElement.id, {
      type: 'region-change',
      region: 59
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toContain('last_record_date%5Blte%5D=2024-12-31');
    expect(String(fetchMock.mock.calls[2][0])).toContain('higher_geography_identifier%5Beq%5D=59');

    element.__tanvisControlCleanup?.();
    controlElement.remove();
  });

  it('filters by configured family and reacts to linked order and family selections', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return { on() {} };
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent-higher-taxa';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonOrder = '';
    controlElement.dataset.visTaxonFamily = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      familyName: 'Nymphalidae',
      orderName: 'Lepidoptera',
      groupId: 'diptera',
      control: controlElement.id
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const getStatsUrls = () => fetchMock.mock.calls
      .map((call) => new URL(String(call[0])))
      .filter((url) => url.pathname.endsWith('/taxon-stats'));
    let statsUrls = getStatsUrls();
    expect(statsUrls[0].searchParams.get('family__scientific_name[eq]')).toBe('Nymphalidae');
    expect(statsUrls[0].searchParams.has('order__scientific_name[eq]')).toBe(false);
    expect(statsUrls[0].searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(statsUrls[0].searchParams.get('include')).toContain('parent-taxa');

    controlElement.dataset.visTaxonOrder = 'Lepidoptera';
    publishControlEvent(controlElement.id, {
      type: 'higher-taxon-change',
      taxonGroup: '',
      taxonOrder: 'Lepidoptera',
      taxonFamily: ''
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    statsUrls = getStatsUrls();
    expect(statsUrls).toHaveLength(2);
    expect(statsUrls[1].searchParams.get('order__scientific_name[eq]')).toBe('Lepidoptera');
    expect(statsUrls[1].searchParams.has('family__scientific_name[eq]')).toBe(false);
    expect(statsUrls[1].searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(element.querySelector('.tanvis-table-header-text')?.textContent).toContain('for order Lepidoptera');
    expect(Array.from(element.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['2024', 'all regions', 'Lepidoptera']);

    controlElement.dataset.visTaxonFamily = 'Nymphalidae';
    publishControlEvent(controlElement.id, {
      type: 'higher-taxon-change',
      taxonGroup: '',
      taxonOrder: 'Lepidoptera',
      taxonFamily: 'Nymphalidae'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    statsUrls = getStatsUrls();
    expect(statsUrls).toHaveLength(3);
    expect(statsUrls[2].searchParams.get('family__scientific_name[eq]')).toBe('Nymphalidae');
    expect(statsUrls[2].searchParams.has('order__scientific_name[eq]')).toBe(false);
    expect(statsUrls[2].searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(element.querySelector('.tanvis-table-header-text')?.textContent).toContain('for family Nymphalidae');
    expect(Array.from(element.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['2024', 'all regions', 'Nymphalidae']);

    element.__tanvisControlCleanup?.();
    controlElement.remove();
  });

  it('keeps the table adapter groupId when the control block is at the default all-groups value', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent-all-groups';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      control: 'vc-control-species-absent-all-groups',
      groupId: 'diptera'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(String(fetchMock.mock.calls[0][0])).toContain('taxon_group__external_key%5Beq%5D=diptera');
  });

  it('uses the control-block language when present and overrides the table language', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent-language';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonGroupLabelMode = 'vernacular';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      control: 'vc-control-species-absent-language',
      language: 'scientific'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.dataset.visTaxonGroupLabelMode).toBe('vernacular');
  });

  it('filters taxon-stats requests by the selected VC through higher_geography_identifier', async () => {
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {}
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-species-absent-region';
    controlElement.dataset.visRegion = 'vc-60';
    controlElement.dataset.visTaxonGroup = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderSpeciesAbsentTable(element, {
      type: 'species-absent-table',
      year: 2024,
      control: 'vc-control-species-absent-region'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(String(fetchMock.mock.calls[0][0])).toContain('higher_geography_identifier%5Beq%5D=60');
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('geographic_region_identifier%5Beq%5D');
  });
});
