import { clearElement } from '../utils/dom.js';
import { createVisStatusReporter } from '../utils/visStatus.js';

const DATA_PROVIDERS_UPDATED_EVENT = 'data-providers-updated';

export function createDataProvidersAdapter() {
  return {
    name: 'data-providers',
    render(element, config) {
      clearProviderSourceSubscription(element);

      const status = createVisStatusReporter(element);
      const content = ensureContentStructure(element);
      content.replaceChildren();

      const providerSourceId = normalizeValue(config?.providerSource)
        || normalizeValue(element?.dataset?.visProviderSource);
      if (!providerSourceId) {
        status.showError('Set data-vis-provider-source to the id of a species map.');
        return;
      }

      if (typeof document === 'undefined') {
        status.showError('Cannot find the species map source outside a document.');
        return;
      }

      const providerSource = document.getElementById(providerSourceId);
      if (!providerSource) {
        status.showError(`Species map source "${providerSourceId}" was not found.`);
        return;
      }

      if (providerSource.dataset.visType !== 'species-map') {
        status.showError(`Provider source "${providerSourceId}" must reference a species-map visualisation.`);
        return;
      }

      const fontSize = normalizeValue(config?.fontSize);
      const providerStyle = config?.providerStyle === 'bullet' ? 'bullet' : 'comma';
      const onDataProvidersUpdated = (event) => {
        const eventProviders = event?.detail?.dataProviders;
        const dataProviders = Array.isArray(eventProviders)
          ? eventProviders
          : providerSource.__tanvisSpeciesMapDataProviders;
        renderDataProviders(content, dataProviders, fontSize, providerStyle);
      };

      providerSource.addEventListener(DATA_PROVIDERS_UPDATED_EVENT, onDataProvidersUpdated);
      element.__tanvisDataProvidersSourceCleanup = () => {
        providerSource.removeEventListener(DATA_PROVIDERS_UPDATED_EVENT, onDataProvidersUpdated);
      };

      status.clear();
      renderDataProviders(content, providerSource.__tanvisSpeciesMapDataProviders, fontSize, providerStyle);
    }
  };
}

function renderDataProviders(content, providers, fontSize, providerStyle) {
  const doc = content.ownerDocument;
  content.style.fontSize = fontSize;

  const label = doc.createElement('span');
  label.dataset.tanvisDataProviders = 'label';
  label.textContent = 'Data providers:';

  const dataProviders = normalizeProviders(providers);
  if (dataProviders.length === 0) {
    const emptyState = doc.createElement('span');
    emptyState.dataset.tanvisDataProviders = 'empty';
    emptyState.textContent = 'No data providers available.';
    content.replaceChildren(label, doc.createTextNode(' '), emptyState);
    return;
  }

  if (providerStyle === 'bullet') {
    const list = doc.createElement('ul');
    list.dataset.tanvisDataProviders = 'list';

    for (const provider of dataProviders) {
      const item = doc.createElement('li');
      item.textContent = provider;
      list.appendChild(item);
    }

    content.replaceChildren(label, list);
    return;
  }

  const commaList = doc.createElement('span');
  commaList.dataset.tanvisDataProviders = 'comma';
  commaList.textContent = dataProviders.join(', ');
  content.replaceChildren(label, doc.createTextNode(' '), commaList);
}

function normalizeProviders(providers) {
  if (!Array.isArray(providers)) {
    return [];
  }

  return [...new Set(
    providers
      .filter((provider) => typeof provider === 'string')
      .map((provider) => provider.trim())
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));
}

function ensureContentStructure(element) {
  if (element.__tanvisDataProvidersContent?.isConnected) {
    return element.__tanvisDataProvidersContent;
  }

  clearElement(element);

  const doc = element?.ownerDocument || document;
  const content = doc.createElement('div');
  content.dataset.tanvisDataProviders = 'content';
  element.appendChild(content);
  element.__tanvisDataProvidersContent = content;
  return content;
}

function clearProviderSourceSubscription(element) {
  const cleanup = element?.__tanvisDataProvidersSourceCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }

  delete element.__tanvisDataProvidersSourceCleanup;
}

function normalizeValue(value) {
  return typeof value === 'string' ? value.trim() : '';
}
