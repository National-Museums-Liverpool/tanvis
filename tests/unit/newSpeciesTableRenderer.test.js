import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderNewSpeciesTable } from '../../src/renderers/newSpeciesTable.js';
import { publishControlEvent } from '../../src/controls/controlBus.js';

function createMockTabulator({ onInitialRequest } = {}) {
  return function Tabulator(container, options) {
    container.dataset.tabulatorMounted = 'true';

    if (typeof options?.ajaxRequestFunc === 'function') {
      void Promise.resolve().then(() => {
        if (typeof onInitialRequest === 'function') {
          onInitialRequest(options);
          return;
        }

        return options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      });
    }

    return {
      on() {},
      setData() {}
    };
  };
}

describe('renderNewSpeciesTable', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.Tabulator;
  });

  it('fetches records between start and end dates and renders a table', async () => {
    const tabulatorCalls = [];
    window.Tabulator = function Tabulator(container, options) {
      tabulatorCalls.push({ container, options });
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {},
        setData(data) {
          options.data = data;
        }
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            taxon_identifier: '2001',
            scientific_name: 'Eristalis tenax',
            vernacular_name: 'Drone Fly',
            vernacular_names: ['Drone Fly'],
            first_record_date: '2025-04-12',
            geographic_region_identifier: 58
          }
        ]
      })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      region: 'vc58',
      tableResponsive: 'false'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('first_record_date%5Bgte%5D=2025-01-01');
    expect(String(fetchMock.mock.calls[0][0])).toContain('first_record_date%5Blte%5D=2025-12-31');
    expect(String(fetchMock.mock.calls[0][0])).toContain('include=taxon');
    expect(String(fetchMock.mock.calls[0][0])).toContain('limit=10');
    expect(String(fetchMock.mock.calls[0][0])).toContain('offset=0');
    expect(tabulatorCalls).toHaveLength(1);
    expect(tabulatorCalls[0].options.pagination).toBe(true);
    expect(tabulatorCalls[0].options.responsiveLayout).toBe(false);
    expect(tabulatorCalls[0].options.columns).toHaveLength(9);
    expect(tabulatorCalls[0].options.data).toBeUndefined();
    expect(element.textContent).toContain('1 new species between 2025-01-01 and 2025-12-31');
    expect(Array.from(element.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['2025-01-01', '2025-12-31', 'vc58']);
  });

  it('includes the selected region in the header text', async () => {
    window.Tabulator = createMockTabulator();

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      region: '59'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const header = element.querySelector('.tanvis-table-header-text');
    expect(header).not.toBeNull();
    expect(header?.tagName).toBe('DIV');
    expect(header?.textContent).toContain('for vc59');
    expect(Array.from(header.querySelectorAll('em'), (node) => node.textContent))
      .toEqual(['2025-01-01', '2025-12-31', 'vc59']);
  });

  it('uses the current date when endDate is omitted', async () => {
    window.Tabulator = createMockTabulator();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ records: [] })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const today = new Date().toISOString().slice(0, 10);
    expect(String(fetchMock.mock.calls[0][0])).toContain(`first_record_date%5Blte%5D=${today}`);
    expect(String(fetchMock.mock.calls[0][0])).toContain('include=taxon');
  });

  it('shows a clear error when Tabulator is not available', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ records: [] })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.textContent).toContain('Tabulator is not available');
  });

  it('shows the stylesheet warning beneath the rendered table content when Tabulator CSS is missing', async () => {
    Array.from(document.head.querySelectorAll('link[rel="stylesheet"]')).forEach((link) => link.remove());
    window.Tabulator = createMockTabulator();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(element.querySelector('.tanvis-vis-status')?.textContent).toContain('Tabulator stylesheet is missing');
    expect(element.firstElementChild?.classList.contains('tanvis-vis-status')).toBe(true);
  });

  it('uses the table adapter groupId to filter requests when no control-block value is present', async () => {
    window.Tabulator = createMockTabulator();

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
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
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
      .toEqual(['2025-01-01', '2025-12-31', 'all regions', 'Diptera']);
  });

  it('filters by configured family and reacts to linked order and family selections', async () => {
    window.Tabulator = createMockTabulator();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-higher-taxa';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonOrder = '';
    controlElement.dataset.visTaxonFamily = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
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
      .toEqual(['2025-01-01', '2025-12-31', 'all regions', 'Lepidoptera']);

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
      .toEqual(['2025-01-01', '2025-12-31', 'all regions', 'Nymphalidae']);

    element.__tanvisControlCleanup?.();
    controlElement.remove();
  });

  it('uses full calendar-year dates from year-range-change events', async () => {
    window.Tabulator = createMockTabulator();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-years';
    controlElement.dataset.visRegion = 'vc-all';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2020-06-15',
      endDate: '2020-09-01',
      control: controlElement.id
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    publishControlEvent(controlElement.id, {
      type: 'year-range-change',
      startYear: 2021,
      endYear: 2023
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    let statsUrls = fetchMock.mock.calls
      .map((call) => new URL(String(call[0])))
      .filter((url) => url.pathname.endsWith('/taxon-stats'));
    expect(statsUrls).toHaveLength(2);
    expect(statsUrls[1].searchParams.get('first_record_date[gte]')).toBe('2021-01-01');
    expect(statsUrls[1].searchParams.get('first_record_date[lte]')).toBe('2023-12-31');
    expect(Array.from(element.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['2021-01-01', '2023-12-31', 'all regions']);

    controlElement.dataset.visRegion = '59';
    publishControlEvent(controlElement.id, {
      type: 'region-change',
      region: 59
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    statsUrls = fetchMock.mock.calls
      .map((call) => new URL(String(call[0])))
      .filter((url) => url.pathname.endsWith('/taxon-stats'));
    expect(statsUrls).toHaveLength(3);
    expect(statsUrls[2].searchParams.get('first_record_date[gte]')).toBe('2021-01-01');
    expect(statsUrls[2].searchParams.get('first_record_date[lte]')).toBe('2023-12-31');
    expect(statsUrls[2].searchParams.get('higher_geography_identifier[eq]')).toBe('59');

    element.__tanvisControlCleanup?.();
    controlElement.remove();
  });

  it('includes the control-block taxon-group filter when a group is selected', async () => {
    window.Tabulator = createMockTabulator();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = 'diptera';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      control: 'vc-control-new-species'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('taxon_group__external_key%5Beq%5D=diptera');
    expect(String(fetchMock.mock.calls[0][0])).toContain('include=taxon');
  });

  it('keeps the table adapter groupId when the control block is at the default all-groups value', async () => {
    window.Tabulator = createMockTabulator();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-all-groups';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      control: 'vc-control-new-species-all-groups',
      groupId: 'diptera'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(String(fetchMock.mock.calls[0][0])).toContain('taxon_group__external_key%5Beq%5D=diptera');
  });

  it('uses the control-block language when present and overrides the table language', async () => {
    window.Tabulator = createMockTabulator();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-language';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonGroupLabelMode = 'vernacular';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      control: 'vc-control-new-species-language',
      language: 'scientific'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.dataset.visTaxonGroupLabelMode).toBe('vernacular');
  });

  it('filters taxon-stats requests by the selected VC through higher_geography_identifier', async () => {
    window.Tabulator = createMockTabulator();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-region';
    controlElement.dataset.visRegion = 'vc-58';
    controlElement.dataset.visTaxonGroup = '';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      control: 'vc-control-new-species-region'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(String(fetchMock.mock.calls[0][0])).toContain('higher_geography_identifier%5Beq%5D=58');
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('geographic_region_identifier%5Beq%5D');
  });

  it('uppercases named regions in taxon-stats requests', async () => {
    window.Tabulator = createMockTabulator();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      region: 'mb'
    });

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());

    expect(String(fetchMock.mock.calls[0][0])).toContain('higher_geography_identifier%5Beq%5D=MB');
  });

  it('re-renders the visible rows on language-change without refetching', async () => {
    const setDataCalls = [];
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {},
        setData(data) {
          setDataCalls.push(data);
        }
      };
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{
          taxon_identifier: '2001',
          taxon__scientific_name: 'Eristalis tenax',
          taxon__vernacular_name: 'Drone Fly',
          taxon_group__title: 'Diptera (Flies)',
          taxon_group__friendly: 'Flies',
          first_record_date: '2025-04-12'
        }],
        meta: { total: 1 }
      })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-name-mode';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonGroupLabelMode = 'scientific';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      control: 'vc-control-new-species-name-mode'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);

    publishControlEvent('vc-control-new-species-name-mode', {
      type: 'language-change',
      labelMode: 'vernacular'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(setDataCalls).toHaveLength(1);
    expect(setDataCalls[0][0].taxonGroup).toBe('Flies');
  });

  it('keeps the active label mode for paged requests', async () => {
    let pageResult = null;
    let capturedOptions = null;
    window.Tabulator = function Tabulator(container, options) {
      capturedOptions = options;
      container.dataset.tabulatorMounted = 'true';
      return {
        on() {},
        setData() {}
      };
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{
          taxon_identifier: '2001',
          taxon__scientific_name: 'Eristalis tenax',
          taxon__vernacular_name: 'Drone Fly',
          taxon_group__title: 'Diptera (Flies)',
          taxon_group__friendly: 'Flies',
          first_record_date: '2025-04-12'
        }],
        meta: { total: 2 }
      })
    });

    const controlElement = document.createElement('div');
    controlElement.id = 'vc-control-new-species-paged';
    controlElement.dataset.visRegion = 'vc-all';
    controlElement.dataset.visTaxonGroup = '';
    controlElement.dataset.visTaxonGroupLabelMode = 'vernacular';
    document.body.appendChild(controlElement);

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      control: 'vc-control-new-species-paged'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const tableContainer = element.querySelector('[data-tanvis-table-container="true"]');
    const tabulatorInstance = tableContainer.__tanvisTable;
    pageResult = await capturedOptions.ajaxRequestFunc('custom_handler', {}, { page: 2, size: 10 });

    expect(pageResult.data[0].taxonGroup).toBe('Flies');
  });

  it('does not seed Tabulator with a local data array when using remote pagination', async () => {
    let setDataCalls = 0;
    window.Tabulator = function Tabulator(container, options) {
      container.dataset.tabulatorMounted = 'true';
      void options.ajaxRequestFunc('custom_handler', {}, { page: 1, size: 10 });
      return {
        on() {},
        setData() {
          setDataCalls += 1;
        },
        options
      };
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{ taxon_identifier: '2001' }],
        meta: { total: 4007 }
      })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(setDataCalls).toBe(0);
  });

  it('initializes Tabulator with a container that is already mounted into the element', async () => {
    let mountedContainer = null;
    window.Tabulator = function Tabulator(container) {
      mountedContainer = container;
      container.dataset.tabulatorMounted = 'true';
      return {
        on() {},
        setData() {}
      };
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderNewSpeciesTable(element, {
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mountedContainer?.parentNode).toBe(element);
  });
});