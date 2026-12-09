import { createApiError, normalizeErrorMessage, parseJsonSafe } from '../utils/apiError.js';
import { createVisStatusReporter } from '../utils/visStatus.js';
import { logApiRequest } from '../utils/apiRequest.js';

const SPECIES_SEARCH_DEBOUNCE_MS = 300;
const SPECIES_SEARCH_LIMIT = 100;

export function createSpeciesSearchControls({ rootElement, apiBase, body, loadToken }) {
  if (!body) {
    return null;
  }

  const panel = document.createElement('div');
  panel.className = 'tanvis-controls-field tanvis-controls-gap-top';
  panel.dataset.tanvisControls = 'species-selector';

  const searchMode = rootElement?.dataset?.visTaxonGroupLabelMode === 'vernacular' ? 'vernacular' : 'scientific';
  const label = document.createElement('label');
  label.className = 'tanvis-controls-label';

  const input = document.createElement('input');
  input.className = 'tanvis-controls-text-input tanvis-species-search-input';
  input.type = 'text';
  input.placeholder = getSearchPlaceholder(searchMode);
  input.autocomplete = 'off';

  const results = document.createElement('div');
  results.className = 'tanvis-species-search-results';

  const status = createVisStatusReporter(panel);
  const searchState = {
    query: '',
    searchMode,
    activeRequestToken: 0,
    taxonFilter: getTaxonSearchFilter(rootElement)
  };

  label.appendChild(input);
  panel.appendChild(label);
  panel.appendChild(results);
  body.appendChild(panel);

  let debounceTimer = null;

  input.addEventListener('input', () => {
    const nextQuery = input.value.trim();
    searchState.query = nextQuery;
    status.clear();

    if (!nextQuery) {
      clearResults();
      searchState.activeRequestToken += 1;
      return;
    }

    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(() => {
      queueSearch(nextQuery);
    }, SPECIES_SEARCH_DEBOUNCE_MS);
  });

  const syncSearchModeFromRoot = () => {
    const nextMode = rootElement?.dataset?.visTaxonGroupLabelMode === 'vernacular' ? 'vernacular' : 'scientific';
    const nextTaxonFilter = getTaxonSearchFilter(rootElement);
    const searchModeChanged = searchState.searchMode !== nextMode;
    const taxonFilterChanged = !areTaxonFiltersEqual(searchState.taxonFilter, nextTaxonFilter);

    if (searchModeChanged) {
      searchState.searchMode = nextMode;
      input.placeholder = getSearchPlaceholder(nextMode);
    }

    searchState.taxonFilter = nextTaxonFilter;
    if ((searchModeChanged || taxonFilterChanged) && searchState.query.trim()) {
      queueSearch(searchState.query);
    }
  };

  if (rootElement) {
    rootElement.addEventListener('change', syncSearchModeFromRoot);
  }

  function queueSearch(query) {
    const currentRequestToken = ++searchState.activeRequestToken;
    const searchField = searchState.searchMode === 'vernacular'
      ? 'taxon__vernacular_name'
      : 'taxon__scientific_name';
    const taxonFilter = getTaxonSearchFilter(rootElement);

    fetchSuggestedTaxa({
      apiBase,
      query,
      searchField,
      sortField: searchState.searchMode === 'vernacular' ? 'taxon__vernacular_name' : 'taxon__scientific_name',
      taxonFilter
    }).then((taxa) => {
      if (!isCurrentLoad() || searchState.activeRequestToken !== currentRequestToken) {
        return;
      }

      renderResults(taxa);
    }).catch((error) => {
      if (!isCurrentLoad() || searchState.activeRequestToken !== currentRequestToken) {
        return;
      }

      status.showError(normalizeErrorMessage(error, 'Unable to search species'));
      clearResults();
    });
  }

  function renderResults(taxa) {
    clearResults();

    if (!Array.isArray(taxa) || taxa.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'tanvis-species-search-empty';
      emptyState.textContent = '';
      results.appendChild(emptyState);
      return;
    }

    const list = document.createElement('ul');
    list.className = 'tanvis-species-search-list';

    taxa.slice(0, SPECIES_SEARCH_LIMIT).forEach((taxon) => {
      const item = document.createElement('li');
      item.className = 'tanvis-species-search-item';

      const option = document.createElement('div');
      option.className = 'tanvis-species-search-result';
      option.innerHTML = formatTaxonLabel(taxon);
      option.tabIndex = 0;
      option.role = 'button';
      option.addEventListener('click', () => {
        const speciesId = taxon.taxon_identifier || taxon.identifier || taxon.id || '';
        if (!speciesId) {
          return;
        }

        input.value = '';
        searchState.query = '';
        clearResults();
        searchState.activeRequestToken += 1;
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        status.clear();

        const event = new CustomEvent('taxon-identified', {
          detail: { speciesId },
          bubbles: true,
          cancelable: true
        });

        rootElement?.dispatchEvent?.(event);
      });
      option.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          option.click();
        }
      });

      item.appendChild(option);
      list.appendChild(item);
    });

    results.appendChild(list);
  }

  function clearResults() {
    results.innerHTML = '';
  }

  function formatTaxonLabel(taxon) {
    const scientificName = taxon.taxon__scientific_name || taxon.scientific_name || taxon.scientificName || '';
    const vernacularName = taxon.taxon__vernacular_name || taxon.vernacular_name || taxon.vernacularName || '';
    if (searchState.searchMode === 'vernacular' && vernacularName) {
      return `${vernacularName}${scientificName ? ` <em>(${escapeHtml(scientificName)})</em>` : ''}`;
    }

    if (scientificName) {
      return `<em>${escapeHtml(scientificName)}</em>`;
    }

    return escapeHtml(vernacularName || taxon.taxon_identifier || taxon.identifier || taxon.id || 'Unknown species');
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function getSearchPlaceholder(mode) {
    return mode === 'vernacular'
      ? 'Type vernacular name...'
      : 'Type scientific name...';
  }

  function isCurrentLoad() {
    if (!rootElement) {
      return true;
    }

    return rootElement.__tanvisControlBlockLoadToken === loadToken;
  }

  return panel;
}

