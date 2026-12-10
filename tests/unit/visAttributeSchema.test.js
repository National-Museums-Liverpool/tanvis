import { describe, it, expect } from 'vitest';
import { getVisAttributeSchema } from '../../src/config/visAttributeSchema.js';

describe('getVisAttributeSchema', () => {
  it('keeps per-vis-type rules explicit while resolving shared defaults', () => {
    const schema = getVisAttributeSchema('species-map');
    const areaRule = schema.rules.find((rule) => rule.key === 'region');
    const hectadsRule = schema.rules.find((rule) => rule.key === 'hectads');
    const mapTypeRule = schema.rules.find((rule) => rule.key === 'mapType');

    expect(areaRule).toMatchObject({ defaultValue: 'vc-all' });
    expect(hectadsRule).toMatchObject({ defaultValue: true });
    expect(mapTypeRule).toMatchObject({ defaultValue: 'static' });
    expect(schema.rules.find((rule) => rule.key === 'dotColour')).toMatchObject({ defaultValue: 'black' });
    expect(schema.rules.find((rule) => rule.key === 'transformation')).toMatchObject({ defaultValue: 'none' });
    expect(schema.rules.find((rule) => rule.key === 'dotShape')).toMatchObject({ defaultValue: 'circle' });
    expect(schema.rules.map((rule) => rule.key)).toEqual(expect.arrayContaining([
      'control', 'taxonId', 'region', 'startYear', 'endYear', 'mapType'
    ]));
    expect(schema.rules.find((rule) => rule.key === 'species')).toBeUndefined();
  });

  it('exposes a combined parse-and-validate handler on each rule', () => {
    const schema = getVisAttributeSchema('species-map');
    const controlRule = schema.rules.find((rule) => rule.key === 'control');

    expect(controlRule.parseAndValidate).toBeTypeOf('function');

    const result = controlRule.parseAndValidate('', { visControl: '' }, {}, document.createElement('div'), controlRule);
    expect(result.value).toBeUndefined();
  });

  it('always includes shared rules even when vis-type lists do not mention them explicitly', () => {
    const schema = getVisAttributeSchema('control-block');

    expect(schema.rules.find((rule) => rule.key === 'region')).toBeDefined();
    expect(schema.rules.map((rule) => rule.key)).toContain('region');
  });

  it('allows order, family and year control sections without enabling year controls by default', () => {
    const schema = getVisAttributeSchema('control-block');
    const rule = schema.rules.find((item) => item.key === 'controlElements');

    expect(rule.defaultValue).toBe('region groups order family language species');
    expect(rule.parseAndValidate('family', {}, {}, document.createElement('div'), rule).value).toBe('family');
    expect(rule.parseAndValidate('order', {}, {}, document.createElement('div'), rule).value).toBe('order');
    expect(rule.parseAndValidate(
      'start-year end-year', {}, {}, document.createElement('div'), rule
    ).value).toBe('start-year end-year');
  });

  it('exposes boundaries for map-based visualisations but not temporal-year-chart', () => {
    const speciesSchema = getVisAttributeSchema('species-map');
    const gridSchema = getVisAttributeSchema('grid-stats-map');
    const temporalSchema = getVisAttributeSchema('temporal-year-chart');

    expect(speciesSchema.rules.find((rule) => rule.key === 'boundaries')).toBeDefined();
    expect(gridSchema.rules.find((rule) => rule.key === 'boundaries')).toBeDefined();
    expect(temporalSchema.rules.find((rule) => rule.key === 'boundaries')).toBeUndefined();
  });

  it('accepts an optional target in data-vis-link entries', () => {
    const schema = getVisAttributeSchema('new-species-table');
    const linkRule = schema.rules.find((rule) => rule.key === 'link');
    const element = document.createElement('div');

    expect(linkRule.parseAndValidate(
      'NBN^^Link to NBN^^https://example.test/<tvk>^^_blank',
      {}, {}, element, linkRule
    ).error).toBeUndefined();
    expect(linkRule.parseAndValidate(
      'NBN^^Link to NBN^^https://example.test/<tvk>^^_blank^^extra',
      {}, {}, element, linkRule
    ).error).toBe(true);
  });

  it('exposes image selection, slideshow, and sizing options for species-image', () => {
    const schema = getVisAttributeSchema('species-image');

    expect(schema.rules.map((rule) => rule.key)).toEqual(
      expect.arrayContaining([
        'taxonId', 'taxonIdSource', 'imageSpec', 'imageVariant',
        'fullImageOnClick', 'slideshow', 'slideshowInterval', 'expand', 'width', 'height'
      ])
    );
    expect(schema.rules.find((rule) => rule.key === 'imageVariant')).toMatchObject({ defaultValue: 'none' });
    expect(schema.rules.find((rule) => rule.key === 'fullImageOnClick')).toMatchObject({ defaultValue: true });
    expect(schema.rules.find((rule) => rule.key === 'slideshow')).toMatchObject({ defaultValue: false });
    expect(schema.rules.find((rule) => rule.key === 'slideshowInterval')).toMatchObject({ defaultValue: 5 });
    expect(schema.rules.find((rule) => rule.key === 'expand')).toMatchObject({ defaultValue: false });
    expect(schema.rules.find((rule) => rule.key === 'control')).toBeUndefined();
    expect(schema.rules.find((rule) => rule.key === 'region')).toBeUndefined();
  });
});
