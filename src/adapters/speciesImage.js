import { clearElement } from '../utils/dom.js';
import { createApiError, normalizeErrorMessage, parseJsonSafe } from '../utils/apiError.js';
import { createVisStatusReporter } from '../utils/visStatus.js';
import { logApiRequest } from '../utils/apiRequest.js';
import { resolveApiBase } from '../config/apiBase.js';
import { ensureSharedStyles } from '../styles/sharedStyles.js';

const TAXA_RESOURCE = 'taxa';
const DEFAULT_PLACEHOLDER_TEXT = 'No species image available.';
const SLIDESHOW_CROSSFADE_DURATION = 350;

export function createSpeciesImageAdapter() {
  return {
    name: 'species-image',
    render(element, config) {
      ensureSharedStyles();
      closeImageLightbox(element);
      clearSpeciesImageSlideshow(element);
      const imageSpecs = parseImageSpecs(config.imageSpec);
      const renderConfig = imageSpecs.length > 0
        ? { ...config, taxonId: imageSpecs[0].taxonId, uuid: imageSpecs[0].uuid }
        : config;
      const taxonIdSourceId = renderConfig.taxonIdSource || '';
      const shouldPreserveTaxonIdSourceSubscription = Boolean(
        element.__tanvisTaxonIdSourceCleanup
        && element.__tanvisTaxonIdSourceId === taxonIdSourceId
      );

      if (!shouldPreserveTaxonIdSourceSubscription) {
        clearTaxonIdSourceSubscription(element);
      }

      if (renderConfig.taxonIdSource && !shouldPreserveTaxonIdSourceSubscription) {
        element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource(taxonIdSourceId, (speciesId) => {
          if (!speciesId || speciesId === element.dataset.visTaxonid) {
            return;
          }

          element.dataset.visTaxonid = speciesId;
          createSpeciesImageAdapter().render(element, {
            ...renderConfig,
            taxonId: speciesId
          });
        });
        element.__tanvisTaxonIdSourceId = taxonIdSourceId;
      }

      const status = createVisStatusReporter(element);
      const taxonIdentifier = imageSpecs.length > 0
        ? imageSpecs[0].taxonId
        : resolveTaxonIdentifier(element, renderConfig);
      const content = ensureContentStructure(element);

      if (!taxonIdentifier) {
        status.clear();
        renderPlaceholder(content);
        return;
      }

      const loadId = (element.__tanvisSpeciesImageLoadId || 0) + 1;
      element.__tanvisSpeciesImageLoadId = loadId;
      element.dataset.visTaxonid = taxonIdentifier;

      const mediaTaxonIds = imageSpecs.length > 0
        ? [...new Set(imageSpecs.map((spec) => spec.taxonId))]
        : [taxonIdentifier];
      Promise.all(mediaTaxonIds.map((mediaTaxonId) => fetchTaxonMedia({
        apiBase: resolveApiBase(),
        taxonIdentifier: mediaTaxonId
      })))
        .then((taxa) => {
          if (element.__tanvisSpeciesImageLoadId !== loadId) {
            return;
          }

          const taxonMediaById = new Map(mediaTaxonIds.map((taxonId, index) => [
            taxonId,
            taxa[index]?.taxon_media
          ]));
          const displaySpecs = imageSpecs.length > 0
            ? imageSpecs
            : [{ taxonId: taxonIdentifier, uuid: renderConfig.uuid }];
          const images = displaySpecs.flatMap((spec) => (
            selectDisplayImages(taxonMediaById.get(spec.taxonId), spec.uuid)
          ));
          const showGallery = displaySpecs.length > 1
            || displaySpecs.some((spec) => isAllImagesUuid(spec.uuid));
          renderSpeciesImageContent(content, images, renderConfig, showGallery);
          status.clear();
        })
        .catch((error) => {
          if (element.__tanvisSpeciesImageLoadId !== loadId) {
            return;
          }

          status.showError(normalizeErrorMessage(error, 'Failed to load taxon media'));
        });
    }
  };
}

function parseImageSpecs(value) {
  const imageSpec = normalizeValue(value);
  if (!imageSpec) {
    return [];
  }

  return imageSpec.split(/\s+/).map((spec) => {
    const separatorIndex = spec.indexOf(':');
    return {
      taxonId: separatorIndex < 0 ? spec : spec.slice(0, separatorIndex),
      uuid: separatorIndex < 0 ? '' : spec.slice(separatorIndex + 1)
    };
  });
}

