import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTaxonGroupControls } from '../../src/controls/taxonGroupControls.js';
import { subscribeToControl } from '../../src/controls/controlBus.js';

describe('createTaxonGroupControls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('emits a language-change event when the label mode toggle changes', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const rootElement = document.createElement('div');
    rootElement.id = 'vc-control-taxon-groups';
    document.body.appendChild(rootElement);

    const events = [];
    subscribeToControl('vc-control-taxon-groups', (event) => {
      events.push(event);
    });

    const targetBody = createTaxonGroupControls({
      rootElement,
      apiBase: 'https://example.test/api/v1/',
      labelMode: 'scientific'
    });
    document.body.appendChild(targetBody);

    await Promise.resolve();

    const vernacularInput = document.querySelector('input[value="vernacular"]');
    expect(vernacularInput).not.toBeNull();

    vernacularInput.checked = true;
    vernacularInput.dispatchEvent(new Event('change', { bubbles: true }));

    await Promise.resolve();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual({
      type: 'language-change',
      labelMode: 'vernacular'
    });
  });

  it('excludes groups without friendly labels in both modes and sorts vernacular options', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { title: 'Zebras (Mammalia)', friendly: 'Zebras', external_key: 'zebras' },
          { title: 'Beetles (Coleoptera)', external_key: 'beetles' },
          { title: 'Flies (Diptera)', friendly: 'Flies', external_key: 'flies' },
          { title: 'Bees (Apidae)', friendly: 'Bees', external_key: 'bees' }
        ]
      })
    });

    const rootElement = document.createElement('div');
    rootElement.id = 'sorted-vernacular-groups';
    rootElement.dataset.visGroupid = 'beetles';
    document.body.appendChild(rootElement);

    const events = [];
    subscribeToControl(rootElement.id, (event) => events.push(event));

    const targetBody = createTaxonGroupControls({
      rootElement,
      apiBase: 'https://example.test/api/v1/',
      labelMode: 'scientific'
    });
    document.body.appendChild(targetBody);

    const select = targetBody.querySelector('select');
    await vi.waitFor(() => expect(select.options).toHaveLength(4));
    expect(Array.from(select.options, (option) => option.textContent)).toEqual([
      'All groups',
      'Zebras (Mammalia)',
      'Flies (Diptera)',
      'Bees (Apidae)'
    ]);
    expect(rootElement.dataset.visTaxonGroup).toBe('');

    const vernacularInput = targetBody.querySelector('input[value="vernacular"]');
    vernacularInput.checked = true;
    vernacularInput.dispatchEvent(new Event('change', { bubbles: true }));

    expect(Array.from(select.options, (option) => option.textContent)).toEqual([
      'All groups',
      'Bees',
      'Flies',
      'Zebras'
    ]);
    expect(Array.from(select.options, (option) => option.value)).toEqual([
      '',
      'bees',
      'flies',
      'zebras'
    ]);
    expect(rootElement.dataset.visTaxonGroup).toBe('');
    expect(events).toContainEqual({
      type: 'higher-taxon-change',
      taxonGroup: '',
      taxonOrder: '',
      taxonFamily: '',
      taxonGroupName: ''
    });
  });

  it('automatically selects and publishes the only order and family options', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requestUrl = new URL(url);
      if (requestUrl.pathname.endsWith('/taxon-groups')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              { title: 'Flies', friendly: 'Flies', external_key: 'flies' },
              { title: 'Beetles', friendly: 'Beetles', external_key: 'beetles' }
            ]
          })
        };
      }

      const rank = requestUrl.searchParams.get('taxon_rank__rank[eq]');
      if (rank === 'order') {
        return {
          ok: true,
          json: async () => ({
            data: [{ taxon_identifier: 'order-id', scientific_name: 'Diptera' }]
          })
        };
      }

      if (rank === 'family') {
        return {
          ok: true,
          json: async () => ({
            data: [{ taxon_identifier: 'family-id', scientific_name: 'Syrphidae' }]
          })
        };
      }

      return { ok: true, json: async () => ({ data: [] }) };
    });

    const rootElement = document.createElement('div');
    rootElement.id = 'higher-taxon-control';
    rootElement.dataset.visGroupid = 'flies';
    document.body.appendChild(rootElement);

    const events = [];
    const unsubscribe = subscribeToControl(rootElement.id, (event) => events.push(event));
    const targetBody = createTaxonGroupControls({
      rootElement,
      apiBase: 'https://example.test/api/v1/',
      showOrder: true,
      showFamily: true,
      showLabelMode: false
    });
    document.body.appendChild(targetBody);

    const groupSelect = targetBody.querySelector('label select');
    const orderSelect = targetBody.querySelector('[data-tanvis-controls="order"] select');
    const familySelect = targetBody.querySelector('[data-tanvis-controls="family"] select');
    await vi.waitFor(() => {
      expect(groupSelect.options).toHaveLength(3);
      expect(orderSelect.options).toHaveLength(2);
      expect(familySelect.options).toHaveLength(2);
      expect(orderSelect.value).toBe('order-id');
      expect(familySelect.value).toBe('family-id');
    });
    expect(rootElement.dataset.visTaxonOrder).toBe('Diptera');
    expect(rootElement.dataset.visTaxonFamily).toBe('Syrphidae');
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0]).toEqual({
      type: 'higher-taxon-change',
      taxonGroup: 'flies',
      taxonOrder: 'Diptera',
      taxonFamily: 'Syrphidae',
      taxonGroupName: 'Flies'
    });

    const eventCount = events.length;
    groupSelect.value = 'beetles';
    groupSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(events).toHaveLength(eventCount);

    await vi.waitFor(() => {
      expect(orderSelect.value).toBe('order-id');
      expect(familySelect.value).toBe('family-id');
      expect(events).toHaveLength(eventCount + 1);
    });
    expect(events.at(-1)).toEqual({
      type: 'higher-taxon-change',
      taxonGroup: 'beetles',
      taxonOrder: 'Diptera',
      taxonFamily: 'Syrphidae',
      taxonGroupName: 'Beetles'
    });

    unsubscribe();
  });
});
