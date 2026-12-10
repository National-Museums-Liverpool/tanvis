const SHARED_STYLES_ID = 'tanvis-shared-styles';
const SHARED_STYLES = `
.tanvis-controls {
  width: 100%;
  margin-top: 0;
}

.tanvis-controls-header {
  display: flex;
  align-items: center;
  margin-bottom: 0.5rem;
}

.tanvis-controls-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 0.45rem;
  min-width: 1.75rem;
  height: 1.75rem;
  padding: 0 0.5rem;
  border: 1px solid #9ca3af;
  background: #f8fafc;
  color: #1f2937;
  font: 600 0.95rem/1 system-ui, sans-serif;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.tanvis-controls-toggle-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1rem;
  line-height: 1;
}

.tanvis-controls-toggle-label {
  line-height: 1;
}

.tanvis-controls-toggle:hover {
  border-color: #6b7280;
  background: #f1f5f9;
}

.tanvis-controls-toggle:focus-visible {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

.tanvis-controls-toggle[aria-expanded="true"] {
  border-color: #6b7280;
  background: #6b7280;
  color: #ffffff;
}

.tanvis-controls-group {
  display: block;
}

.tanvis-controls-group[hidden] {
  display: none;
}

.tanvis-controls-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
}

.tanvis-controls-option {
  position: relative;
  display: inline-flex;
}

.tanvis-controls-option + .tanvis-controls-option {
  margin-left: -1px;
}

.tanvis-controls-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  cursor: pointer;
}

.tanvis-controls-text {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 4.5rem;
  padding: 0.5rem 0.9rem;
  border: 1px solid #9ca3af;
  border-radius: 0;
  background: #f8fafc;
  color: #1f2937;
  font: 600 0.95rem/1.2 system-ui, sans-serif;
  text-transform: none;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.tanvis-controls-input:hover + .tanvis-controls-text {
  border-color: #6b7280;
  background: #f1f5f9;
}

.tanvis-controls-input:focus-visible + .tanvis-controls-text {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

.tanvis-controls-input:checked + .tanvis-controls-text {
  border-color: #6b7280;
  background: #6b7280;
  color: #ffffff;
}

.tanvis-controls-input:disabled + .tanvis-controls-text {
  opacity: 0.6;
  cursor: not-allowed;
}

.tanvis-controls-text-input {
  width: 100%;
  min-width: 14rem;
  min-height: 2.25rem;
  padding: 0.45rem 0.9rem;
  border: 1px solid #9ca3af;
  border-radius: 0;
  background: #ffffff;
  color: #1f2937;
  font: 600 0.95rem/1.2 system-ui, sans-serif;
  box-sizing: border-box;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.tanvis-controls-text-input:hover {
  border-color: #6b7280;
  background: #f8fafc;
}

.tanvis-controls-text-input:focus-visible {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

.tanvis-controls-row.tanvis-controls-year-range {
  align-items: flex-end;
  gap: 0;
}

.tanvis-controls-year-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font: 500 0.9rem/1.2 system-ui, sans-serif;
}

.tanvis-controls-number-input {
  box-sizing: border-box;
  width: 5rem;
  min-height: 2.25rem;
  padding: 0.45rem 0.2rem 0.45rem 1.25rem;
  border: 1px solid #9ca3af;
  border-radius: 0;
  background: #ffffff;
  color: #1f2937;
  font: 600 0.95rem/1.2 system-ui, sans-serif;
}

.tanvis-controls-number-input:hover {
  border-color: #6b7280;
  background: #f8fafc;
}

.tanvis-controls-number-input:focus-visible {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

.tanvis-controls-set-button {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  min-height: 2.25rem;
  padding: 0 0.75rem;
  border: 1px solid #9ca3af;
  background: #f8fafc;
  color: #1f2937;
  font: 600 0.95rem/1 system-ui, sans-serif;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.tanvis-controls-set-button:hover {
  border-color: #6b7280;
  background: #f1f5f9;
}

.tanvis-controls-set-button:focus-visible {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

.tanvis-controls-row {
  display: flex;
  align-items: stretch;
  gap: 0;
  flex-wrap: wrap;
  margin-top: 0.5rem;
}

.tanvis-controls-field {
  display: block;
  margin: 0;
}

.tanvis-controls-field-inline {
  display: inline-flex;
  align-items: stretch;
}

.tanvis-controls-gap-top {
  margin-top: 0.5rem;
}

.tanvis-controls-select {
  min-width: 13rem;
  min-height: 2.25rem;
  padding: 0.45rem 0.9rem;
  border: 1px solid #9ca3af;
  border-radius: 0;
  background: #f8fafc;
  color: #1f2937;
  font: 600 0.95rem/1.2 system-ui, sans-serif;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.tanvis-controls-select:hover {
  border-color: #6b7280;
  background: #f1f5f9;
}

.tanvis-controls-select:focus-visible {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

.tanvis-controls-select:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.tanvis-controls-help {
  margin: 0.5rem 0 0;
  color: #4b5563;
  font: 500 0.85rem/1.3 system-ui, sans-serif;
}

.tanvis-grid-stats-map-controls {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  margin-top: 0.45rem;
}

.tanvis-grid-stats-switch,
.tanvis-grid-stats-map-type-switch {
  margin-top: 0;
}

.tanvis-grid-stats-switch .tanvis-controls-text,
.tanvis-grid-stats-map-type-switch .tanvis-controls-text {
  text-transform: none;
  min-width: 5.25rem;
}

.tanvis-map-controls-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.tanvis-map-data-container {
  position: relative;
}

.tanvis-map-loading {
  position: absolute;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.42);
  color: #1f2937;
  pointer-events: none;
}

.tanvis-map-loading-indicator {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.65rem 0.85rem;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
  font: 500 0.95rem/1.2 system-ui, sans-serif;
}

.tanvis-map-loading-spinner {
  width: 1.2rem;
  height: 1.2rem;
  border: 2px solid #cbd5e1;
  border-top-color: #0f766e;
  border-radius: 50%;
  animation: tanvis-map-loading-spin 800ms linear infinite;
}

@keyframes tanvis-map-loading-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .tanvis-map-loading-spinner {
    animation: none;
  }
}

.tanvis-map-download-button,
.tanvis-table-download-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem 0.9rem;
  border: 1px solid #9ca3af;
  background: #f8fafc;
  color: #1f2937;
  font: 600 0.95rem/1.2 system-ui, sans-serif;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.tanvis-table-download-button {
  margin-top: 0.75rem;
}

.tanvis-map-download-button:hover,
.tanvis-table-download-button:hover {
  border-color: #6b7280;
  background: #f1f5f9;
}

.tanvis-map-download-button:focus-visible,
.tanvis-table-download-button:focus-visible {
  outline: 0;
  border-color: #6b7280;
  box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
}

#map-tetrad-info {
  min-height: 1.2em;
  margin: 0 0 0.35rem;
}

#map-tetrad-info.tanvis-map-tetrad-info-empty::before {
  content: attr(data-placeholder);
  color: #9ca3af;
}

.tanvis-species-search-list {
  padding-inline-start: 0;
}

.tanvis-species-search-results {
  max-height: 15rem;
  overflow-y: auto;
}

.tanvis-species-search-list {
  margin-top: 0;
}

.tanvis-species-search-item {
  list-style-type: none;
  cursor: pointer;
}

.tanvis-species-search-item div {
  padding: 0.5rem;
}

.tanvis-species-search-result em {
  font-style: italic;
}

.tanvis-species-search-item:nth-child(odd) {
  background-color: #f2f2f2;
}

.tanvis-species-search-item:nth-child(even) {
  background-color: #ffffff;
}

.tanvis-controls-group {
  max-width: max-content;
}

div[data-tanvis-controls="species-selector"] {
  min-width: 20rem;
}

.tanvis[data-vis-type='species-name-block'] {
  font-size: 1.5rem;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='content'] {
  max-width: 100%;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='content'][data-tanvis-species-image-layout='gallery'] {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.5rem;
  width: 100%;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='content'][data-tanvis-species-image-layout='slideshow'] {
  display: block;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='item'] {
  flex: 0 0 auto;
  max-width: 100%;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='image-frame'] {
  position: relative;
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  vertical-align: top;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='image-frame'][data-tanvis-species-image-sizing='fixed'] {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='image-frame'][data-tanvis-species-image-sizing='fixed'] img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='content'][data-tanvis-species-image-layout='slideshow'] [data-tanvis-species-image='item'] {
  display: inline-block;
  vertical-align: top;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-frame'] {
  position: relative;
  display: inline-grid;
  grid-template-columns: max-content;
  max-width: 100%;
  overflow: hidden;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-frame'][data-tanvis-species-image-sizing='fixed'] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  place-items: center;
  background: #000;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-frame'] [data-tanvis-species-image-slide] {
  grid-area: 1 / 1;
  align-self: start;
  justify-self: start;
  transition: opacity 350ms ease;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image-slide='active'] {
  opacity: 1;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image-slide='incoming'],
.tanvis[data-vis-type='species-image'] [data-tanvis-species-image-slide='outgoing'] {
  opacity: 0;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-frame'][data-tanvis-species-image-sizing='fixed'] [data-tanvis-species-image-slide] {
  align-self: center;
  justify-self: center;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image^='slideshow-'][data-tanvis-species-image$='previous'],
.tanvis[data-vis-type='species-image'] [data-tanvis-species-image^='slideshow-'][data-tanvis-species-image$='next'] {
  position: absolute;
  z-index: 2;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  padding: 0;
  border: 0;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  cursor: pointer;
  opacity: 0;
  transition: transform 180ms ease, opacity 180ms ease;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-previous'] {
  left: 0;
  transform: translateX(-100%);
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-next'] {
  right: 0;
  transform: translateX(100%);
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-frame']:hover [data-tanvis-species-image^='slideshow-'],
.tanvis[data-vis-type='species-image'] [data-tanvis-species-image^='slideshow-']:focus-visible {
  transform: translateX(0);
  opacity: 1;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image^='slideshow-'] svg {
  width: 1.25rem;
  height: 1.25rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
}

@media (hover: none) {
  .tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-previous'],
  .tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-next'] {
    transform: translateX(0);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tanvis[data-vis-type='species-image'] [data-tanvis-species-image='slideshow-frame'] [data-tanvis-species-image-slide] {
    transition-duration: 0.01ms;
  }
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='content'] img {
  display: block;
  max-width: 100%;
}

.tanvis[data-vis-type='species-image'] [data-tanvis-species-image='text'] {
  position: absolute;
  z-index: 1;
  right: 0;
  bottom: 0;
  left: 0;
  box-sizing: border-box;
  width: 100%;
  padding: 0.25rem 0.5rem;
  margin-top: 0;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  overflow-wrap: break-word;
  pointer-events: none;
}

.tanvis-species-image-lightbox {
  position: fixed;
  inset: 0;
  z-index: 100000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(0, 0, 0, 0.85);
}

.tanvis-species-image-lightbox img {
  display: block;
  max-width: calc(100vw - 2rem);
  max-height: calc(100vh - 2rem);
  width: auto;
  height: auto;
  object-fit: contain;
}

.tanvis-species-image-lightbox-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  z-index: 1;
}

.tanvis-species-image-lightbox-controls {
  position: absolute;
  bottom: 1rem;
  left: 50%;
  z-index: 1;
  display: flex;
  gap: 0.5rem;
  transform: translateX(-50%);
}

.tanvis-species-image-lightbox-close,
.tanvis-species-image-lightbox-zoom {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  border: 1px solid rgba(255, 255, 255, 0.75);
  border-radius: 0.25rem;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  cursor: pointer;
}

.tanvis-species-image-lightbox-zoom svg {
  width: 1.5rem;
  height: 1.5rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

.tanvis-species-image-lightbox-close svg {
  width: 1.5rem;
  height: 1.5rem;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

.tanvis-species-image-lightbox-close:disabled,
.tanvis-species-image-lightbox-zoom:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.tanvis-table-header-text {
  font-size: 1.2rem;
  margin-bottom: 0.5rem;
}

.tanvis-help-block-section {
  margin-bottom: 0.75rem;
}

.tanvis-help-block-description {
  margin-bottom: 0.75rem;
  color: #1f2937;
}

.tanvis-help-block-attribute {
  padding: 0.5rem 0;
  border-bottom: 1px solid #e5e7eb;
}

.tanvis-help-block-attribute:last-child {
  border-bottom: none;
}

.tanvis-help-block-attribute-name {
  font-weight: 600;
  font-family: monospace;
}

.tanvis-help-block-attribute-allowed-values,
.tanvis-help-block-attribute-default-value {
  color: #4b5563;
  font-size: 0.9rem;
}

.tanvis-help-block-example-button {
  height: 1.75rem;
  padding: 0 0.5rem;
  border: 1px solid #9ca3af;
  background: #f8fafc;
  color: #1f2937;
  font: 600 0.95rem/1 system-ui, sans-serif;
  cursor: pointer;
  margin-bottom: 0.5rem;
}


@media only screen and (max-width: 767px) {
  .tanvis[data-vis-type='species-info-block'] :is(table, thead, tbody, tr, th, td) {
    display: revert;
  }
}

`;

// Note that the @media CSS rule above that reverts table display properties is
// a special measure for Tanyptera project whose WordPress website includes a
// rule that sets the display type for tables and their elements to block on
// small screens, but this screws up the species info table layout.

export function ensureSharedStyles() {
  if (typeof document === 'undefined') {
    return;
  }

  if (document.getElementById(SHARED_STYLES_ID)) {
    return;
  }

  const style = document.createElement('style');
  style.id = SHARED_STYLES_ID;
  style.textContent = SHARED_STYLES;
  document.head.appendChild(style);
}

