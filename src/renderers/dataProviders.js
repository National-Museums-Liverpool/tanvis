import { createDataProvidersAdapter } from '../adapters/dataProviders.js';

const dataProvidersAdapter = createDataProvidersAdapter();

export function renderDataProviders(element, config) {
  dataProvidersAdapter.render(element, config);
}
