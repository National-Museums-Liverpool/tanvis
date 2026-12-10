import { afterEach, describe, expect, it, vi } from 'vitest';
import { createControlBlockAdapter } from '../../src/adapters/controlBlock.js';
import { getLatestControlEvent } from '../../src/controls/controlBus.js';

describe('control block species selector', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('publishes normalized region values when the region selector changes', () => {
    const element = document.createElement('div');
    element.id = 'vc-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    expect(getLatestControlEvent('vc-control')?.region).toBe(58);

    const area59Input = element.querySelector('input[value="59"]');
    expect(area59Input).not.toBeNull();
    area59Input.checked = true;
    area59Input.dispatchEvent(new Event('change', { bubbles: true }));

    expect(getLatestControlEvent('vc-control')?.region).toBe(59);
  });

  it('searches taxa by scientific name and dispatches the selected species id', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.includes('/taxon-stats')) {
        return {
          ok: true,
          json: async () => ({ data: [{ taxon_identifier: 'ABC123', taxon__scientific_name: 'Apis mellifera', taxon__vernacular_name: 'Honey bee' }] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58',
      source: 'https://example.test/api/'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const searchInput = element.querySelector('input.tanvis-species-search-input');
    expect(searchInput).not.toBeNull();

    searchInput.value = 'bee';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const requestUrl = fetchMock.mock.calls.at(-1)?.[0];
    const url = new URL(requestUrl);
    expect(url.pathname).toBe('/api/v1/taxon-stats');
    expect(url.searchParams.get('taxon__scientific_name[contains]')).toBe('bee');
    expect(url.searchParams.get('sort')).toBe('taxon__scientific_name');
    expect(url.searchParams.get('include')).toBe('taxon');
    expect(url.searchParams.get('occurrences_count[gte]')).toBe('1');
    expect(url.searchParams.get('higher_geography_identifier[eq]')).toBe('null');
    expect(url.searchParams.get('limit')).toBe('100');

    let selectedSpeciesId = null;
    element.addEventListener('taxon-identified', (event) => {
      selectedSpeciesId = event.detail?.speciesId || null;
    });

    const resultOption = element.querySelector('.tanvis-species-search-result');
    expect(resultOption).not.toBeNull();
    resultOption.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(selectedSpeciesId).toBe('ABC123');
  });

  it('initialises the groups selector from the control-block groupId when provided', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              { title: 'Bees', friendly: 'Bees', external_key: 'bees' },
              { title: 'Flies', friendly: 'Flies', external_key: 'diptera' }
            ]
          })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control-group-id';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58',
      groupId: 'diptera'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const select = element.querySelector('select.tanvis-controls-select');
    expect(select?.value).toBe('diptera');
    expect(element.dataset.visTaxonGroup).toBe('diptera');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('initialises the label-mode toggle from the control-block language when provided', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control-language';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58',
      language: 'vernacular'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.dataset.visLanguage).toBe('vernacular');
    expect(element.dataset.visTaxonGroupLabelMode).toBe('vernacular');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('excludes groups without friendly names in scientific and vernacular modes', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (request) => {
      const requestUrl = typeof request === 'string' ? request : String(request);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              { title: 'Coleoptera', friendly: 'Beetles', external_key: 'coleoptera' },
              { title: 'Oligochaeta', external_key: 'oligochaeta' }
            ]
          })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control-group-friendly';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, { region: 'vc-58' });
    await vi.waitFor(() => {
      expect(element.querySelector('[data-tanvis-controls="taxon-groups"] select')?.options.length).toBe(2);
    });

    const groupSelect = element.querySelector('[data-tanvis-controls="taxon-groups"] select');
    expect([...groupSelect.options].map((option) => option.value)).toEqual(['', 'coleoptera']);

    const vernacularInput = element.querySelector('input[type="radio"][value="vernacular"]');
    vernacularInput.checked = true;
    vernacularInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect([...groupSelect.options].map((option) => option.value)).toEqual(['', 'coleoptera']);
  });

  it('loads order and family options by rank, filters them by group, and keeps scientific labels', async () => {
    const familyRequests = [];
    const orderRequests = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (request) => {
      const requestUrl = new URL(typeof request === 'string' ? request : String(request));

      if (requestUrl.pathname.endsWith('/taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', friendly: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.pathname.endsWith('/taxa')) {
        const rank = requestUrl.searchParams.get('taxon_rank__rank[eq]');
        if (rank === 'order') {
          orderRequests.push(requestUrl);
        } else {
          familyRequests.push(requestUrl);
        }
        return {
          ok: true,
          json: async () => ({
            data: [{
              taxon_identifier: rank === 'order' ? 'ORDER001' : 'FAMILY001',
              scientific_name: rank === 'order' ? 'Coleoptera' : 'Apidae',
              vernacular_name: rank === 'order' ? 'Beetles' : ''
            }]
          })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control-family';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    const orderSelect = element.querySelector('[data-tanvis-controls="order"] select');
    const familySelect = element.querySelector('[data-tanvis-controls="family"] select');
    const groupSelect = element.querySelector('[data-tanvis-controls="taxon-groups"] select');
    const controlBody = orderSelect.parentElement.parentElement;
    const bodyChildren = Array.from(controlBody.children);
    await vi.waitFor(() => {
      expect(orderSelect.options).toHaveLength(2);
      expect(familySelect.options).toHaveLength(2);
      expect(orderSelect.value).toBe('ORDER001');
      expect(familySelect.value).toBe('FAMILY001');
    });
    expect(bodyChildren.indexOf(groupSelect.parentElement)).toBeLessThan(bodyChildren.indexOf(orderSelect.parentElement));
    expect(bodyChildren.indexOf(orderSelect.parentElement)).toBeLessThan(bodyChildren.indexOf(familySelect.parentElement));
    expect(orderSelect.getAttribute('aria-label')).toBe('Order');
    expect(orderSelect.options[1].textContent).toBe('Coleoptera');
    expect(orderRequests).toHaveLength(1);
    expect(orderRequests[0].searchParams.get('include')).toBe('taxon-rank');
    expect(orderRequests[0].searchParams.get('taxon_rank__rank[eq]')).toBe('order');
    expect(orderRequests[0].searchParams.get('taxon_group__external_key[eq]')).toBeNull();
    expect(familySelect.parentElement.querySelector('label')).toBeNull();
    expect(familySelect.getAttribute('aria-label')).toBe('Family');
    expect(familyRequests).toHaveLength(2);
    expect(familyRequests[0].searchParams.get('include')).toBe('taxon-rank');
    expect(familyRequests[0].searchParams.get('taxon_rank__rank[eq]')).toBe('family');
    expect(familyRequests[0].searchParams.get('taxon_group__external_key[eq]')).toBeNull();
    expect(familyRequests[1].searchParams.get('include')).toBe('parent-taxa,taxon-rank');
    expect(familyRequests[1].searchParams.get('order__scientific_name')).toBe('Coleoptera');
    expect(familySelect.options[1].textContent).toBe('Apidae');
    expect(orderSelect.options[1].textContent).toBe('Coleoptera');
    expect(getLatestControlEvent('vc-control-family')).toMatchObject({
      taxonGroup: '',
      taxonOrder: 'Coleoptera',
      taxonFamily: 'Apidae'
    });

    const vernacularInput = Array.from(element.querySelectorAll('input[type="radio"]'))
      .find((input) => input.value === 'vernacular');
    vernacularInput.checked = true;
    vernacularInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect(orderSelect.options[1].textContent).toBe('Coleoptera');
    expect(familySelect.options[1].textContent).toBe('Apidae');
    expect(orderRequests).toHaveLength(1);
    expect(familyRequests).toHaveLength(2);

    await vi.waitFor(() => expect(groupSelect.options).toHaveLength(2));
    groupSelect.value = 'bees';
    groupSelect.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => expect(orderRequests).toHaveLength(2));
    await vi.waitFor(() => expect(familyRequests).toHaveLength(4));
    expect(orderRequests[1].searchParams.get('include')).toBe('taxon-group,taxon-rank');
    expect(orderRequests[1].searchParams.get('taxon_rank__rank[eq]')).toBe('order');
    expect(orderRequests[1].searchParams.get('taxon_group__external_key[eq]')).toBe('bees');
    expect(familyRequests[2].searchParams.get('include')).toBe('taxon-group,taxon-rank');
    expect(familyRequests[2].searchParams.get('taxon_rank__rank[eq]')).toBe('family');
    expect(familyRequests[2].searchParams.get('taxon_group__external_key[eq]')).toBe('bees');
    expect(familyRequests[3].searchParams.get('include')).toBe('parent-taxa,taxon-rank');
    expect(familyRequests[3].searchParams.get('taxon_rank__rank[eq]')).toBe('family');
    expect(familyRequests[3].searchParams.get('order__scientific_name')).toBe('Coleoptera');
    expect(familyRequests[3].searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(getLatestControlEvent('vc-control-family')).toMatchObject({
      taxonGroup: 'bees',
      taxonOrder: 'Coleoptera',
      taxonFamily: 'Apidae'
    });
  });

  it('restricts taxa search results to the selected taxon group', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', friendly: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.includes('/taxon-stats')) {
        return {
          ok: true,
          json: async () => ({ data: [{ taxon_identifier: 'ABC123', taxon__scientific_name: 'Apis mellifera', taxon__vernacular_name: 'Honey bee' }] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control';
    element.dataset.visTaxonGroup = 'bees';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const searchInput = element.querySelector('input.tanvis-species-search-input');
    searchInput.value = 'bee';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const requestUrl = fetchMock.mock.calls.at(-1)?.[0];
    const url = new URL(requestUrl);
    expect(url.searchParams.get('include')).toBe('taxon,taxon-group');
    expect(url.searchParams.get('taxon_group__external_key[eq]')).toBe('bees');
    expect(url.searchParams.get('taxon__scientific_name[contains]')).toBe('bee');
  });

  it('filters species search by family, then order, then taxon group', async () => {
    const taxonStatsRequests = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (request) => {
      const requestUrl = new URL(typeof request === 'string' ? request : String(request));

      if (requestUrl.pathname.endsWith('/taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', friendly: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.pathname.endsWith('/taxa')) {
        const rank = requestUrl.searchParams.get('taxon_rank__rank[eq]');
        return {
          ok: true,
          json: async () => ({
            data: rank === 'order'
              ? [
                { taxon_identifier: 'ORDER001', scientific_name: 'Coleoptera' },
                { taxon_identifier: 'ORDER002', scientific_name: 'Diptera' }
              ]
              : [
                { taxon_identifier: 'FAMILY001', scientific_name: 'Apidae' },
                { taxon_identifier: 'FAMILY002', scientific_name: 'Vespidae' }
              ]
          })
        };
      }

      if (requestUrl.pathname.endsWith('/taxon-stats')) {
        taxonStatsRequests.push(requestUrl);
        return {
          ok: true,
          json: async () => ({ data: [] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control-search-filters';
    element.dataset.visTaxonGroup = 'bees';
    document.body.appendChild(element);

    createControlBlockAdapter().render(element, { region: 'vc-58' });

    const orderSelect = element.querySelector('[data-tanvis-controls="order"] select');
    const familySelect = element.querySelector('[data-tanvis-controls="family"] select');
    const searchInput = element.querySelector('input.tanvis-species-search-input');

    await vi.waitFor(() => expect(orderSelect.options).toHaveLength(3));
    await vi.waitFor(() => expect(familySelect.options).toHaveLength(3));
    searchInput.value = 'bee';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 350));

    expect(taxonStatsRequests).toHaveLength(1);
    expect(taxonStatsRequests[0].searchParams.get('include')).toBe('taxon,taxon-group');
    expect(taxonStatsRequests[0].searchParams.get('taxon_group__external_key[eq]')).toBe('bees');

    orderSelect.value = 'ORDER001';
    orderSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(taxonStatsRequests).toHaveLength(2));
    expect(taxonStatsRequests[1].searchParams.get('include')).toBe('taxon,parent-taxa');
    expect(taxonStatsRequests[1].searchParams.get('order__scientific_name')).toBe('Coleoptera');
    expect(taxonStatsRequests[1].searchParams.has('taxon_group__external_key[eq]')).toBe(false);

    await vi.waitFor(() => expect(familySelect.disabled).toBe(false));
    familySelect.value = 'FAMILY001';
    familySelect.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(taxonStatsRequests).toHaveLength(3));
    expect(taxonStatsRequests[2].searchParams.get('include')).toBe('taxon,parent-taxa');
    expect(taxonStatsRequests[2].searchParams.get('family__scientific_name')).toBe('Apidae');
    expect(taxonStatsRequests[2].searchParams.has('order__scientific_name')).toBe(false);
    expect(taxonStatsRequests[2].searchParams.has('taxon_group__external_key[eq]')).toBe(false);
  });

  it('keeps the existing results visible while a newer query is pending', async () => {
    let resolveSecondRequest;
    const secondRequestPromise = new Promise((resolve) => {
      resolveSecondRequest = resolve;
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.includes('/taxon-stats')) {
        if (requestUrl.includes('taxon__scientific_name%5Bcontains%5D=bee')) {
          return {
            ok: true,
            json: async () => ({ data: [{ taxon_identifier: 'ABC123', taxon__scientific_name: 'Apis mellifera', taxon__vernacular_name: 'Honey bee' }] })
          };
        }

        if (requestUrl.includes('taxon__scientific_name%5Bcontains%5D=wasp')) {
          return {
            ok: true,
            json: async () => secondRequestPromise
          };
        }
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const searchInput = element.querySelector('input.tanvis-species-search-input');
    expect(searchInput).not.toBeNull();

    searchInput.value = 'bee';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const initialResult = element.querySelector('.tanvis-species-search-result');
    expect(initialResult?.textContent).toContain('Apis mellifera');

    searchInput.value = 'wasp';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    const visibleResults = element.querySelectorAll('.tanvis-species-search-result');
    expect(visibleResults.length).toBeGreaterThan(0);
    expect(visibleResults[0].textContent).toContain('Apis mellifera');

    resolveSecondRequest({
      data: [{ taxon_identifier: 'XYZ999', taxon__scientific_name: 'Vespula germanica', taxon__vernacular_name: 'German wasp' }]
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 350));

    const updatedResult = element.querySelector('.tanvis-species-search-result');
    expect(updatedResult?.textContent).toContain('Vespula germanica');
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain('taxon__scientific_name%5Bcontains%5D=wasp');
  });

  it('does not request taxa again when the search is cleared', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.includes('/taxon-stats')) {
        return {
          ok: true,
          json: async () => ({ data: [{ taxon_identifier: 'ABC123', taxon__scientific_name: 'Apis mellifera', taxon__vernacular_name: 'Honey bee' }] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const searchInput = element.querySelector('input.tanvis-species-search-input');
    expect(searchInput).not.toBeNull();

    searchInput.value = 'bee';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const taxonStatsRequestsBeforeClear = fetchMock.mock.calls.filter(([requestUrl]) => String(requestUrl).includes('/taxon-stats')).length;
    expect(taxonStatsRequestsBeforeClear).toBe(1);

    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const taxonStatsRequestsAfterClear = fetchMock.mock.calls.filter(([requestUrl]) => String(requestUrl).includes('/taxon-stats')).length;
    expect(taxonStatsRequestsAfterClear).toBe(1);
    expect(element.querySelector('.tanvis-species-search-result')).toBeNull();
  });

  it('clears the input and results after a species is selected', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.includes('/taxon-stats')) {
        return {
          ok: true,
          json: async () => ({ data: [{ taxon_identifier: 'ABC123', taxon__scientific_name: 'Apis mellifera', taxon__vernacular_name: 'Honey bee' }] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const searchInput = element.querySelector('input.tanvis-species-search-input');
    expect(searchInput).not.toBeNull();

    searchInput.value = 'bee';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const resultOption = element.querySelector('.tanvis-species-search-result');
    expect(resultOption).not.toBeNull();

    resultOption.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(searchInput.value).toBe('');
    expect(element.querySelector('.tanvis-species-search-result')).toBeNull();
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain('taxon__scientific_name%5Bcontains%5D=bee');
  });

  it('shows only the requested control sections when data-vis-control-elements is set', async () => {
    const element = document.createElement('div');
    element.id = 'vc-control';
    element.dataset.visControlElements = 'region';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.querySelector('input[type="radio"][value="58"]')).not.toBeNull();
    expect(element.querySelector('select.tanvis-controls-select')).toBeNull();
    expect(element.querySelector('input[type="radio"][value="scientific"]')).toBeNull();
    expect(element.querySelector('input.tanvis-species-search-input')).toBeNull();
    expect(element.querySelector('[data-tanvis-controls="set-year-range"]')).toBeNull();
  });

  it('renders configured year inputs with defaults and publishes a numeric range on Set', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const currentYear = new Date().getFullYear();
    const element = document.createElement('div');
    element.id = 'year-range-control';
    document.body.appendChild(element);

    createControlBlockAdapter().render(element, {
      controlElements: 'start-year end-year'
    });

    const startInput = element.querySelector('[data-tanvis-controls="start-year"] input');
    const endInput = element.querySelector('[data-tanvis-controls="end-year"] input');
    const setButton = element.querySelector('[data-tanvis-controls="set-year-range"]');

    expect(startInput).not.toBeNull();
    expect(endInput).not.toBeNull();
    expect(startInput.value).toBe('2000');
    expect(endInput.value).toBe(String(currentYear));
    for (const input of [startInput, endInput]) {
      expect(input.type).toBe('number');
      expect(input.min).toBe('1600');
      expect(input.max).toBe(String(currentYear));
      expect(input.step).toBe('1');
    }
    expect(setButton.textContent).toBe('Set start & end years');
    expect(startInput.getAttribute('aria-label')).toBe('Start year');
    expect(endInput.getAttribute('aria-label')).toBe('End year');
    expect(getLatestControlEvent('year-range-control')).toBeUndefined();

    startInput.value = '1995';
    endInput.value = String(currentYear - 1);
    setButton.click();

    expect(getLatestControlEvent('year-range-control')).toEqual({
      type: 'year-range-change',
      startYear: 1995,
      endYear: currentYear - 1
    });
    expect(logSpy).toHaveBeenCalledWith({
      startYear: 1995,
      endYear: currentYear - 1
    });
  });

  it.each(['start-year', 'end-year'])('shows the matching Set label and publishes the default for the omitted %s control', (token) => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const currentYear = new Date().getFullYear();
    const controlId = `year-only-${token}`;
    const element = document.createElement('div');
    element.id = controlId;
    document.body.appendChild(element);

    createControlBlockAdapter().render(element, {
      controlElements: token
    });

    const visibleInput = element.querySelector(`[data-tanvis-controls="${token}"] input`);
    const omittedToken = token === 'start-year' ? 'end-year' : 'start-year';
    const setButton = element.querySelector('[data-tanvis-controls="set-year-range"]');

    expect(visibleInput).not.toBeNull();
    expect(visibleInput.value).toBe(token === 'start-year' ? '2000' : String(currentYear));
    expect(element.querySelector(`[data-tanvis-controls="${omittedToken}"]`)).toBeNull();
    expect(setButton.textContent).toBe(token === 'start-year' ? 'Set start year' : 'Set end year');
    expect(visibleInput.getAttribute('aria-label')).toBe(token === 'start-year' ? 'Start year' : 'End year');
    expect(element.querySelector(`[data-tanvis-controls="${token}"]`).textContent).toBe('');
    visibleInput.value = token === 'start-year' ? '1990' : String(currentYear - 1);
    setButton.click();

    expect(getLatestControlEvent(controlId)).toEqual({
      type: 'year-range-change',
      startYear: token === 'start-year' ? 1990 : 2000,
      endYear: token === 'start-year' ? currentYear : currentYear - 1
    });
  });

  it('offers configured regions with uppercase named-region labels and MBB for MB', () => {
    const element = document.createElement('div');
    element.id = 'custom-region-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'gmlrc',
      regions: 'vc-59 vc-58 vc-60 vc-all gmlrc lern mb record',
      controlElements: 'region'
    });

    const inputs = Array.from(element.querySelectorAll('input[type="radio"]'));
    expect(inputs.map((input) => input.value)).toEqual(['59', '58', '60', '', 'GMLRC', 'LERN', 'MB', 'RECORD']);
    expect(inputs.map((input) => input.parentElement.textContent)).toEqual([
      'vc59',
      'vc58',
      'vc60',
      'all',
      'GMLRC',
      'LERN',
      'MBB',
      'RECORD'
    ]);
    expect(element.dataset.visRegion).toBe('GMLRC');

    const recordInput = inputs.find((input) => input.value === 'RECORD');
    recordInput.checked = true;
    recordInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect(element.dataset.visRegion).toBe('RECORD');
    expect(getLatestControlEvent('custom-region-control')?.region).toBe('RECORD');
  });

  it('hides only the language toggle buttons when data-vis-control-elements omits language', async () => {
    const element = document.createElement('div');
    element.id = 'vc-control';
    element.dataset.visControlElements = 'region groups species';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.querySelector('select.tanvis-controls-select')).not.toBeNull();
    expect(element.querySelector('input[type="radio"][value="scientific"]')).toBeNull();
    expect(element.querySelector('input[type="radio"][value="vernacular"]')).toBeNull();
  });

  it('hides only the groups selector when data-vis-control-elements omits groups', async () => {
    const element = document.createElement('div');
    element.id = 'vc-control';
    element.dataset.visControlElements = 'region language species';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(element.querySelector('select.tanvis-controls-select')).toBeNull();
    expect(element.querySelector('input[type="radio"][value="scientific"]')).not.toBeNull();
    expect(element.querySelector('input[type="radio"][value="vernacular"]')).not.toBeNull();
  });

  it('switches to the vernacular filter when the label mode is vernacular', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = typeof url === 'string' ? url : String(url);

      if (requestUrl.includes('taxon-groups')) {
        return {
          ok: true,
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }] })
        };
      }

      if (requestUrl.includes('/taxon-stats')) {
        return {
          ok: true,
          json: async () => ({ data: [{ taxon_identifier: 'XYZ999', taxon__scientific_name: 'Apis mellifera', taxon__vernacular_name: 'Honey bee' }] })
        };
      }

      return {
        ok: true,
        json: async () => ({ data: [] })
      };
    });

    const element = document.createElement('div');
    element.id = 'vc-control';
    document.body.appendChild(element);

    const adapter = createControlBlockAdapter();
    adapter.render(element, {
      region: 'vc-58'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const vernacularInput = Array.from(element.querySelectorAll('input[type="radio"]')).find((input) => input.value === 'vernacular');
    expect(vernacularInput).not.toBeNull();
    vernacularInput.checked = true;
    vernacularInput.dispatchEvent(new Event('change', { bubbles: true }));

    const searchInput = element.querySelector('input.tanvis-species-search-input');
    searchInput.value = 'honey';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));

    await new Promise((resolve) => setTimeout(resolve, 350));

    const requestUrl = fetchMock.mock.calls.at(-1)?.[0];
    const url = new URL(requestUrl);
    expect(url.searchParams.get('taxon__vernacular_name[contains]')).toBe('honey');
    expect(url.searchParams.get('sort')).toBe('taxon__vernacular_name');
  });
});
