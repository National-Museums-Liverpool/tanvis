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

  it('sorts vernacular group options and hides groups without friendly labels', async () => {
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
    await vi.waitFor(() => expect(select.options).toHaveLength(5));
    expect(Array.from(select.options, (option) => option.textContent)).toEqual([
      'All groups',
      'Zebras (Mammalia)',
      'Coleoptera',
      'Flies (Diptera)',
      'Bees (Apidae)'
    ]);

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
      type: 'taxon-group-change',
      taxonGroup: ''
    });
  });
});