async function fetchSuggestedTaxa({ apiBase, query, searchField, sortField, taxonFilter }) {
  if (!query) {
    return [];
  }

  const resourceUrl = resolveResourceUrl(apiBase, 'taxon-stats');
  const url = new URL(resourceUrl.toString());
  url.searchParams.set(`${searchField}[contains]`, query);
  url.searchParams.set('sort', sortField);
  url.searchParams.set('include', taxonFilter.include);
  url.searchParams.set('occurrences_count[gte]', '1');
  url.searchParams.set('higher_geography_identifier[eq]', 'null');
  if (taxonFilter.field) {
    url.searchParams.set(taxonFilter.field, taxonFilter.value);
  }
  url.searchParams.set('limit', String(SPECIES_SEARCH_LIMIT));

  const payload = await fetchJson(url.toString(), 'Failed to search taxon stats');
  return getListData(payload);
}

function resolveResourceUrl(apiBase, resourceName) {
  const baseUrl = new URL(apiBase, window.location.origin);
  const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
  baseUrl.pathname = `${pathname}${resourceName}`;
  baseUrl.search = '';
  baseUrl.hash = '';
  return baseUrl;
}

function getTaxonSearchFilter(rootElement) {
  const familyName = rootElement?.dataset?.visTaxonFamily || '';
  if (familyName) {
    return {
      field: 'family__scientific_name',
      value: familyName,
      include: 'taxon,parent-taxa'
    };
  }

  const orderName = rootElement?.dataset?.visTaxonOrder || '';
  if (orderName) {
    return {
      field: 'order__scientific_name',
      value: orderName,
      include: 'taxon,parent-taxa'
    };
  }

  const taxonGroupExternalKey = rootElement?.dataset?.visTaxonGroup || '';
  if (taxonGroupExternalKey) {
    return {
      field: 'taxon_group__external_key[eq]',
      value: taxonGroupExternalKey,
      include: 'taxon,taxon-group'
    };
  }

  return {
    field: '',
    value: '',
    include: 'taxon'
  };
}

function areTaxonFiltersEqual(left, right) {
  return left.field === right.field
    && left.value === right.value
    && left.include === right.include;
}

async function fetchJson(url, defaultErrorMessage) {
  logApiRequest(url, { method: 'GET' });

  let response;
  try {
    response = await fetch(url);
  } catch (cause) {
    throw createApiError({ defaultMessage: defaultErrorMessage, cause });
  }

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    throw createApiError({ response, payload, defaultMessage: defaultErrorMessage });
  }

  return payload || {};
}

function getListData(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  if (Array.isArray(payload?.records)) {
    return payload.records;
  }

  return [];
}
