// Makes initialization idempotent so calling init() repeatedly 
// does not keep re-registering the same renderers.

import { registerRenderer } from './registry.js';
import { renderControlBlock, renderSpeciesIdentifier, renderDataProviders, renderNewSpeciesTable, renderIncreasingSpeciesTable, renderSpeciesAbsentTable, renderTaxonomyChecklistTable, renderRecordsTable, renderSpeciesMap, renderGridStatsMap, renderTemporalYearChart, renderTemporalPhenologyChart, renderSpeciesNameBlock, renderSpeciesRemarksBlock, renderSpeciesInfoBlock, renderSpeciesTaxonomyBlock, renderSpeciesImage, renderHelpBlock, renderGeneralInfoBlock } from '../renderers/index.js';

let defaultsRegistered = false;

export function registerDefaults() {
  if (defaultsRegistered) {
    return;
  }

  registerRenderer('control-block', renderControlBlock);
  registerRenderer('species-identifier', renderSpeciesIdentifier);
  registerRenderer('data-providers', renderDataProviders);
  registerRenderer('new-species-table', renderNewSpeciesTable);
  registerRenderer('increasing-species-table', renderIncreasingSpeciesTable);
  registerRenderer('species-absent-table', renderSpeciesAbsentTable);
  registerRenderer('taxonomy-checklist-table', renderTaxonomyChecklistTable);
  registerRenderer('records-table', renderRecordsTable);
  registerRenderer('species-map', renderSpeciesMap);
  registerRenderer('grid-stats-map', renderGridStatsMap);
  registerRenderer('temporal-year-chart', renderTemporalYearChart);
  registerRenderer('temporal-phenology-chart', renderTemporalPhenologyChart);
  registerRenderer('species-name-block', renderSpeciesNameBlock);
  registerRenderer('species-remarks-block', renderSpeciesRemarksBlock);
  registerRenderer('species-info-block', renderSpeciesInfoBlock);
  registerRenderer('species-taxonomy-block', renderSpeciesTaxonomyBlock);
  registerRenderer('species-image', renderSpeciesImage);
  registerRenderer('help-block', renderHelpBlock);
  registerRenderer('general-info-block', renderGeneralInfoBlock);
  defaultsRegistered = true;
}
