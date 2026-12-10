import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderSpeciesInfoBlock } from '../../src/renderers/speciesInfoBlock.js';
import { publishControlEvent } from '../../src/controls/controlBus.js';

describe('species info block', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders simple info text from taxon-stats response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [{
          occurrences_count: 123,
          grid_square_count: 45,
          occupied_square_percentage: 42.36,
          taxon__gb_red_list: 'Near Threatened',
          taxon__gb_status: 'NR; None; NS; XX',
          frequency_trend_state: 'Increasing_trend',
          first_record_date: '1999-04-12',
          last_record_date: '2025-06-01',
          geographic_region__higher_geography: null
        }]
      })
    });

    const element = document.createElement('div');
    renderSpeciesInfoBlock(element, {
      type: 'species-info-block',
      taxonId: 'NHMSYS0000000001',
      region: 58
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/v1/taxon-stats');
    expect(url.searchParams.get('taxon_identifier[eq]')).toBe('NHMSYS0000000001');
    expect(url.searchParams.get('higher_geography_identifier[eq]')).toBe('58');
    expect(url.searchParams.get('include')).toBe('taxon');
    expect(url.searchParams.get('limit')).toBe('10000');
    const rows = element.querySelectorAll('tr');
    expect(rows).toHaveLength(10);
    expect(rows[0].children[0]?.textContent).toBe('GB threat status:');
    expect(rows[1].children[0]?.textContent).toBe('GB rarity status:');
    expect(rows[2].children[0]?.textContent).toBe('Regional frequency:');
    expect(rows[3].children[0]?.textContent).toBe('Occurrences:');
    expect(rows[4].children[0]?.textContent).toBe('Tetrads:');
    expect(rows[5].children[0]?.textContent).toBe('Occupied square\npercentage:');
    expect(rows[5].children[0]?.style.whiteSpace).toBe('pre-line');
    expect(rows[6].children[0]?.textContent).toBe('Frequency trend:');
    expect(rows[7].children[0]?.textContent).toBe('First record:');
    expect(rows[8].children[0]?.textContent).toBe('Last record:');
    expect(rows[9].children[0]?.textContent).toBe('Recs per year\n(10 year average):');
    expect(rows[9].children[0]?.style.whiteSpace).toBe('pre-line');
    expect(rows[0].children[0]?.style.textAlign).toBe('right');
    expect(rows[1].children[0]?.style.textAlign).toBe('right');
    expect(rows[2].children[0]?.style.textAlign).toBe('right');
    expect(rows[3].children[0]?.style.textAlign).toBe('right');
    expect(rows[4].children[0]?.style.textAlign).toBe('right');
    expect(rows[5].children[0]?.style.textAlign).toBe('right');
    expect(rows[6].children[0]?.style.textAlign).toBe('right');
    expect(rows[7].children[0]?.style.textAlign).toBe('right');
    expect(rows[8].children[0]?.style.textAlign).toBe('right');
    expect(rows[9].children[0]?.style.textAlign).toBe('right');
    expect(rows[0].children[1]?.textContent).toBe('Near Threatened');
    expect(rows[0].children[1]?.querySelector('em')?.textContent).toBe('Near Threatened');
    expect(rows[0].children[1]?.querySelector('strong em')?.textContent).toBe('Near Threatened');
    expect(rows[1].children[1]?.textContent).toBe('Nationally Rare; Nationally Scarce; XX');
    expect(rows[1].children[1]?.querySelector('strong em')?.textContent).toBe('Nationally Rare; Nationally Scarce; XX');
    expect(rows[2].children[1]?.textContent).toBe('None specified');
    expect(rows[2].children[1]?.querySelector('strong em')?.textContent).toBe('None specified');
    expect(rows[3].children[1]?.textContent).toBe('123 (vc58)');
    expect(rows[4].children[1]?.textContent).toBe('45 (vc58)');
    expect(rows[5].children[1]?.textContent).toBe('42.4% (vc58)');
    expect(rows[6].children[1]?.textContent).toBe('Increasing trend (vc58)');
    expect(rows[7].children[1]?.textContent).toBe('1999-04-12 (vc58)');
    expect(rows[8].children[1]?.textContent).toBe('2025-06-01 (vc58)');
    expect(rows[9].children[1]?.textContent).toBe('12 (vc58)');
  });

  it('does not use higher_geography_identifier filter when region is empty (all regions)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { occurrences_count: 5, grid_square_count: 2, taxon__gb_red_list: 'LC', geographic_region__higher_geography: 58 },
          { occurrences_count: 6, grid_square_count: 3, taxon__gb_red_list: 'LC', geographic_region__higher_geography: 59 },
          { occurrences_count: 7, grid_square_count: 4, taxon__gb_red_list: 'LC', geographic_region__higher_geography: 60 },
          { occurrences_count: 18, grid_square_count: 9, taxon__gb_red_list: 'LC', geographic_region__higher_geography: null }
        ]
      })
    });

    const element = document.createElement('div');
    renderSpeciesInfoBlock(element, {
      type: 'species-info-block',
      taxonId: 'NHMSYS0000000002',
      region: ''
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.searchParams.get('higher_geography_identifier[eq]')).toBeNull();

    const rows = element.querySelectorAll('tr');
    expect(rows[0].children[1]?.textContent).toBe('Least Concern');
    expect(rows[1].children[1]?.textContent).toBe('None specified');
    expect(rows[2].children[1]?.textContent).toBe('None specified');
    expect(rows[3].children[1]?.textContent).toBe('18 (all regions), 5 (vc58), 6 (vc59), 7 (vc60)');
    expect(rows[4].children[1]?.textContent).toBe('9 (all regions), 2 (vc58), 3 (vc59), 4 (vc60)');
    expect(rows[5].children[1]?.textContent).toBe('0.0% (all regions), 0.0% (vc58), 0.0% (vc59), 0.0% (vc60)');
    expect(rows[6].children[1]?.textContent).toBe('None specified (all regions), None specified (vc58), None specified (vc59), None specified (vc60)');
    expect(rows[7].children[1]?.textContent).toBe('None specified (all regions), None specified (vc58), None specified (vc59), None specified (vc60)');
    expect(rows[8].children[1]?.textContent).toBe('None specified (all regions), None specified (vc58), None specified (vc59), None specified (vc60)');
    expect(rows[9].children[1]?.textContent).toBe('2 (all regions), 1 (vc58), 1 (vc59), 1 (vc60)');
  });

  it('uses the selected VC label when a filtered query returns no rows', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });

    const element = document.createElement('div');
    renderSpeciesInfoBlock(element, {
      type: 'species-info-block',
      taxonId: 'NHMSYS0000000003',
      region: 59
    });

    await new Promise((resolve) => setTimeout(resolve, 0));

    const rows = element.querySelectorAll('tr');
    expect(rows[3].children[1]?.textContent).toBe('0 (vc59)');
    expect(rows[4].children[1]?.textContent).toBe('0 (vc59)');
    expect(rows[5].children[1]?.textContent).toBe('0.0% (vc59)');
    expect(rows[0].children[1]?.textContent).toBe('None specified');
    expect(rows[1].children[1]?.textContent).toBe('None specified');
    expect(rows[6].children[1]?.textContent).toBe('None specified (vc59)');
    expect(rows[7].children[1]?.textContent).toBe('None specified (vc59)');
    expect(rows[8].children[1]?.textContent).toBe('None specified (vc59)');
    expect(rows[9].children[1]?.textContent).toBe('0 (vc59)');
  });

  it('updates taxon from taxonIdSource taxon-identified events', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockImplementation(async (url) => {
      if (url.includes('NHMSYS0000000100')) {
        return {
          ok: true,
          json: async () => ({
            data: [{ occurrences_count: 1, grid_square_count: 1, taxon__gb_red_list: 'Least Concern', geographic_region__higher_geography: null }]
          })
        };
      }

      return {
        ok: true,
        json: async () => ({
          data: [{ occurrences_count: 9, grid_square_count: 7, taxon__gb_red_list: 'Vulnerable', geographic_region__higher_geography: null }]
        })
      };
    });

    const source = document.createElement('div');
    source.id = 'species-source';
    document.body.appendChild(source);

    const element = document.createElement('div');
    renderSpeciesInfoBlock(element, {
      type: 'species-info-block',
      taxonId: 'NHMSYS0000000100',
      taxonIdSource: 'species-source',
      region: 58
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    const initialRows = element.querySelectorAll('tr');
    expect(initialRows[3].children[1]?.textContent).toBe('1 (vc58)');

    source.dispatchEvent(new CustomEvent('taxon-identified', {
      detail: { speciesId: 'NHMSYS0000000200' }
    }));

    await new Promise((resolve) => setTimeout(resolve, 0));
    const updatedRows = element.querySelectorAll('tr');
    expect(updatedRows[3].children[1]?.textContent).toBe('9 (vc58)');
    expect(element.dataset.visTaxonid).toBe('NHMSYS0000000200');
  });

  it('updates region filter from linked control region-change events', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ occurrences_count: 3, grid_square_count: 2 }] })
    });

    const element = document.createElement('div');
    renderSpeciesInfoBlock(element, {
      type: 'species-info-block',
      taxonId: 'NHMSYS0000000300',
      region: 58,
      control: 'control-block'
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    let lastUrl = new URL(fetchSpy.mock.calls.at(-1)[0]);
    expect(lastUrl.searchParams.get('higher_geography_identifier[eq]')).toBe('58');

    publishControlEvent('control-block', {
      type: 'region-change',
      region: 59
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    lastUrl = new URL(fetchSpy.mock.calls.at(-1)[0]);
    expect(lastUrl.searchParams.get('higher_geography_identifier[eq]')).toBe('59');
  });
});