function resolveTaxonIdentifier(element, config) {
  const fromDataset = normalizeValue(element?.dataset?.visTaxonid);
  if (fromDataset) {
    return fromDataset;
  }

  return normalizeValue(config?.taxonId);
}

function normalizeValue(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function subscribeToTaxonIdSource(taxonIdSourceId, onSpeciesSelected) {
  if (typeof document === 'undefined') {
    return undefined;
  }

  const taxonIdSourceElement = document.getElementById(taxonIdSourceId);
  if (!taxonIdSourceElement) {
    return undefined;
  }

  const onTaxonIdentified = (event) => {
    const speciesId = event?.detail?.speciesId;
    if (typeof speciesId !== 'string' || !speciesId.trim()) {
      return;
    }

    onSpeciesSelected(speciesId.trim());
  };

  taxonIdSourceElement.addEventListener('taxon-identified', onTaxonIdentified);
  return () => {
    taxonIdSourceElement.removeEventListener('taxon-identified', onTaxonIdentified);
  };
}

function clearTaxonIdSourceSubscription(element) {
  const cleanup = element?.__tanvisTaxonIdSourceCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }

  delete element.__tanvisTaxonIdSourceCleanup;
  delete element.__tanvisTaxonIdSourceId;
}

async function fetchTaxonMedia({ apiBase, taxonIdentifier }) {
  const resourceUrl = resolveTaxaResourceUrl(apiBase);
  const pageUrl = new URL(resourceUrl.toString());
  pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);
  pageUrl.searchParams.set('include', 'taxon-media');

  const payload = await fetchJson(pageUrl.toString(), 'Failed to load taxon media');
  return getTaxonRecord(payload);
}

function resolveTaxaResourceUrl(apiBase) {
  const baseUrl = new URL(apiBase, window.location.origin);
  const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
  baseUrl.pathname = `${pathname}${TAXA_RESOURCE}`;
  baseUrl.search = '';
  baseUrl.hash = '';
  return baseUrl;
}

async function fetchJson(url, defaultErrorMessage) {
  logApiRequest(url, { method: 'GET' });

  let response;
  try {
    response = await fetch(url);
  } catch (cause) {
    throw createApiError({ defaultMessage: defaultErrorMessage, cause });
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    throw createApiError({ response, payload, defaultMessage: defaultErrorMessage });
  }

  return payload || {};
}

function getTaxonRecord(payload) {
  if (payload && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    return payload.data;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data[0] || {};
  }

  if (Array.isArray(payload)) {
    return payload[0] || {};
  }

  if (payload && typeof payload === 'object') {
    return payload;
  }

  return {};
}

function ensureContentStructure(element) {
  if (element.__tanvisSpeciesImageContent?.isConnected) {
    return element.__tanvisSpeciesImageContent;
  }

  clearElement(element);

  const doc = element?.ownerDocument || document;
  const content = doc.createElement('div');
  content.dataset.tanvisSpeciesImage = 'content';
  element.appendChild(content);

  element.__tanvisSpeciesImageContent = content;
  return content;
}

function renderPlaceholder(content) {
  clearElement(content);
  delete content.dataset.tanvisSpeciesImageLayout;
  content.style.width = '';
  content.textContent = DEFAULT_PLACEHOLDER_TEXT;
}

function renderSpeciesImageContent(content, images, config, showGallery) {
  if (images.length === 0) {
    renderPlaceholder(content);
    return;
  }

  const doc = content.ownerDocument || document;

  clearElement(content);

  if (config?.slideshow && images.length > 1) {
    renderSpeciesImageSlideshow(content, images, config, doc);
    return;
  }

  if (showGallery) {
    content.dataset.tanvisSpeciesImageLayout = 'gallery';
    content.style.width = '100%';
    images.forEach((image) => {
      const item = doc.createElement('div');
      item.dataset.tanvisSpeciesImage = 'item';
      item.style.width = 'auto';

      const { url, width, height } = resolveImageSource(image, config?.imageVariant);
      const img = doc.createElement('img');
      img.src = url;
      img.alt = resolveAltText(image);
      addImageClickBehavior(img, content.parentElement, image, config);
      item.style.width = applyImageSizing(img, config, width, height);
      const imageFrame = wrapImageInFrame(doc, img, config, item.style.width);
      item.appendChild(imageFrame);
      appendImageText(doc, imageFrame, config, image);
      content.appendChild(item);
    });
    return;
  }

  delete content.dataset.tanvisSpeciesImageLayout;
  const [image] = images;
  const { url, width, height } = resolveImageSource(image, config?.imageVariant);
  const img = doc.createElement('img');
  img.src = url;
  img.alt = resolveAltText(image);
  addImageClickBehavior(img, content.parentElement, image, config);
  content.style.width = applyImageSizing(img, config, width, height);

  const imageFrame = wrapImageInFrame(doc, img, config, content.style.width);
  content.appendChild(imageFrame);
  appendImageText(doc, imageFrame, config, image);
}

