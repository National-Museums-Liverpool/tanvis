import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderDataProviders } from '../../src/renderers/dataProviders.js';
import { getRenderer } from '../../src/core/registry.js';
import { registerDefaults } from '../../src/core/registerDefaults.js';

describe('renderDataProviders', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('registers the data-providers renderer by default', () => {
    registerDefaults();

    expect(getRenderer('data-providers')).toBeTypeOf('function');
  });

  it('renders existing provider names and updates when the linked map emits an event', () => {
    const speciesMap = document.createElement('div');
    speciesMap.id = 'species-map';
    speciesMap.dataset.visType = 'species-map';
    speciesMap.__tanvisSpeciesMapDataProviders = ['Zulu', 'Alpha', 'Alpha'];
    document.body.appendChild(speciesMap);

    const element = document.createElement('div');
    document.body.appendChild(element);
    renderDataProviders(element, {
      type: 'data-providers',
      providerSource: 'species-map',
      fontSize: '18px',
      providerStyle: 'bullet'
    });

    const list = element.querySelector('[data-tanvis-data-providers="list"]');
    expect(element.querySelector('[data-tanvis-data-providers="label"]').textContent).toBe('Data providers:');
    expect(list.previousElementSibling).toBe(element.querySelector('[data-tanvis-data-providers="label"]'));
    expect(Array.from(list.children, (item) => item.textContent)).toEqual(['Alpha', 'Zulu']);
    expect(list.parentElement.style.fontSize).toBe('18px');

    speciesMap.dispatchEvent(new CustomEvent('data-providers-updated', {
      detail: { dataProviders: ['Bee Data', 'Archive', 'Bee Data'] }
    }));

    const updatedList = element.querySelector('[data-tanvis-data-providers="list"]');
    expect(Array.from(updatedList.children, (item) => item.textContent)).toEqual(['Archive', 'Bee Data']);
  });

  it('renders provider names as a comma-separated list when requested', () => {
    const speciesMap = document.createElement('div');
    speciesMap.id = 'species-map';
    speciesMap.dataset.visType = 'species-map';
    speciesMap.__tanvisSpeciesMapDataProviders = ['Alpha', 'Beta'];
    document.body.appendChild(speciesMap);

    const element = document.createElement('div');
    document.body.appendChild(element);
    renderDataProviders(element, {
      providerSource: 'species-map',
      providerStyle: 'comma'
    });

    expect(element.querySelector('[data-tanvis-data-providers="comma"]').textContent).toBe('Alpha, Beta');
    expect(element.textContent).toBe('Data providers: Alpha, Beta');
  });

  it('shows the label when no providers are available', () => {
    const speciesMap = document.createElement('div');
    speciesMap.id = 'species-map';
    speciesMap.dataset.visType = 'species-map';
    document.body.appendChild(speciesMap);

    const element = document.createElement('div');
    document.body.appendChild(element);
    renderDataProviders(element, {
      providerSource: 'species-map'
    });

    expect(element.textContent).toBe('Data providers: No data providers available.');
  });

  it('reports an error when the provider source is not a species map', () => {
    const otherVisualization = document.createElement('div');
    otherVisualization.id = 'other-visualization';
    otherVisualization.dataset.visType = 'grid-stats-map';
    document.body.appendChild(otherVisualization);

    const element = document.createElement('div');
    document.body.appendChild(element);
    renderDataProviders(element, {
      type: 'data-providers',
      providerSource: 'other-visualization'
    });

    expect(element.textContent).toContain('must reference a species-map visualisation');
  });
});
