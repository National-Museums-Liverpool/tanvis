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
    expect(url.searchParams.get('include')).toBe('taxon');
    expect(url.searchParams.get('occurrences_count[gte]')).toBe('1');
    expect(url.searchParams.get('higher_geography_identifier[eq]')).toBe('null');
    expect(url.searchParams.get('limit')).toBe('10');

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
          json: async () => ({ data: [{ title: 'Bees', external_key: 'bees' }, { title: 'Flies', external_key: 'diptera' }] })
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

  it('restricts taxa search results to the selected taxon group', async () => {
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
    expect(String(requestUrl)).toContain('taxon__vernacular_name%5Bcontains%5D=honey');
  });
});