function renderSpeciesImageSlideshow(content, images, config, doc) {
  const element = content.parentElement;
  content.dataset.tanvisSpeciesImageLayout = 'slideshow';
  content.style.width = '100%';

  const slide = doc.createElement('div');
  slide.dataset.tanvisSpeciesImage = 'item';
  slide.setAttribute('aria-live', 'polite');

  const frame = doc.createElement('div');
  frame.dataset.tanvisSpeciesImage = 'slideshow-frame';
  if (config?.width && config?.height) {
    frame.dataset.tanvisSpeciesImageSizing = 'fixed';
    frame.style.width = `${config.width}px`;
    frame.style.height = `${config.height}px`;
  }
  const previousButton = createSlideshowButton(doc, 'Previous image', 'previous');
  const nextButton = createSlideshowButton(doc, 'Next image', 'next');
  frame.append(previousButton, nextButton);
  slide.appendChild(frame);
  content.appendChild(slide);

  let currentIndex = 0;
  let timerId;
  let transitionTimerId;
  let activeImage;
  let pendingImage;

  const setSlideText = (image) => {
    frame.querySelector('[data-tanvis-species-image="text"]')?.remove();
    appendImageText(doc, frame, config, image);
  };

  const finishTransition = () => {
    if (!pendingImage) {
      return;
    }

    clearTimeout(transitionTimerId);
    transitionTimerId = undefined;
    activeImage?.remove();
    activeImage = pendingImage;
    pendingImage = undefined;
    activeImage.dataset.tanvisSpeciesImageSlide = 'active';
    setSlideText(images[currentIndex]);
  };

  const cancelTransition = () => {
    clearTimeout(transitionTimerId);
    transitionTimerId = undefined;
    pendingImage?.remove();
    pendingImage = undefined;
    if (activeImage) {
      activeImage.dataset.tanvisSpeciesImageSlide = 'active';
    }
  };

  const renderSlide = (animate = false) => {
    const image = images[currentIndex];
    if (animate && activeImage) {
      cancelTransition();
    }

    const { url, width, height } = resolveImageSource(image, config?.imageVariant);
    const img = doc.createElement('img');
    img.alt = resolveAltText(image);
    addImageClickBehavior(img, element, image, config);
    slide.style.width = applyImageSizing(img, config, width, height);

    if (!animate || !activeImage) {
      activeImage?.remove();
      activeImage = img;
      activeImage.dataset.tanvisSpeciesImageSlide = 'active';
      frame.insertBefore(activeImage, previousButton);
      activeImage.src = url;
      setSlideText(image);
      return;
    }

    pendingImage = img;
    pendingImage.dataset.tanvisSpeciesImageSlide = 'incoming';
    let transitionStarted = false;
    const beginTransition = () => {
      if (pendingImage !== img || !activeImage || transitionStarted) {
        return;
      }

      const start = () => {
        if (pendingImage !== img || !activeImage || transitionStarted) {
          return;
        }

        transitionStarted = true;
        pendingImage.dataset.tanvisSpeciesImageSlide = 'active';
        activeImage.dataset.tanvisSpeciesImageSlide = 'outgoing';
        transitionTimerId = setTimeout(finishTransition, SLIDESHOW_CROSSFADE_DURATION);
      };
      const view = doc.defaultView;
      if (typeof view?.requestAnimationFrame === 'function') {
        view.requestAnimationFrame(start);
      } else {
        setTimeout(start, 0);
      }
    };

    pendingImage.addEventListener('load', beginTransition, { once: true });
    pendingImage.addEventListener('error', beginTransition, { once: true });
    frame.insertBefore(pendingImage, previousButton);
    pendingImage.src = url;
    if (pendingImage.complete && pendingImage.naturalWidth > 0) {
      beginTransition();
    }
  };

  const scheduleNext = () => {
    clearTimeout(timerId);
    timerId = setTimeout(() => {
      currentIndex = (currentIndex + 1) % images.length;
      renderSlide(true);
      scheduleNext();
    }, config.slideshowInterval * 1000);
  };

  const showPrevious = () => {
    currentIndex = (currentIndex - 1 + images.length) % images.length;
    renderSlide(true);
    scheduleNext();
  };

  const showNext = () => {
    currentIndex = (currentIndex + 1) % images.length;
    renderSlide(true);
    scheduleNext();
  };

  const cleanup = () => {
    clearTimeout(timerId);
    cancelTransition();
    if (element.__tanvisSpeciesImageSlideshowCleanup === cleanup) {
      delete element.__tanvisSpeciesImageSlideshowCleanup;
    }
  };

  previousButton.addEventListener('click', showPrevious);
  nextButton.addEventListener('click', showNext);
  element.__tanvisSpeciesImageSlideshowCleanup = cleanup;
  renderSlide();
  scheduleNext();
}

