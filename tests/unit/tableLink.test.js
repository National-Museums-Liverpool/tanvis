import { describe, expect, it } from 'vitest';
import { createLinkColumns } from '../../src/utils/tableLink.js';

describe('createLinkColumns', () => {
  it('replaces TVK and taxon identifier tokens with their respective values', () => {
    const [column] = createLinkColumns(
      'Account^^Open account^^https://example.test/taxa/<tvk>?taxon-id=<tid>'
    );

    const anchor = column.formatter({
      getRow: () => ({
        getData: () => ({
          speciesId: 'NBNORG0000000123',
          taxonScientificNameIdentifier: 'NHMSYS0000123456'
        })
      })
    });

    expect(anchor.href).toBe(
      'https://example.test/taxa/NHMSYS0000123456?taxon-id=NBNORG0000000123'
    );
    expect(anchor.textContent).toBe('Open account');
  });

  it('sets the optional link target', () => {
    const [column] = createLinkColumns(
      'Account^^Open account^^https://example.test/taxa/<tvk>^^_blank'
    );

    const anchor = column.formatter({
      getRow: () => ({
        getData: () => ({ taxonScientificNameIdentifier: 'NHMSYS0000123456' })
      })
    });

    expect(anchor.target).toBe('_blank');
    expect(anchor.rel).toBe('noopener');
  });

  it('leaves the target unset when it is omitted', () => {
    const [column] = createLinkColumns(
      'Account^^Open account^^https://example.test/taxa/<tvk>'
    );

    const anchor = column.formatter({
      getRow: () => ({
        getData: () => ({ taxonScientificNameIdentifier: 'NHMSYS0000123456' })
      })
    });

    expect(anchor.hasAttribute('target')).toBe(false);
  });

  it('omits a link when its identifier token has no value', () => {
    const [column] = createLinkColumns(
      'Account^^Open account^^https://example.test/taxa/<tvk>'
    );

    const result = column.formatter({
      getRow: () => ({ getData: () => ({ speciesId: 'NBNORG0000000123' }) })
    });

    expect(result).toBe('');
  });
});
