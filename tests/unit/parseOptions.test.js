import { describe, it, expect, vi } from 'vitest';
import { parseOptions } from '../../src/config/parseOptions.js';

describe('parseOptions', () => {
  it('reads the supported data attributes without a source override', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'control-block';

    const parsed = parseOptions(element);

    expect(parsed).toMatchObject({
      type: 'control-block',
      region: '',
    });
    expect(parsed).not.toHaveProperty('source');
  });

  it('parses the data provider source and font size attributes', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'data-providers';
    element.dataset.visProviderSource = 'species-map';
    element.dataset.visFontSize = '18px';
    element.dataset.visProviderStyle = 'bullet';

    expect(parseOptions(element)).toMatchObject({
      type: 'data-providers',
      providerSource: 'species-map',
      fontSize: '18px',
      providerStyle: 'bullet'
    });
  });

  it('parses vice-county attributes to numeric identifiers for specific areas and empty string for vc-all', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-map';
    element.dataset.visRegion = 'vc-all';

    expect(parseOptions(element).region).toBe('');

    const vc59Element = document.createElement('div');
    vc59Element.dataset.visType = 'species-map';
    vc59Element.dataset.visRegion = 'vc-59';

    expect(parseOptions(vc59Element).region).toBe(59);
  });

  it.each([
    ['gmlrc', 'GMLRC'],
    ['lern', 'LERN'],
    ['mb', 'MB'],
    ['record', 'RECORD']
  ])('normalizes the %s region attribute to %s', (region, expected) => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-map';
    element.dataset.visRegion = region;

    expect(parseOptions(element).region).toBe(expected);
  });

  it('parses the control-block region options and defaults to the VC set', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'control-block';

    expect(parseOptions(element).regions).toBe('vc-58 vc-59 vc-60 vc-all');

    element.dataset.visRegions = 'vc-59 gmlrc lern mb record';
    expect(parseOptions(element).regions).toBe('vc-59 gmlrc lern mb record');
  });

  it('does not default to a supported vis-type when data-vis-type is missing', () => {
    const element = document.createElement('div');

    expect(parseOptions(element).type).toBeUndefined();
  });

  it('defaults boundaries to true when not supplied', () => {
    const element = document.createElement('div');

    expect(parseOptions(element).boundaries).toBe(true);
  });

  it('parses the species taxonomy name and rank options', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-taxonomy-block';

    expect(parseOptions(element).preferCommon).toBe(false);
    expect(parseOptions(element).includeRank).toBe(false);

    element.dataset.visPreferCommon = 'true';
    element.dataset.visIncludeRank = 'true';
    expect(parseOptions(element).preferCommon).toBe(true);
    expect(parseOptions(element).includeRank).toBe(true);
  });

  it('parses boundaries true when supplied as true', () => {
    const element = document.createElement('div');
    element.dataset.visBoundaries = 'true';

    expect(parseOptions(element).boundaries).toBe(true);
  });

  it('defaults hectads to true when not supplied', () => {
    const element = document.createElement('div');

    expect(parseOptions(element).hectads).toBe(true);
  });

  it('parses hectads false when supplied as false', () => {
    const element = document.createElement('div');
    element.dataset.visHectads = 'false';

    expect(parseOptions(element).hectads).toBe(false);
  });

  it('defaults expand to false when not supplied', () => {
    const element = document.createElement('div');
    const parsed = parseOptions(element);

    expect(parsed).toHaveProperty('expand');
    expect(parsed.expand).toBe(false);
  });

  it('parses expand true when supplied as true', () => {
    const element = document.createElement('div');
    element.dataset.visExpand = 'true';

    expect(parseOptions(element).expand).toBe(true);
  });

  it('parses expand false when supplied as false', () => {
    const element = document.createElement('div');
    element.dataset.visExpand = 'false';

    expect(parseOptions(element).expand).toBe(false);
  });

  it('includes width as undefined when not supplied', () => {
    const element = document.createElement('div');
    const parsed = parseOptions(element);

    expect(parsed).toHaveProperty('width');
    expect(parsed.width).toBeUndefined();
  });

  it('parses width when supplied as a positive number', () => {
    const element = document.createElement('div');
    element.dataset.visWidth = '640';

    expect(parseOptions(element).width).toBe(640);
  });

  it('includes width as undefined when supplied as a non-positive number', () => {
    const element = document.createElement('div');
    element.dataset.visWidth = '0';
    const parsed = parseOptions(element);

    expect(parsed).toHaveProperty('width');
    expect(parsed.width).toBeUndefined();
  });

  it('includes height as undefined when not supplied', () => {
    const element = document.createElement('div');
    const parsed = parseOptions(element);

    expect(parsed).toHaveProperty('height');
    expect(parsed.height).toBeUndefined();
  });

  it('parses height when supplied as a positive number', () => {
    const element = document.createElement('div');
    element.dataset.visHeight = '480';

    expect(parseOptions(element).height).toBe(480);
  });

  it('includes height as undefined when supplied as a non-positive number', () => {
    const element = document.createElement('div');
    element.dataset.visHeight = '-10';
    const parsed = parseOptions(element);

    expect(parsed).toHaveProperty('height');
    expect(parsed.height).toBeUndefined();
  });

  it('reads start and end date attributes for new-species-table', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'new-species-table';
    element.dataset.visStartDate = '2025-01-01';
    element.dataset.visEndDate = '2025-12-31';

    expect(parseOptions(element)).toMatchObject({
      type: 'new-species-table',
      startDate: '2025-01-01',
      endDate: '2025-12-31'
    });
  });

  it('reads order and family attributes for all species tables', () => {
    const tableTypes = [
      'new-species-table',
      'increasing-species-table',
      'species-absent-table'
    ];

    for (const type of tableTypes) {
      const element = document.createElement('div');
      element.dataset.visType = type;
      element.dataset.visOrderName = 'Lepidoptera';
      element.dataset.visFamilyName = 'Nymphalidae';

      expect(parseOptions(element)).toMatchObject({
        type,
        orderName: 'Lepidoptera',
        familyName: 'Nymphalidae'
      });
    }
  });

  it('resolves relative end dates to the actual last day of the month', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 9, 12));
      const septemberElement = document.createElement('div');
      septemberElement.dataset.visType = 'new-species-table';
      septemberElement.dataset.visEndDate = 'month-1';
      expect(parseOptions(septemberElement).endDate).toBe('2026-09-30');

      const februaryElement = document.createElement('div');
      februaryElement.dataset.visType = 'new-species-table';
      februaryElement.dataset.visEndDate = 'month-8';
      expect(parseOptions(februaryElement).endDate).toBe('2026-02-28');

      vi.setSystemTime(new Date(2024, 9, 12));
      expect(parseOptions(februaryElement).endDate).toBe('2024-02-29');
    } finally {
      vi.useRealTimers();
    }
  });

  it('parses data-vis-top-n when supplied', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'increasing-species-table';
    element.dataset.visTopN = '25';

    expect(parseOptions(element).topN).toBe(25);
  });

  it('reads taxon and year attributes for temporal-year-chart', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'temporal-year-chart';
    element.dataset.visTaxonid = 'NHMSYS0001234567';
    element.dataset.visStartYear = '1970';
    element.dataset.visEndYear = '2024';

    expect(parseOptions(element)).toMatchObject({
      type: 'temporal-year-chart',
      taxonId: 'NHMSYS0001234567',
      startYear: 1970,
      endYear: 2024
    });
  });

  it('reads data-vis-linked-table for temporal-year-chart', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'temporal-year-chart';
    element.dataset.visTaxonIdSource = 'increasing-table';

    expect(parseOptions(element)).toMatchObject({
      type: 'temporal-year-chart',
      taxonIdSource: 'increasing-table'
    });
  });

  it('reads data-vis-linked-table for species-map', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-map';
    element.dataset.visTaxonIdSource = 'my-new-species-table';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-map',
      taxonIdSource: 'my-new-species-table'
    });
  });

  it('reads data-vis-year for species-absent-table', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-absent-table';
    element.dataset.visYear = '2024';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-absent-table',
      year: 2024
    });
  });

  it('defaults dot styling properties when data attributes are absent', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-map';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-map',
      dotColour: 'black',
      transformation: 'none',
      dotShape: 'circle'
    });
  });

  it('reads data-vis-map-type for map renderers', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-map';
    element.dataset.visMapType = 'leaflet';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-map',
      mapType: 'leaflet'
    });
  });

  it('reads data-vis-taxonid for species-map', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-map';
    element.dataset.visTaxonid = 'NHMSYS0000001001';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-map',
      taxonId: 'NHMSYS0000001001'
    });
  });

  it('reads data-vis-grid-stats-type for grid-stats-map', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'grid-stats-map';
    element.dataset.visGridStatsType = 'species';

    expect(parseOptions(element)).toMatchObject({
      type: 'grid-stats-map',
      gridStatsType: 'species'
    });
  });

  it('reads data-vis-taxonid for species-identifier', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-identifier';
    element.dataset.visTaxonid = 'NHMSYS0000001001';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-identifier',
      taxonId: 'NHMSYS0000001001'
    });
  });

  it('reads data-vis-image-spec for species-image', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-image';
    element.dataset.visImageSpec = 'NBNORG0000008994:sample-image-uuid NBNORG0000008995';

    expect(parseOptions(element)).toMatchObject({
      type: 'species-image',
      imageSpec: 'NBNORG0000008994:sample-image-uuid NBNORG0000008995'
    });
  });

  it('defaults full-image-on-click to true and accepts false for species-image', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-image';

    expect(parseOptions(element).fullImageOnClick).toBe(true);

    element.dataset.visFullImageOnClick = 'false';
    expect(parseOptions(element).fullImageOnClick).toBe(false);
  });

  it('defaults slideshow off and uses a five-second interval', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-image';

    expect(parseOptions(element)).toMatchObject({
      slideshow: false,
      slideshowInterval: 5
    });

    element.dataset.visSlideshow = 'true';
    element.dataset.visSlideshowInterval = '2.5';
    expect(parseOptions(element)).toMatchObject({
      slideshow: true,
      slideshowInterval: 2.5
    });
  });

  it('defaults grid-stats-map mapType to static when data-vis-map-type is absent', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'grid-stats-map';

    expect(parseOptions(element)).toMatchObject({
      type: 'grid-stats-map',
      mapType: 'static'
    });
  });

  it('reads data-vis-map-type for grid-stats-map', () => {
    const element = document.createElement('div');
    element.dataset.visType = 'grid-stats-map';
    element.dataset.visMapType = 'switch';

    expect(parseOptions(element)).toMatchObject({
      type: 'grid-stats-map',
      mapType: 'switch'
    });
  });
});