function createSlideshowButton(doc, label, direction) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.dataset.tanvisSpeciesImage = `slideshow-${direction}`;
  button.setAttribute('aria-label', label);
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = doc.createElementNS(namespace, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const chevrons = doc.createElementNS(namespace, 'path');
  chevrons.setAttribute('d', direction === 'previous'
    ? 'M14 5L7 12L14 19M21 5L14 12L21 19'
    : 'M10 5L17 12L10 19M3 5L10 12L3 19');
  icon.appendChild(chevrons);
  button.appendChild(icon);
  return button;
}

function wrapImageInFrame(doc, img, config, width) {
  const frame = doc.createElement('div');
  frame.dataset.tanvisSpeciesImage = 'image-frame';
  frame.style.width = width || 'auto';
  if (config?.width && config?.height) {
    frame.dataset.tanvisSpeciesImageSizing = 'fixed';
    frame.style.height = `${config.height}px`;
  }
  frame.appendChild(img);
  return frame;
}

function addImageClickBehavior(img, element, image, config) {
  if (config?.fullImageOnClick === false) {
    return;
  }

  img.style.cursor = 'pointer';
  img.setAttribute('role', 'button');
  img.tabIndex = 0;
  img.setAttribute('aria-label', `Open full-size image${img.alt ? `: ${img.alt}` : ''}`);

  const open = () => openImageLightbox(element, image, img);
  img.addEventListener('click', open);
  img.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open();
    }
  });
}

