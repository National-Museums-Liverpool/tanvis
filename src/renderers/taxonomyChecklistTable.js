import { createTaxonomyChecklistTableAdapter } from '../adapters/taxonomyChecklistTable.js';

const taxonomyChecklistTableAdapter = createTaxonomyChecklistTableAdapter();

export function renderTaxonomyChecklistTable(element, config) {
  taxonomyChecklistTableAdapter.render(element, config);
}
