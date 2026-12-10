import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseOptions } from '../../src/config/parseOptions.js';
import { renderSpeciesImage } from '../../src/renderers/speciesImage.js';

describe('species-image', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('uses image-spec taxon ID and UUID ahead of legacy attributes', async () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-image';
    element.dataset.visTaxonid = 'LEGACY-TAXON';
    element.dataset.visUuid = 'legacy-image';
    element.dataset.visImageSpec = 'SPECIFIED-TAXON:selected-image';
    document.body.appendChild(element);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          taxon_media: [
            { uuid: 'legacy-image', mime_type: 'image/jpeg', url: 'https://images.test/legacy.jpg' },
            { uuid: 'selected-image', mime_type: 'image/jpeg', url: 'https://images.test/selected.jpg' }
          ]
        }
      })
    });

    renderSpeciesImage(element, parseOptions(element));

    await vi.waitFor(() => {
      expect(element.querySelector('img')?.src).toBe('https://images.test/selected.jpg');
    });

    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('taxon_identifier[eq]')).toBe('SPECIFIED-TAXON');
  });

  it('continues to use the legacy taxon ID and UUID when image-spec is absent', async () => {
    const element = document.createElement('div');
    element.dataset.visType = 'species-image';
    element.dataset.visTaxonid = 'LEGACY-TAXON';
    element.dataset.visUuid = 'legacy-image';
    document.body.appendChild(element);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          taxon_media: [
            { uuid: 'legacy-image', mime_type: 'image/jpeg', url: 'https://images.test/legacy.jpg' }
          ]
        }
      })
    });

    renderSpeciesImage(element, parseOptions(element));

    await vi.waitFor(() => {
      expect(element.querySelector('img')?.src).toBe('https://images.test/legacy.jpg');
    });

    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('taxon_identifier[eq]')).toBe('LEGACY-TAXON');
  });

  it.each([
    ['legacy UUID attribute', {
      visTaxonid: 'LEGACY-TAXON',
      visUuid: 'all'
    }, 'LEGACY-TAXON'],
    ['image-spec attribute', {
      visTaxonid: 'IGNORED-TAXON',
      visUuid: 'ignored-image',
      visImageSpec: 'SPECIFIED-TAXON:all'
    }, 'SPECIFIED-TAXON']
  ])('displays all images when "all" is set in the %s', async (_label, attributes, expectedTaxonId) => {
    const element = document.createElement('div');
    element.className = 'tanvis';
    element.dataset.visType = 'species-image';
    Object.assign(element.dataset, attributes);
    element.dataset.visWidth = '160';
    element.dataset.visHeight = '100';
    document.body.appendChild(element);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          taxon_media: [
            { uuid: 'first-image', mime_type: 'image/jpeg', url: 'https://images.test/first.jpg' },
            { uuid: 'not-an-image', mime_type: 'text/plain', url: 'https://images.test/ignored.txt' },
            { uuid: 'second-image', mime_type: 'image/png', url: 'https://images.test/second.png' }
          ]
        }
      })
    });

    renderSpeciesImage(element, parseOptions(element));

    await vi.waitFor(() => {
      expect(element.querySelectorAll('[data-tanvis-species-image="item"]')).toHaveLength(2);
    });

    const content = element.querySelector('[data-tanvis-species-image="content"]');
    expect(content.dataset.tanvisSpeciesImageLayout).toBe('gallery');
    expect(getComputedStyle(content).display).toBe('flex');
    expect(getComputedStyle(content).flexWrap).toBe('wrap');
    expect([...content.querySelectorAll('[data-tanvis-species-image="item"]')].map((item) => item.style.width))
      .toEqual(['160px', '160px']);
    const imageFrames = [...content.querySelectorAll('[data-tanvis-species-image="image-frame"]')];
    expect(imageFrames.map((frame) => [frame.style.width, frame.style.height]))
      .toEqual([['160px', '100px'], ['160px', '100px']]);
    expect(getComputedStyle(imageFrames[0]).backgroundColor).toBe('rgb(0, 0, 0)');
    expect(imageFrames[0].querySelector('img').hasAttribute('width')).toBe(false);
    expect(imageFrames[0].querySelector('img').hasAttribute('height')).toBe(false);
    expect(getComputedStyle(imageFrames[0].querySelector('img'))).toMatchObject({
      width: '100%',
      height: '100%',
      objectFit: 'contain',
      objectPosition: 'center'
    });
    expect([...content.querySelectorAll('img')].map((image) => image.src)).toEqual([
      'https://images.test/first.jpg',
      'https://images.test/second.png'
    ]);
    expect(content.querySelector('[data-tanvis-species-image="text"]')).toBeNull();

    const requestUrl = new URL(fetchMock.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('taxon_identifier[eq]')).toBe(expectedTaxonId);
  });

  it('displays images from multiple space-separated image-spec pairs in order', async () => {
    const element = document.createElement('div');
    element.className = 'tanvis';
    element.dataset.visType = 'species-image';
    element.dataset.visImageSpec = 'TAXON-ONE:first-image TAXON-TWO:second-image';
    element.dataset.visWidth = '140';
    document.body.appendChild(element);

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const taxonId = new URL(url).searchParams.get('taxon_identifier[eq]');
      const imageId = taxonId === 'TAXON-ONE' ? 'first-image' : 'second-image';
      return {
        ok: true,
        json: async () => ({
          data: {
            taxon_media: [{
              uuid: imageId,
              mime_type: 'image/jpeg',
              url: `https://images.test/${imageId}.jpg`
            }]
          }
        })
      };
    });

    renderSpeciesImage(element, parseOptions(element));

    await vi.waitFor(() => {
      expect(element.querySelectorAll('[data-tanvis-species-image="item"]')).toHaveLength(2);
    });

    const content = element.querySelector('[data-tanvis-species-image="content"]');
    expect(content.dataset.tanvisSpeciesImageLayout).toBe('gallery');
    expect([...content.querySelectorAll('img')].map((image) => image.src)).toEqual([
      'https://images.test/first-image.jpg',
      'https://images.test/second-image.jpg'
    ]);
    expect([...content.querySelectorAll('[data-tanvis-species-image="item"]')].map((item) => item.style.width))
      .toEqual(['140px', '140px']);
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get('taxon_identifier[eq]')))
      .toEqual(['TAXON-ONE', 'TAXON-TWO']);
  });

  it('shows multiple images as an automatically advancing slideshow when enabled', async () => {
    vi.useFakeTimers();
    const element = document.createElement('div');
    element.className = 'tanvis';
    element.dataset.visType = 'species-image';
    element.dataset.visTaxonid = 'SLIDESHOW-TAXON';
    element.dataset.visUuid = 'all';
    element.dataset.visSlideshow = 'true';
    element.dataset.visSlideshowInterval = '2';
    element.dataset.visWidth = '200';
    element.dataset.visHeight = '120';
    element.dataset.visFontSize = '12px';
    document.body.appendChild(element);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          taxon_media: [
            {
              uuid: 'first-image',
              mime_type: 'image/jpeg',
              url: 'https://images.test/first.jpg',
              caption: 'First caption'
            },
            {
              uuid: 'second-image',
              mime_type: 'image/jpeg',
              url: 'https://images.test/second.jpg',
              caption: 'Second caption'
            },
            {
              uuid: 'third-image',
              mime_type: 'image/jpeg',
              url: 'https://images.test/third.jpg',
              caption: 'Third caption'
            }
          ]
        }
      })
    });

    renderSpeciesImage(element, parseOptions(element));
    await vi.waitFor(() => {
      expect(element.querySelector('[aria-label="Next image"]')).not.toBeNull();
    });

    const content = element.querySelector('[data-tanvis-species-image="content"]');
    expect(content.dataset.tanvisSpeciesImageLayout).toBe('slideshow');
    expect(content.querySelectorAll('img')).toHaveLength(1);
    expect(content.querySelector('img').src).toBe('https://images.test/first.jpg');
    expect(content.querySelector('[data-tanvis-species-image="slideshow-position"]')).toBeNull();
    const frame = content.querySelector('[data-tanvis-species-image="slideshow-frame"]');
    expect(frame.style.width).toBe('200px');
    expect(frame.style.height).toBe('120px');
    expect(getComputedStyle(frame).position).toBe('relative');
    expect(getComputedStyle(frame).backgroundColor).toBe('rgb(0, 0, 0)');
    expect(getComputedStyle(frame).gridTemplateRows).toBe('minmax(0, 1fr)');
    const caption = frame.querySelector('[data-tanvis-species-image="caption"]');
    expect(caption.textContent).toBe('First caption');
    expect(caption.parentElement.parentElement).toBe(frame);
    const metadata = frame.querySelector('[data-tanvis-species-image="text"]');
    expect(metadata.style.fontSize).toBe('12px');
    expect(getComputedStyle(metadata).position).toBe('absolute');
    expect(getComputedStyle(metadata).width).toBe('100%');
    expect(getComputedStyle(metadata).backgroundColor).toBe('rgba(0, 0, 0, 0.65)');
    const previousButton = frame.querySelector('[aria-label="Previous image"]');
    const nextButton = frame.querySelector('[aria-label="Next image"]');
    expect(getComputedStyle(previousButton).position).toBe('absolute');
    expect(getComputedStyle(previousButton).width).toBe('30px');
    expect(getComputedStyle(previousButton).backgroundColor).toBe('rgba(0, 0, 0, 0.65)');
    expect(previousButton.parentElement).toBe(frame);
    expect(previousButton.querySelector('path').getAttribute('d').match(/M/g)).toHaveLength(2);
    expect(nextButton.querySelector('path').getAttribute('d').match(/M/g)).toHaveLength(2);

    const completeTransition = async (button, expectedUrl, expectedCaption) => {
      button.click();
      const incomingImage = frame.querySelector('[data-tanvis-species-image-slide="incoming"]');
      const outgoingImage = frame.querySelector('[data-tanvis-species-image-slide="active"]');
      expect(incomingImage.src).toBe(expectedUrl);
      expect(getComputedStyle(incomingImage).opacity).toBe('0');
      incomingImage.dispatchEvent(new Event('load'));
      await vi.advanceTimersByTimeAsync(20);
      expect(getComputedStyle(incomingImage).opacity).toBe('1');
      expect(getComputedStyle(outgoingImage).opacity).toBe('0');
      await vi.advanceTimersByTimeAsync(400);
      expect(frame.querySelector('[data-tanvis-species-image-slide="active"]').src).toBe(expectedUrl);
      expect(frame.querySelector('[data-tanvis-species-image="caption"]').textContent)
        .toBe(expectedCaption);
    };

    await completeTransition(previousButton, 'https://images.test/third.jpg', 'Third caption');
    await completeTransition(nextButton, 'https://images.test/first.jpg', 'First caption');
    await vi.advanceTimersByTimeAsync(2000);
    const incomingImage = frame.querySelector('[data-tanvis-species-image-slide="incoming"]');
    expect(incomingImage.src).toBe('https://images.test/second.jpg');
    incomingImage.dispatchEvent(new Event('load'));
    await vi.advanceTimersByTimeAsync(400);
    expect(frame.querySelector('[data-tanvis-species-image-slide="active"]').src)
      .toBe('https://images.test/second.jpg');
    expect(frame.querySelector('[data-tanvis-species-image="caption"]').textContent).toBe('Second caption');
    element.__tanvisSpeciesImageSlideshowCleanup();
  });

  it('opens the original image in a screen-fitted lightbox by default', async () => {
    const element = document.createElement('div');
    element.className = 'tanvis';
    element.dataset.visType = 'species-image';
    element.dataset.visTaxonid = 'LIGHTBOX-TAXON';
    element.dataset.visImageVariant = 'thumbnail';
    element.dataset.visWidth = '200';
    element.dataset.visHeight = '100';
    element.dataset.visFontSize = '14px';
    document.body.appendChild(element);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          taxon_media: [{
            uuid: 'lightbox-image',
            mime_type: 'image/jpeg',
            url: 'https://images.test/original.jpg',
            alt_text: 'Test moth',
            caption: 'A test moth',
            attribution: 'Photo by A. Naturalist',
            license: 'CC BY 4.0',
            variants: {
              thumbnail: {
                url: 'https://images.test/thumbnail.jpg',
                width: 100,
                height: 75
              }
            }
          }]
        }
      })
    });

    renderSpeciesImage(element, parseOptions(element));
    await vi.waitFor(() => {
      expect(element.querySelector('img')?.src).toBe('https://images.test/thumbnail.jpg');
    });

    const image = element.querySelector('img');
    const imageFrame = element.querySelector('[data-tanvis-species-image="image-frame"]');
    const metadata = imageFrame.querySelector('[data-tanvis-species-image="text"]');
    expect(metadata.textContent).toBe('A test moth Photo by A. Naturalist (CC BY 4.0)');
    expect(metadata.style.fontSize).toBe('14px');
    expect(metadata.parentElement).toBe(imageFrame);
    expect(getComputedStyle(metadata).position).toBe('absolute');
    expect(getComputedStyle(metadata).width).toBe('100%');
    expect(getComputedStyle(metadata).backgroundColor).toBe('rgba(0, 0, 0, 0.65)');
    expect(image.style.cursor).toBe('pointer');
    expect(image.getAttribute('role')).toBe('button');
    image.click();

    const lightbox = document.querySelector('[data-tanvis-species-image-lightbox]');
    expect(lightbox.getAttribute('role')).toBe('dialog');
    expect(lightbox.getAttribute('aria-modal')).toBe('true');
    expect(lightbox.querySelector('img').src).toBe('https://images.test/original.jpg');
    expect(lightbox.querySelector('img').alt).toBe('Test moth');
    expect(lightbox.querySelector('[data-tanvis-species-image="text"]')).toBeNull();
    expect(getComputedStyle(lightbox).position).toBe('fixed');
    expect(getComputedStyle(lightbox.querySelector('img')).maxWidth).toBe('calc(100vw - 2rem)');
    const closeButton = lightbox.querySelector('.tanvis-species-image-lightbox-close');
    expect(closeButton.getAttribute('aria-label')).toBe('Close full-size image');
    expect(closeButton.textContent).toBe('');
    expect(closeButton.querySelector('svg[aria-hidden="true"] path').getAttribute('d')).toBe('M6 6L18 18M18 6L6 18');

    const fullImage = lightbox.querySelector('img');
    fullImage.getBoundingClientRect = () => ({ width: 400, height: 300 });
    const zoomIn = lightbox.querySelector('[aria-label="Zoom in"]');
    const zoomOut = lightbox.querySelector('[aria-label="Zoom out"]');
    expect(zoomIn.querySelector('svg')).not.toBeNull();
    expect(zoomOut.querySelector('svg')).not.toBeNull();
    expect(zoomOut.disabled).toBe(true);
    expect(fullImage.style.cursor).toBe('pointer');

    zoomIn.click();
    expect(fullImage.style.transform).toContain('scale(1.25)');
    expect(fullImage.style.cursor).toBe('grab');
    fullImage.dispatchEvent(new MouseEvent('pointerdown', {
      bubbles: true,
      button: 0,
      clientX: 10,
      clientY: 10
    }));
    fullImage.dispatchEvent(new MouseEvent('pointermove', {
      bubbles: true,
      clientX: 30,
      clientY: 25
    }));
    expect(fullImage.style.transform).toContain('translate(20px, 15px)');
    expect(fullImage.style.cursor).toBe('grabbing');
    fullImage.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    expect(fullImage.style.cursor).toBe('grab');

    zoomOut.click();
    expect(fullImage.style.transform).toContain('scale(1)');
    expect(zoomOut.disabled).toBe(true);
    expect(fullImage.style.cursor).toBe('pointer');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('[data-tanvis-species-image-lightbox]')).toBeNull();
  });

  it('does not make the image clickable when full-image-on-click is false', async () => {
    const element = document.createElement('div');
    element.className = 'tanvis';
    element.dataset.visType = 'species-image';
    element.dataset.visTaxonid = 'NO-LIGHTBOX-TAXON';
    element.dataset.visFullImageOnClick = 'false';
    document.body.appendChild(element);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          taxon_media: [{
            uuid: 'not-clickable',
            mime_type: 'image/jpeg',
            url: 'https://images.test/not-clickable.jpg',
            caption: 'Naturally sized caption'
          }]
        }
      })
    });

    renderSpeciesImage(element, parseOptions(element));
    await vi.waitFor(() => {
      expect(element.querySelector('img')).not.toBeNull();
    });

    const image = element.querySelector('img');
    const imageFrame = element.querySelector('[data-tanvis-species-image="image-frame"]');
    expect(imageFrame.dataset.tanvisSpeciesImageSizing).toBeUndefined();
    expect(imageFrame.querySelector('[data-tanvis-species-image="caption"]').textContent)
      .toBe('Naturally sized caption');
    expect(image.style.cursor).toBe('');
    expect(image.hasAttribute('role')).toBe(false);
    image.click();
    expect(document.querySelector('[data-tanvis-species-image-lightbox]')).toBeNull();
  });
});
