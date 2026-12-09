import { createControlsPanel } from './panel.js';
import { publishControlEvent } from './controlBus.js';
import { createApiError, normalizeErrorMessage, parseJsonSafe } from '../utils/apiError.js';
import { createVisStatusReporter } from '../utils/visStatus.js';
import { logApiRequest } from '../../src/utils/apiRequest.js';
import { parseTaxonGroupDisplayNames } from '../utils/taxonGroupLabels.js';
import { createLanguageControls } from './languageControls.js';

export function createTaxonGroupControls({
  rootElement,
  apiBase,
  selectedValue = '',
  labelMode = 'scientific',
  loadToken,
  body,
  showSelector = true,
  showOrder = false,
  showFamily = false,
  showLabelMode = true
}) {
  const initialGroupIdFromDataset = rootElement?.dataset?.visGroupid || '';
  const initialSelectedValue = selectedValue || initialGroupIdFromDataset || rootElement?.dataset?.visTaxonGroup || '';
  const initialLabelMode = rootElement?.dataset?.visTaxonGroupLabelMode || rootElement?.dataset?.visLanguage || labelMode || 'scientific';

  const targetBody = body || createControlsPanel({
    label: 'Taxon groups',
    ariaLabel: 'Toggle taxon group controls'
  }).body;

  if (body) {
    body.dataset.tanvisControls = 'taxon-groups';
  }

  const state = {
    groups: [],
    selectedValue: initialSelectedValue,
    labelMode: initialLabelMode,
    selectedOrderScientificName: '',
    selectedFamilyScientificName: ''
  };

  syncRootDataset();

  let selectField = null;
  let select = null;
  let orderControls = null;
  let familyControls = null;

  if (showSelector) {
    selectField = document.createElement('label');
    selectField.className = 'tanvis-controls-field tanvis-controls-gap-top';

    select = document.createElement('select');
    select.className = 'tanvis-controls-select';
    select.disabled = true;
    select.value = state.selectedValue;

    select.addEventListener('change', () => {
      state.selectedValue = select.value;
      state.selectedOrderScientificName = '';
      state.selectedFamilyScientificName = '';
      syncRootDataset();
      publishTaxonGroupChange();
      orderControls?.clearSelection();
      familyControls?.clearSelection();
      orderControls?.reload();
      familyControls?.reload();
    });

    selectField.appendChild(select);
    targetBody.appendChild(selectField);
  }

  if (showOrder) {
    orderControls = createTaxonRankControls({
      rootElement,
      apiBase,
      body: targetBody,
      loadToken,
      state,
      rank: 'order',
      allLabel: 'All orders',
      onSelectionChange: (scientificName) => {
        state.selectedOrderScientificName = scientificName;
        state.selectedFamilyScientificName = '';
        syncRootDataset();
        familyControls?.clearSelection();
        familyControls?.reload();
      }
    });
  }

  if (showFamily) {
    familyControls = createTaxonRankControls({
      rootElement,
      apiBase,
      body: targetBody,
      loadToken,
      state,
      rank: 'family',
      allLabel: 'All families',
      getOrderScientificName: () => state.selectedOrderScientificName,
      onSelectionChange: (scientificName) => {
        state.selectedFamilyScientificName = scientificName;
        syncRootDataset();
      }
    });
  }

  const status = select ? createVisStatusReporter(targetBody) : null;
  status?.showInfo('Loading taxon groups...');

  if (showLabelMode) {
    createLanguageControls({
      rootElement,
      body: targetBody,
      state,
      onChange: (value) => {
        state.labelMode = value;
        syncRootDataset();
        renderOptions();
        publishLanguageChange();
      }
    });
  }

  renderOptions();

  if (select) {
    fetchTaxonGroups(apiBase)
      .then((groups) => {
        if (!isCurrentLoad()) {
          return;
        }

        state.groups = groups;
        status.clear();
        select.disabled = false;
        renderOptions();
      })
      .catch((error) => {
        if (!isCurrentLoad()) {
          return;
        }

        const groupChanged = state.selectedValue !== '';
        state.groups = [];
        state.selectedValue = '';
        status.showError(`${normalizeErrorMessage(error, 'Unable to load taxon groups')}. Showing All groups only.`);
        select.disabled = false;
        renderOptions();
        if (groupChanged) {
          state.selectedOrderScientificName = '';
          state.selectedFamilyScientificName = '';
          syncRootDataset();
          orderControls?.clearSelection();
          familyControls?.clearSelection();
          orderControls?.reload();
          familyControls?.reload();
        }
      });
  }

  return targetBody;

  function renderOptions() {
    if (!select) {
      syncRootDataset();
      return;
    }

    const previousSelectedValue = state.selectedValue;
    const currentSelectedValue = state.selectedValue;
    select.innerHTML = '';

    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = 'All groups';
    select.appendChild(allOption);

    const visibleGroups = state.labelMode === 'vernacular'
      ? state.groups.filter((group) => typeof group?.friendly === 'string' && group.friendly.trim())
      : state.groups;
    const groupOptions = visibleGroups.map((group) => {
      const parsedNames = parseTaxonGroupDisplayNames(group);
      const displayName = state.labelMode === 'vernacular'
        ? (parsedNames.vernacularName || parsedNames.scientificName || group.external_key)
        : (parsedNames.scientificName || parsedNames.vernacularName || group.external_key);

      return { group, displayName };
    });

    if (state.labelMode === 'vernacular') {
      groupOptions.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));
    }

    for (const { group, displayName } of groupOptions) {
      const option = document.createElement('option');
      option.value = group.external_key;
      option.textContent = displayName;
      select.appendChild(option);
    }

    if (state.groups.length > 0 && !visibleGroups.some((group) => group.external_key === currentSelectedValue)) {
      state.selectedValue = '';
      select.value = '';
    } else {
      select.value = currentSelectedValue;
    }

    syncRootDataset();
    if (previousSelectedValue !== state.selectedValue) {
      state.selectedOrderScientificName = '';
      state.selectedFamilyScientificName = '';
      syncRootDataset();
      orderControls?.clearSelection();
      familyControls?.clearSelection();
      orderControls?.reload();
      familyControls?.reload();
      publishTaxonGroupChange();
    }
  }

  function syncRootDataset() {
    if (!rootElement?.dataset) {
      return;
    }

    rootElement.dataset.visTaxonGroup = state.selectedValue;
    rootElement.dataset.visTaxonGroupLabelMode = state.labelMode;
    rootElement.dataset.visLanguage = state.labelMode;
    rootElement.dataset.visTaxonGroupNameMode = state.labelMode;
    rootElement.dataset.visTaxonOrder = state.selectedOrderScientificName;
    rootElement.dataset.visTaxonFamily = state.selectedFamilyScientificName;
  }

  function publishTaxonGroupChange() {
    if (!rootElement?.id) {
      return;
    }

    publishControlEvent(rootElement.id, {
      type: 'taxon-group-change',
      taxonGroup: state.selectedValue
    });
  }

  function publishLanguageChange() {
    if (!rootElement?.id) {
      return;
    }

    publishControlEvent(rootElement.id, {
      type: 'language-change',
      labelMode: state.labelMode
    });
  }

  function isCurrentLoad() {
    if (!rootElement) {
      return true;
    }

    return rootElement.__tanvisControlBlockLoadToken === loadToken;
  }
}

