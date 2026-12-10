import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderTaxonomyChecklistTable } from '../../src/renderers/taxonomyChecklistTable.js';
import { publishControlEvent } from '../../src/controls/controlBus.js';
import { getVisAttributeSchema } from '../../src/config/visAttributeSchema.js';
import { parseOptions } from '../../src/config/parseOptions.js';

describe('renderTaxonomyChecklistTable', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.Tabulator;
  });

  it('lets an all-groups control override a configured taxon group', () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const element = document.createElement('div');
    const control = document.createElement('div');
    control.id = 'taxonomy-control';
    control.dataset.visTaxonGroup = '';
    document.body.appendChild(control);

    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      groupId: 'direct-group',
      control: control.id
    });

    expect(fetchMock).not.toHaveBeenCalled();
    const placeholder = element.querySelector('[data-tanvis-taxonomy-checklist-table="placeholder"]');
    expect(placeholder?.textContent).toBe('No taxon group, order or family specified.');
    expect(element.querySelector('.is-error')).toBeNull();

    control.remove();
    element.__tanvisControlCleanup?.();
  });

  it('uses data-vis-groupid when no linked control is configured', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });
    window.Tabulator = function Tabulator() {};

    const element = document.createElement('div');
    element.setAttribute('data-vis-type', 'taxonomy-checklist-table');
    element.setAttribute('data-vis-groupid', 'configured-group');
    renderTaxonomyChecklistTable(element, parseOptions(element));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(new URL(String(globalThis.fetch.mock.calls[0][0])).searchParams.get('taxon_group__external_key[eq]'))
      .toBe('configured-group');
    expect(element.querySelector('.tanvis-table-download-button')).toBeNull();

  });

  it('uses the family name before order name and group ID', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });
    window.Tabulator = function Tabulator() {};

    const element = document.createElement('div');
    element.setAttribute('data-vis-type', 'taxonomy-checklist-table');
    element.setAttribute('data-vis-groupid', 'configured-group');
    element.setAttribute('data-vis-order-name', 'Lepidoptera');
    element.setAttribute('data-vis-family-name', 'Nymphalidae');
    renderTaxonomyChecklistTable(element, parseOptions(element));
    await new Promise((resolve) => setTimeout(resolve, 0));

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.searchParams.get('family__scientific_name[eq]')).toBe('Nymphalidae');
    expect(requestUrl.searchParams.has('order__scientific_name[eq]')).toBe(false);
    expect(requestUrl.searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(requestUrl.searchParams.get('include')).toBe('taxon,taxon-rank,parent-taxa');
    expect(requestUrl.searchParams.get('limit')).toBe('5000');
  });

  it('uses the order name instead of the group ID when no family name is specified', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });
    window.Tabulator = function Tabulator() {};

    const element = document.createElement('div');
    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      groupId: 'configured-group',
      orderName: 'Lepidoptera'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.searchParams.get('order__scientific_name[eq]')).toBe('Lepidoptera');
    expect(requestUrl.searchParams.has('family__scientific_name[eq]')).toBe(false);
    expect(requestUrl.searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(requestUrl.searchParams.get('include')).toBe('taxon,taxon-rank,parent-taxa');
    expect(requestUrl.searchParams.get('limit')).toBe('5000');
  });

  it('titles family and order checklists with the species count and region', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{}, {}] })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [{}, {}] })
      });
    window.Tabulator = function Tabulator() {};

    const familyElement = document.createElement('div');
    renderTaxonomyChecklistTable(familyElement, {
      type: 'taxonomy-checklist-table',
      familyName: 'Nymphalidae',
      region: 'vc-58'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(familyElement.querySelector('.tanvis-table-header-text')?.textContent)
      .toBe('Checklist of 2 species belonging to the family Nymphalidae which have been recorded in vc58');
    expect(Array.from(familyElement.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['Nymphalidae', 'vc58']);

    const orderElement = document.createElement('div');
    renderTaxonomyChecklistTable(orderElement, {
      type: 'taxonomy-checklist-table',
      orderName: 'Lepidoptera',
      region: 'gmlrc'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(orderElement.querySelector('.tanvis-table-header-text')?.textContent)
      .toBe('Checklist of 2 species belonging to the order Lepidoptera which have been recorded in GMLRC');
    expect(Array.from(orderElement.querySelectorAll('.tanvis-table-header-text em'), (node) => node.textContent))
      .toEqual(['Lepidoptera', 'GMLRC']);
  });

  it('uses the linked control group label in the checklist title', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{}] })
    });
    const download = vi.fn();
    window.Tabulator = function Tabulator() {
      this.download = download;
    };

    const control = document.createElement('div');
    control.id = 'taxonomy-control-label';
    control.dataset.visTaxonGroup = 'group-id';
    control.dataset.visTaxonGroupName = 'Bees (Apidae)';
    control.dataset.visTaxonGroupLabelMode = 'scientific';
    document.body.appendChild(control);

    const element = document.createElement('div');
    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      groupId: 'direct-group',
      control: control.id,
      region: 'vc-58',
      downloadButton: true
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const summary = element.querySelector('.tanvis-table-header-text');
    expect(summary?.textContent)
      .toBe('Checklist of 1 species belonging to the group Bees (Apidae) which have been recorded in vc58');
    expect(Array.from(summary.querySelectorAll('em'), (node) => node.textContent))
      .toEqual(['Bees (Apidae)', 'vc58']);

    control.dataset.visTaxonGroupName = 'Apidae';
    publishControlEvent(control.id, {
      type: 'higher-taxon-change',
      taxonGroup: 'group-id',
      taxonOrder: '',
      taxonFamily: '',
      taxonGroupName: 'Apidae'
    });
    expect(summary?.textContent)
      .toBe('Checklist of 1 species belonging to the group Apidae which have been recorded in vc58');
    expect(Array.from(summary.querySelectorAll('em'), (node) => node.textContent))
      .toEqual(['Apidae', 'vc58']);
    element.querySelector('.tanvis-table-download-button').click();
    expect(download).toHaveBeenCalledWith(
      'csv',
      'taxonomy-checklist-vc58-group-Apidae.csv'
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    element.__tanvisControlCleanup?.();
    control.remove();
  });

  it('downloads the checklist as CSV with a filename based on the selected region and family', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{}] })
    });
    const download = vi.fn();
    window.Tabulator = function Tabulator() {
      this.download = download;
    };

    const element = document.createElement('div');
    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      familyName: 'Nymphalidae',
      region: 'vc-58',
      downloadButton: true
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const button = element.querySelector('.tanvis-table-download-button');
    expect(button?.textContent).toBe('Download');
    expect(element.lastElementChild).toBe(button);

    button.click();
    expect(download).toHaveBeenCalledWith(
      'csv',
      'taxonomy-checklist-vc58-family-Nymphalidae.csv'
    );
  });

  it('fetches all selected taxa once and uses the configured fields with local paging', async () => {
    const rows = [
      {
        order__scientific_name: 'Order C',
        superfamily__scientific_name: 'Superfamily C',
        family__scientific_name: 'Family C',
        taxon__scientific_name: 'Species B',
        taxon__scientific_name_authorship: 'Author',
        taxon__vernacular_name: 'Common species',
        taxon__gb_red_list: 'NT',
        taxon__gb_status: 'NR; None; NS; XX',
        taxon__rarity_category: '5',
        occurrences_count: 2,
        grid_square_count: 1,
        occupied_square_percentage: 42.36,
        frequency_trend_state: 'Increasing_trend',
        first_record_date: '2020-01-01',
        last_record_date: '2025-01-01',
        mean_occurrences_per_year: 2.34,
        taxon__scientific_name_identifier: 'TVK',
        taxon_identifier: 'taxon-1'
      },
      {
        order__scientific_name: 'Order A',
        family__scientific_name: 'Family B',
        taxon__scientific_name: 'Species A',
        taxon_identifier: 'taxon-2'
      },
      {
        order__scientific_name: 'Order A',
        family__scientific_name: 'Family A',
        taxon__scientific_name: 'Species C',
        taxon_identifier: 'taxon-3'
      },
      {
        order__scientific_name: 'Order A',
        family__scientific_name: 'Family A',
        taxon__scientific_name: 'Species A',
        taxon_identifier: 'taxon-4'
      }
    ];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: rows })
    });
    const tabulatorCalls = [];
    window.Tabulator = function Tabulator(container, options) {
      tabulatorCalls.push({ container, options });
    };

    const element = document.createElement('div');
    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      groupId: 'direct-group',
      tableResponsive: 'collapse'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(requestUrl.pathname).toContain('/taxon-stats');
    expect(requestUrl.searchParams.get('include')).toBe('taxon,taxon-rank,parent-taxa,taxon-group');
    expect(requestUrl.searchParams.get('occurrences_count[gte]')).toBe('1');
    expect(requestUrl.searchParams.get('taxon_rank[eq]')).toBe('species');
    expect(requestUrl.searchParams.get('higher_geography_identifier[eq]')).toBe('null');
    expect(requestUrl.searchParams.get('taxon_group__external_key[eq]')).toBe('direct-group');
    expect(requestUrl.searchParams.get('limit')).toBe('5000');
    expect(requestUrl.searchParams.has('offset')).toBe(false);

    expect(tabulatorCalls).toHaveLength(1);
    const columns = tabulatorCalls[0].options.columns;
    expect(columns.map(({ title, field }) => [title, field])).toEqual([
      ['Order', 'order__scientific_name'],
      ['Superfamily', 'superfamily__scientific_name'],
      ['Family', 'family__scientific_name'],
      ['Species', 'taxon__scientific_name'],
      ['Authority', 'taxon__scientific_name_authorship'],
      ['Vernacular', 'taxon__vernacular_name'],
      ['GB threat status', 'taxon__gb_red_list'],
      ['GB rarity status', 'taxon__gb_status'],
      ['Regional frequency', 'taxon__rarity_category'],
      ['Occurrences', 'occurrences_count'],
      ['Tetrads', 'grid_square_count'],
      ['Occupied square percentage', 'occupied_square_percentage'],
      ['Frequency trend', 'frequency_trend_state'],
      ['First record date', 'first_record_date'],
      ['Last record date', 'last_record_date'],
      ['Recs per year (all years)', 'mean_occurrences_per_year'],
      ['TVK', 'taxon__scientific_name_identifier'],
      ['Taxon ID', 'taxon_identifier']
    ]);
    expect(columns.every((column) => column.headerSort === false)).toBe(true);
    const format = (title, value) => columns.find((column) => column.title === title)
      .formatter({ getValue: () => value });
    expect(format('GB threat status', 'NT')).toBe('Near Threatened');
    expect(format('GB rarity status', 'NR; None; NS; XX')).toBe('Nationally Rare; Nationally Scarce; XX');
    expect(format('GB threat status', null)).toBe('None specified');
    expect(format('GB rarity status', null)).toBe('None specified');
    expect(format('Regional frequency', '5')).toBe('Common');
    expect(format('Occupied square percentage', 42.36)).toBe('42.4%');
    expect(format('Frequency trend', 'Increasing_trend')).toBe('Increasing trend');
    expect(format('Recs per year (all years)', 2.34)).toBe('2.3');
    expect(tabulatorCalls[0].options.pagination).toBe(true);
    expect(tabulatorCalls[0].options.paginationMode).toBe('local');
    expect(tabulatorCalls[0].options.paginationSize).toBe(50);
    expect(tabulatorCalls[0].options.data.map((row) => row.taxon_identifier)).toEqual([
      'taxon-4',
      'taxon-3',
      'taxon-2',
      'taxon-1'
    ]);
    expect(tabulatorCalls[0].options.responsiveLayout).toBe('collapse');
  });

  it('omits the Superfamily column when no result has a value for it', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { order__scientific_name: 'Order A', superfamily__scientific_name: null },
          { order__scientific_name: 'Order B', superfamily__scientific_name: '  ' }
        ]
      })
    });
    const tabulatorCalls = [];
    window.Tabulator = function Tabulator(container, options) {
      tabulatorCalls.push({ container, options });
    };

    const element = document.createElement('div');
    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      groupId: 'direct-group'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const columns = tabulatorCalls[0].options.columns;
    expect(columns.some((column) => column.field === 'superfamily__scientific_name')).toBe(false);
    expect(columns.every((column) => column.headerSort === false)).toBe(true);
  });

  it('uses the shared page-size attribute with a checklist-specific default of 50', () => {
    const checklistPageSize = getVisAttributeSchema('taxonomy-checklist-table').rules
      .find((rule) => rule.key === 'pageSize');
    const speciesTablePageSize = getVisAttributeSchema('new-species-table').rules
      .find((rule) => rule.key === 'pageSize');

    expect(checklistPageSize).toMatchObject({
      datasetName: 'visPageSize',
      defaultValue: 50
    });
    expect(speciesTablePageSize?.defaultValue).toBe(15);
  });

  it('uses linked control values over direct values and reloads when they change', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] })
    });
    window.Tabulator = function Tabulator() {};

    const control = document.createElement('div');
    control.id = 'taxonomy-control';
    control.dataset.visTaxonGroup = 'control-group';
    control.dataset.visRegion = 'vc-59';
    document.body.appendChild(control);

    const element = document.createElement('div');
    renderTaxonomyChecklistTable(element, {
      type: 'taxonomy-checklist-table',
      groupId: 'direct-group',
      region: 'vc-58',
      control: control.id
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const initialUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(initialUrl.searchParams.get('taxon_group__external_key[eq]')).toBe('control-group');
    expect(initialUrl.searchParams.get('higher_geography_identifier[eq]')).toBe('59');

    control.dataset.visTaxonGroup = 'updated-group';
    publishControlEvent(control.id, {
      type: 'higher-taxon-change',
      taxonGroup: 'updated-group',
      taxonOrder: 'Order from control event',
      taxonFamily: ''
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const orderUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(orderUrl.searchParams.get('order__scientific_name[eq]')).toBe('Order from control event');
    expect(orderUrl.searchParams.has('taxon_group__external_key[eq]')).toBe(false);
    expect(orderUrl.searchParams.get('include')).toBe('taxon,taxon-rank,parent-taxa');

    publishControlEvent(control.id, {
      type: 'higher-taxon-change',
      taxonGroup: 'updated-group',
      taxonOrder: 'Order from control event',
      taxonFamily: 'Family from control event'
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const familyUrl = new URL(String(fetchMock.mock.calls[2][0]));
    expect(familyUrl.searchParams.get('family__scientific_name[eq]')).toBe('Family from control event');
    expect(familyUrl.searchParams.has('order__scientific_name[eq]')).toBe(false);
    expect(familyUrl.searchParams.has('taxon_group__external_key[eq]')).toBe(false);

    element.__tanvisControlCleanup?.();
    control.remove();
  });
});
