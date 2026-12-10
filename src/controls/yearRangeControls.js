import { publishControlEvent } from './controlBus.js';

const MIN_YEAR = 1600;
const DEFAULT_START_YEAR = 2000;

export function createYearRangeControls({
  rootElement,
  body,
  showStartYear,
  showEndYear
}) {
  const doc = rootElement?.ownerDocument || document;
  const currentYear = new Date().getFullYear();
  const row = doc.createElement('div');
  row.className = 'tanvis-controls-row tanvis-controls-year-range';
  row.dataset.tanvisControls = 'year-range';

  const startInput = showStartYear
    ? createYearInput(doc, 'start-year', 'Start year', DEFAULT_START_YEAR, currentYear)
    : null;
  const endInput = showEndYear
    ? createYearInput(doc, 'end-year', 'End year', currentYear, currentYear)
    : null;

  if (startInput) {
    row.appendChild(startInput.field);
  }
  if (endInput) {
    row.appendChild(endInput.field);
  }

  const setButton = doc.createElement('button');
  setButton.type = 'button';
  setButton.className = 'tanvis-controls-set-button';
  setButton.dataset.tanvisControls = 'set-year-range';
  setButton.textContent = showStartYear && showEndYear
    ? 'Set start & end years'
    : showStartYear
      ? 'Set start year'
      : 'Set end year';
  row.appendChild(setButton);

  setButton.addEventListener('click', () => {
    const visibleInputs = [startInput?.input, endInput?.input].filter(Boolean);
    const invalidInput = visibleInputs.find((input) => !input.checkValidity());
    if (invalidInput) {
      invalidInput.reportValidity();
      return;
    }

    const event = {
      type: 'year-range-change',
      startYear: startInput?.input.valueAsNumber ?? DEFAULT_START_YEAR,
      endYear: endInput?.input.valueAsNumber ?? currentYear
    };
    console.log({
      startYear: event.startYear,
      endYear: event.endYear
    });
    publishControlEvent(rootElement?.id, event);
  });

  body.appendChild(row);
  return row;
}

function createYearInput(doc, token, accessibleLabel, defaultValue, currentYear) {
  const field = doc.createElement('div');
  field.className = 'tanvis-controls-field tanvis-controls-year-field';
  field.dataset.tanvisControls = token;

  const input = doc.createElement('input');
  input.type = 'number';
  input.className = 'tanvis-controls-number-input';
  input.min = String(MIN_YEAR);
  input.max = String(currentYear);
  input.step = '1';
  input.required = true;
  input.value = String(defaultValue);
  input.setAttribute('aria-label', accessibleLabel);
  field.appendChild(input);

  return { field, input };
}