function openImageLightbox(element, image, trigger) {
  closeImageLightbox(element);

  const doc = element?.ownerDocument || document;
  const lightbox = doc.createElement('div');
  lightbox.className = 'tanvis-species-image-lightbox';
  lightbox.dataset.tanvisSpeciesImageLightbox = '';
  lightbox.setAttribute('role', 'dialog');
  lightbox.setAttribute('aria-modal', 'true');
  lightbox.setAttribute('aria-label', `Full-size image${trigger.alt ? `: ${trigger.alt}` : ''}`);
  lightbox.tabIndex = -1;

  const fullImage = doc.createElement('img');
  fullImage.src = image.url;
  fullImage.alt = resolveAltText(image);
  fullImage.draggable = false;
  fullImage.style.transformOrigin = 'center';
  fullImage.style.touchAction = 'none';

  const closeButton = doc.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'tanvis-species-image-lightbox-close';
  closeButton.setAttribute('aria-label', 'Close full-size image');
  const closeIcon = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  closeIcon.setAttribute('viewBox', '0 0 24 24');
  closeIcon.setAttribute('aria-hidden', 'true');
  closeIcon.setAttribute('focusable', 'false');
  const closePath = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
  closePath.setAttribute('d', 'M6 6L18 18M18 6L6 18');
  closeIcon.appendChild(closePath);
  closeButton.appendChild(closeIcon);

  const controls = doc.createElement('div');
  controls.className = 'tanvis-species-image-lightbox-controls';
  const zoomOutButton = createZoomButton(doc, 'Zoom out', false);
  const zoomInButton = createZoomButton(doc, 'Zoom in', true);
  controls.append(zoomOutButton, zoomInButton);
  lightbox.append(fullImage, controls, closeButton);

  const minimumScale = 1;
  const maximumScale = 4;
  const zoomFactor = 1.25;
  let scale = minimumScale;
  let translateX = 0;
  let translateY = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;

  const applyTransform = () => {
    fullImage.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;

    if (scale === minimumScale) {
      translateX = 0;
      translateY = 0;
    } else {
      const bounds = fullImage.getBoundingClientRect();
      const baseWidth = bounds.width / scale;
      const baseHeight = bounds.height / scale;
      const style = doc.defaultView?.getComputedStyle(lightbox);
      const paddingX = (parseFloat(style?.paddingLeft) || 0) + (parseFloat(style?.paddingRight) || 0);
      const paddingY = (parseFloat(style?.paddingTop) || 0) + (parseFloat(style?.paddingBottom) || 0);
      const availableWidth = Math.max(0, lightbox.clientWidth - paddingX);
      const availableHeight = Math.max(0, lightbox.clientHeight - paddingY);
      const maxX = Math.max(0, (baseWidth * scale - availableWidth) / 2);
      const maxY = Math.max(0, (baseHeight * scale - availableHeight) / 2);
      translateX = Math.max(-maxX, Math.min(maxX, translateX));
      translateY = Math.max(-maxY, Math.min(maxY, translateY));
    }

    fullImage.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
    fullImage.style.cursor = isDragging ? 'grabbing' : scale > minimumScale ? 'grab' : 'pointer';
    zoomOutButton.disabled = scale <= minimumScale;
    zoomInButton.disabled = scale >= maximumScale;
  };

  const zoomIn = () => {
    scale = Math.min(maximumScale, scale * zoomFactor);
    applyTransform();
  };
  const zoomOut = () => {
    scale = Math.max(minimumScale, scale / zoomFactor);
    applyTransform();
  };
  const onPointerDown = (event) => {
    if (scale <= minimumScale || event.button !== 0) {
      return;
    }

    isDragging = true;
    dragStartX = event.clientX - translateX;
    dragStartY = event.clientY - translateY;
    fullImage.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    applyTransform();
  };
  const onPointerMove = (event) => {
    if (!isDragging) {
      return;
    }

    translateX = event.clientX - dragStartX;
    translateY = event.clientY - dragStartY;
    applyTransform();
  };
  const onPointerUp = () => {
    isDragging = false;
    applyTransform();
  };

  const close = () => {
    doc.removeEventListener('keydown', onKeyDown);
    lightbox.removeEventListener('click', onLightboxClick);
    fullImage.removeEventListener('pointerdown', onPointerDown);
    fullImage.removeEventListener('pointermove', onPointerMove);
    fullImage.removeEventListener('pointerup', onPointerUp);
    fullImage.removeEventListener('pointercancel', onPointerUp);
    lightbox.remove();
    if (element.__tanvisSpeciesImageLightboxCleanup === close) {
      delete element.__tanvisSpeciesImageLightboxCleanup;
    }
    if (trigger.isConnected) {
      trigger.focus();
    }
  };
  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      close();
    }
  };
  const onLightboxClick = (event) => {
    if (event.target === lightbox) {
      close();
    }
  };

  closeButton.addEventListener('click', close);
  zoomInButton.addEventListener('click', zoomIn);
  zoomOutButton.addEventListener('click', zoomOut);
  fullImage.addEventListener('pointerdown', onPointerDown);
  fullImage.addEventListener('pointermove', onPointerMove);
  fullImage.addEventListener('pointerup', onPointerUp);
  fullImage.addEventListener('pointercancel', onPointerUp);
  lightbox.addEventListener('click', onLightboxClick);
  doc.addEventListener('keydown', onKeyDown);
  doc.body.appendChild(lightbox);
  element.__tanvisSpeciesImageLightboxCleanup = close;
  applyTransform();
  closeButton.focus();
}

function createZoomButton(doc, label, zoomIn) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'tanvis-species-image-lightbox-zoom';
  button.setAttribute('aria-label', label);
  button.title = label;

  const namespace = 'http://www.w3.org/2000/svg';
  const icon = doc.createElementNS(namespace, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const circle = doc.createElementNS(namespace, 'circle');
  circle.setAttribute('cx', '10');
  circle.setAttribute('cy', '10');
  circle.setAttribute('r', '6');
  const handle = doc.createElementNS(namespace, 'line');
  handle.setAttribute('x1', '14.5');
  handle.setAttribute('y1', '14.5');
  handle.setAttribute('x2', '20');
  handle.setAttribute('y2', '20');
  const horizontal = doc.createElementNS(namespace, 'line');
  horizontal.setAttribute('x1', '7');
  horizontal.setAttribute('y1', '10');
  horizontal.setAttribute('x2', '13');
  horizontal.setAttribute('y2', '10');
  icon.append(circle, handle, horizontal);

  if (zoomIn) {
    const vertical = doc.createElementNS(namespace, 'line');
    vertical.setAttribute('x1', '10');
    vertical.setAttribute('y1', '7');
    vertical.setAttribute('x2', '10');
    vertical.setAttribute('y2', '13');
    icon.appendChild(vertical);
  }

  button.appendChild(icon);
  return button;
}

