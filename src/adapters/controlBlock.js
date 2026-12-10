import { clearElement } from '../utils/dom.js';
import { createControlsPanel } from '../controls/panel.js';
import { createRegionControls, normalizeRegionContractValue } from '../controls/regionControls.js';
import { createTaxonGroupControls } from '../controls/taxonGroupControls.js';
import { createSpeciesSearchControls } from '../controls/speciesSearchControls.js';
import { createYearRangeControls } from '../controls/yearRangeControls.js';
import { publishControlEvent } from '../controls/controlBus.js';
import { resolveApiBase } from '../config/apiBase.js';

const CONTROL_ELEMENT_TOKENS = new Set([
  'region',
  'groups',
  'order',
  'family',
  'language',
  'species',
  'start-year',
  'end-year'
]);

export function createControlBlockAdapter() {
  return {
    name: 'control-block',
    render(element, config) {

      const loadToken = (element.__tanvisControlBlockLoadToken || 0) + 1;
      element.__tanvisControlBlockLoadToken = loadToken;

      clearElement(element);

      const visibleControls = parseVisibleControls(config.controlElements ?? element?.dataset?.visControlElements);

      const { panel, body } = createControlsPanel({
        label: 'Data options',
        ariaLabel: 'Toggle data controls',
        expanded: config.showDataOptsExpanded === true,
        showToggle: config.showDataOptsToggle !== false
      });
      panel.dataset.tanvisControls = 'data-options';
      element.appendChild(panel);

      if (visibleControls.has('region')) {
        createRegionControls({
          element,
          selectedValue: config.region,
          regions: config.regions,
          body,
          onRegionChange: (value) => {
            publishControlEvent(element.id, {
              type: 'region-change',
              region: normalizeRegionContractValue(value)
            });
          }
        });
      }

      if (visibleControls.has('start-year') || visibleControls.has('end-year')) {
        createYearRangeControls({
          rootElement: element,
          body,
          showStartYear: visibleControls.has('start-year'),
          showEndYear: visibleControls.has('end-year')
        });
      }

      if (visibleControls.has('groups') || visibleControls.has('order') || visibleControls.has('family') || visibleControls.has('language')) {
        createTaxonGroupControls({
          rootElement: element,
          apiBase: resolveApiBase(),
          selectedValue: config.groupId || '',
          labelMode: config.language || 'scientific',
          body,
          loadToken,
          showSelector: visibleControls.has('groups'),
          showOrder: visibleControls.has('order'),
          showFamily: visibleControls.has('family'),
          showLabelMode: visibleControls.has('language')
        });
      }

      if (visibleControls.has('species')) {
        createSpeciesSearchControls({
          rootElement: element,
          apiBase: resolveApiBase(),
          body,
          loadToken
        });
      }

      if (visibleControls.has('region')) {
        publishControlEvent(element.id, {
          type: 'region-change',
          region: normalizeRegionContractValue(element.dataset.visRegion)
        });
      }
    }
  };
}

function parseVisibleControls(value) {
  if (typeof value !== 'string') {
    return new Set(['region', 'groups', 'order', 'family', 'language', 'species']);
  }

  const controls = value.split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => CONTROL_ELEMENT_TOKENS.has(token));

  return new Set(controls.length > 0 ? controls : ['region', 'groups', 'order', 'family', 'language', 'species']);
}