function createTaxonRankControls({
  rootElement,
  apiBase,
  body,
  loadToken,
  state,
  rank,
  allLabel,
  onSelectionChange,
  getOrderScientificName
}) {
  const pluralRank = rank === 'family' ? 'families' : `${rank}s`;
  const displayRank = rank.charAt(0).toUpperCase() + rank.slice(1);
  const field = document.createElement('div');
  field.className = 'tanvis-controls-field tanvis-controls-gap-top';
  field.dataset.tanvisControls = rank;

  const select = document.createElement('select');
  select.className = 'tanvis-controls-select';
  select.setAttribute('aria-label', displayRank);
  if (rootElement?.id) {
    select.id = `${rootElement.id}-${rank}`;
  }
  select.disabled = true;
  field.appendChild(select);
  body.appendChild(field);
  select.addEventListener('change', () => {
    const selectedScientificName = select.value
      ? normalizeScientificName(select.selectedOptions[0]?.textContent)
      : '';
    onSelectionChange?.(selectedScientificName);
  });

  const status = createVisStatusReporter(field);
  let taxa = [];
  let requestToken = 0;

  const renderOptions = () => {
    const selectedValue = select.value;
    select.replaceChildren();

    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = allLabel;
    select.appendChild(allOption);

    for (const taxon of taxa) {
      const scientificName = normalizeScientificName(taxon?.scientific_name);
      if (!scientificName) {
        continue;
      }

      const option = document.createElement('option');
      option.value = String(taxon?.taxon_identifier || taxon?.identifier || taxon?.id || scientificName);
      option.textContent = scientificName;
      select.appendChild(option);
    }

    select.value = selectedValue;
    if (selectedValue && !select.value) {
      onSelectionChange?.('');
    }
  };

  const reload = () => {
    const currentRequestToken = ++requestToken;
    taxa = [];
    select.disabled = true;
    renderOptions();
    status.showInfo(`Loading ${pluralRank}...`);

    fetchTaxaByRank(
      apiBase,
      state.selectedValue,
      rank,
      pluralRank,
      getOrderScientificName?.() || ''
    )
      .then((nextTaxa) => {
        if (!isCurrentLoad() || requestToken !== currentRequestToken) {
          return;
        }

        taxa = nextTaxa;
        status.clear();
        select.disabled = false;
        renderOptions();
      })
      .catch((error) => {
        if (!isCurrentLoad() || requestToken !== currentRequestToken) {
          return;
        }

        taxa = [];
        status.showError(`${normalizeErrorMessage(error, `Unable to load ${pluralRank}`)}. Showing ${allLabel} only.`);
        select.disabled = false;
        renderOptions();
      });
  };

  const isCurrentLoad = () => !rootElement
    || rootElement.__tanvisControlBlockLoadToken === loadToken;

  renderOptions();
  reload();

  return {
    reload,
    clearSelection: () => {
      select.value = '';
    }
  };
}

function normalizeScientificName(value) {
  return typeof value === 'string' ? value.trim() : '';
}

async function fetchTaxonGroups(apiBase) {
  const resourceUrl = resolveResourceUrl(apiBase, 'taxon-groups');
  const payload = await fetchJson(resourceUrl.toString(), 'Failed to load taxon groups');
  return getListData(payload);
}

async function fetchTaxaByRank(apiBase, groupId, rank, pluralRank, orderScientificName = '') {
  const resourceUrl = resolveResourceUrl(apiBase, 'taxa');
  const include = rank === 'family' && orderScientificName
    ? 'parent-taxa,taxon-rank'
    : groupId
      ? 'taxon-group,taxon-rank'
      : 'taxon-rank';
  resourceUrl.searchParams.set('include', include);
  resourceUrl.searchParams.set('taxon_rank__rank[eq]', rank);
  if (groupId && !(rank === 'family' && orderScientificName)) {
    resourceUrl.searchParams.set('taxon_group__external_key[eq]', groupId);
  }
  if (rank === 'family' && orderScientificName) {
    resourceUrl.searchParams.set('order__scientific_name', orderScientificName);
  }

  const payload = await fetchJson(resourceUrl.toString(), `Failed to load ${pluralRank}`);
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