function closeImageLightbox(element) {
  const cleanup = element?.__tanvisSpeciesImageLightboxCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }
}

function clearSpeciesImageSlideshow(element) {
  const cleanup = element?.__tanvisSpeciesImageSlideshowCleanup;
  if (typeof cleanup === 'function') {
    cleanup();
  }
}

function appendImageText(doc, content, config, image) {
  const segments = [
    {
      key: 'caption',
      show: Boolean(config?.showImageCaption),
      text: normalizeValue(image?.caption)
    },
    {
      key: 'attribution',
      show: Boolean(config?.showImageAttribution),
      text: normalizeValue(image?.attribution)
    },
    {
      key: 'license',
      show: Boolean(config?.showImageLicense),
      text: normalizeValue(image?.license) ? `(${normalizeValue(image.license)})` : ''
    }
  ].filter((segment) => segment.show && segment.text);

  if (segments.length === 0) {
    return;
  }

  const textLine = doc.createElement('div');
  textLine.dataset.tanvisSpeciesImage = 'text';
  textLine.style.fontSize = config?.fontSize || '';

  segments.forEach((segment, index) => {
    if (index > 0) {
      textLine.appendChild(doc.createTextNode(' '));
    }

    const segmentEl = doc.createElement('span');
    segmentEl.dataset.tanvisSpeciesImage = segment.key;
    segmentEl.textContent = segment.text;
    textLine.appendChild(segmentEl);
  });

  content.appendChild(textLine);
}

function selectDisplayImages(taxonMedia, uuid) {
  const images = (Array.isArray(taxonMedia) ? taxonMedia : [])
    .filter((media) => typeof media?.mime_type === 'string' && media.mime_type.startsWith('image/'));

  if (images.length === 0) {
    return [];
  }

  const normalizedUuid = normalizeValue(uuid);
  if (isAllImagesUuid(normalizedUuid)) {
    return images;
  }

  if (normalizedUuid) {
    // When a specific uuid is requested, ignore is_primary/sort_order entirely.
    const selectedImage = images.find((media) => media.uuid === normalizedUuid);
    return selectedImage ? [selectedImage] : [];
  }

  if (images.length === 1) {
    return images;
  }

  const primaryImage = images.find((media) => media.is_primary === true);
  if (primaryImage) {
    return [primaryImage];
  }

  const sortOrderOf = (media) => (typeof media.sort_order === 'number' ? media.sort_order : Infinity);
  const lowestSortOrder = Math.min(...images.map(sortOrderOf));

  const selectedImage = images.find((media) => sortOrderOf(media) === lowestSortOrder);
  return selectedImage ? [selectedImage] : [];
}

function isAllImagesUuid(uuid) {
  return normalizeValue(uuid).toLowerCase() === 'all';
}

function resolveImageSource(image, imageVariant) {
  if (imageVariant === 'large' || imageVariant === 'thumbnail') {
    const variant = image.variants?.[imageVariant];
    if (variant?.url) {
      return { url: variant.url, width: variant.width, height: variant.height };
    }
  }

  return { url: image.url, width: image.width, height: image.height };
}

function resolveAltText(image) {
  return normalizeValue(image?.alt_text) || normalizeValue(image?.caption);
}

function applyImageSizing(img, config, intrinsicWidth, intrinsicHeight) {
  const width = config?.width;
  const height = config?.height;

  if (width && height) {
    return `${width}px`;
  }

  if (config?.expand) {
    img.style.width = '100%';
    return '100%';
  }

  if (width && !height) {
    img.width = width;
    return `${width}px`;
  }

  if (height && !width) {
    img.height = height;
    // Compute the rendered width so the caption/attribution/license text wraps to the same width as the image.
    if (intrinsicWidth && intrinsicHeight) {
      return `${Math.round(height * (intrinsicWidth / intrinsicHeight))}px`;
    }
    return 'auto';
  }

  if (width && height) {
    img.width = width;
    img.height = height;
    return `${width}px`;
  }

  if (intrinsicWidth) {
    return `${intrinsicWidth}px`;
  }

  return 'auto';
}
