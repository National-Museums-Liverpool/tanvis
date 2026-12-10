import { describe, it, expect, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import {
  createDownloadButton,
  resolveActiveMapType
} from '../../src/adapters/map/mapTypeSwitchControl.js';

describe('resolveActiveMapType', () => {
  it('reads a saved backend selection from the host element when the map container has none', () => {
    const hostElement = document.createElement('div');
    hostElement.dataset.tanvisGridStatsActiveMapType = 'leaflet';

    const mapElement = document.createElement('div');
    hostElement.appendChild(mapElement);

    expect(resolveActiveMapType(mapElement, 'switch', 'tanvisGridStatsActiveMapType')).toBe('leaflet');
  });
});

describe('createDownloadButton', () => {
  it('uses logo2.png on downloaded map images', () => {
    const originalTanvis = window.Tanvis;
    window.Tanvis = { config: { assetBase: 'https://example.test/tanvis/' } };

    try {
      const saveMap = vi.fn();
      const button = createDownloadButton({ map: { saveMap } });

      button.click();

      expect(saveMap).toHaveBeenCalledWith(false, expect.objectContaining({
        img: 'https://example.test/tanvis/data/images/logo2.png'
      }), 'tanvis-map');
    } finally {
      window.Tanvis = originalTanvis;
    }
  });

  it('includes optional date-range text in the saved map attribution', () => {
    const saveMap = vi.fn();
    const button = createDownloadButton({
      map: { saveMap },
      getDateRangeText: () => 'Records shown: 2018-01-01 to 2020-12-31'
    });

    button.click();

    expect(saveMap).toHaveBeenCalledWith(false, expect.objectContaining({
      text: [
        'Map produced by Tanyptera Project using data from iRecord and NBN Atlas.',
        'Records shown: 2018-01-01 to 2020-12-31'
      ].join('\n')
    }), 'tanvis-map');
  });

  it('downloads the species map image and providers list as a zip', async () => {
    const originalTanvis = window.Tanvis;
    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const createObjectURL = vi.fn(() => 'blob:tanvis-map.zip');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    window.Tanvis = { config: { assetBase: 'https://example.test/tanvis/' } };

    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const saveMap = vi.fn().mockResolvedValue('data:image/png;base64,AQIDBA==');
      const button = createDownloadButton({
        map: { saveMap },
        getDataProviders: () => ['Alpha provider', 'Beta provider']
      });

      button.click();
      await vi.waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());

      expect(saveMap).toHaveBeenCalledWith(false, expect.objectContaining({
        img: 'https://example.test/tanvis/data/images/logo2.png'
      }), false);
      expect(anchorClick).toHaveBeenCalledOnce();

      const archive = createObjectURL.mock.calls[0][0];
      const archiveBytes = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(new Uint8Array(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(archive);
      });
      const files = unzipSync(archiveBytes);
      expect(Array.from(files['tanvis-map.png'])).toEqual([1, 2, 3, 4]);
      expect(strFromU8(files['data-providers.txt'])).toBe('Alpha provider\nBeta provider\n');
    } finally {
      anchorClick.mockRestore();
      window.Tanvis = originalTanvis;
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
      } else {
        delete URL.createObjectURL;
      }
    }
  });

  it('accepts a Blob returned by the map exporter', async () => {
    const originalTanvis = window.Tanvis;
    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const createObjectURL = vi.fn(() => 'blob:tanvis-map.zip');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    window.Tanvis = { config: { assetBase: 'https://example.test/tanvis/' } };

    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const imageBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });
      Object.defineProperty(imageBlob, 'arrayBuffer', {
        value: async () => new Uint8Array([1, 2, 3, 4]).buffer
      });
      const saveMap = vi.fn().mockResolvedValue(imageBlob);
      const button = createDownloadButton({
        map: { saveMap },
        getDataProviders: () => ['Alpha provider']
      });

      button.click();
      await vi.waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());

      expect(saveMap).toHaveBeenCalledWith(false, expect.any(Object), false);
      expect(anchorClick).toHaveBeenCalledOnce();
    } finally {
      anchorClick.mockRestore();
      window.Tanvis = originalTanvis;
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
      } else {
        delete URL.createObjectURL;
      }
    }
  });
});
