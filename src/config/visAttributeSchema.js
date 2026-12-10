import { DEFAULT_CONTROL_REGION_VALUES, REGION_ATTRIBUTE_VALUES, normalizeRegionContractValue } from '../utils/region.js';

const KNOWN_VIS_TYPES = [
  'control-block',
  'species-identifier',
  'species-map',
  'data-providers',
  'new-species-table',
  'increasing-species-table',
  'species-absent-table',
  'taxonomy-checklist-table',
  'records-table',
  'grid-stats-map',
  'temporal-year-chart',
  'temporal-phenology-chart',
  'species-name-block',
  'species-remarks-block',
  'species-info-block',
  'species-taxonomy-block',
  'species-image',
  'general-info-block',
  'help-block',
];

function validateDate(dateString) {
  // Regex strictly enforces dd-mm-yyyy syntax with digits
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;

  // Split components into integers
  const parts = dateString.split("-");
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);

  if (month < 1 || month > 12) return false;

  // Days allowed per month (Index 0 is a placeholder)
  const monthLengths = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  // Adjust for leap years
  // Divisible by 4 AND (not divisible by 100 OR divisible by 400)
  if (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) {
    monthLengths[2] = 29;
  }

  // Validate day bounds for the specific month
  return day > 0 && day <= monthLengths[month];
}

// Converts a dataset property name (e.g. 'visType') to the HTML data
// attribute name authors actually write in markup (e.g. 'data-vis-type').
function toDataAttributeName(datasetName) {
  return `data-${datasetName.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
}

function infoString(value, rule) {
  let ret =  `Invalid value for data attribute ${toDataAttributeName(rule.datasetName)}: ${value}. ${rule.info}`;
  if (rule.defaultValue) {
    ret = `${ret} Default value is ${rule.defaultValue}.`;
  }
  return ret;
}

function requiredButMissing(value, dataset, config, element, rule) {
  if ((typeof(value) === 'undefined' || value === null || value === '') && rule.kind === 'required') {
    return {  
      value: undefined,
      error: true,
      message: `Missing required data attribute ${toDataAttributeName(rule.datasetName)}. ${rule.info}`
    };
  } else {
    return null;
  }
}

function parseAndValidateBoolean (value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};

  // Check if the value is required
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof(value) === 'undefined' || value === null || value === '') {
    // Set default if missing
    ret.value = rule.defaultValue;
  }  else {
    // Values must be either 'true' or 'false'
    if (value !== 'true' && value !== 'false') {
      ret.error = true;
      ret.message = infoString(value, rule);
    } else {
      ret.value = value === 'true';
    }
  }
  return ret;
}

function parseAndValidateColour(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};
  // Check if the value is required
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof(value) === 'undefined' || value === null || value === '') {
    // Set default if missing
    ret.value = rule.defaultValue;
  } else {
    // Basic validation for CSS colour string (can be improved)
    if (!CSS.supports("color", value)) {
      ret.error = true;
      ret.message = infoString(value, rule);
    } else {
      ret.value = value;
    }
  }
  return ret;
}

function parseAndValidateString (value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};
  
  // Check if the value is required
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof(value) === 'undefined' || value === null || value === '') {
    // Set default if missing
    ret.value = rule.defaultValue;
  } else {
    ret.value = value;
  }
  return ret;
}

function parseAndValidateImageSpec(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof value === 'undefined' || value === null || value === '') {
    ret.value = rule.defaultValue;
    return ret;
  }

  const imageSpec = typeof value === 'string' ? value.trim() : '';
  if (!imageSpec) {
    ret.value = rule.defaultValue;
    return ret;
  }

  const imageSpecs = imageSpec.split(/\s+/);
  if (!imageSpecs.every((spec) => /^[^:\s]+(?::[^:\s]+)?$/.test(spec))) {
    ret.error = true;
    ret.message = infoString(value, rule);
    return ret;
  }

  ret.value = imageSpecs.join(' ');
  return ret;
}

function parseAndValidateSet(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};

  // Check if the value is required
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  
  if (typeof(value) === 'undefined' || value === null || value === '') {
    // Set default if missing
    ret.value = rule.defaultValue;
  } else {
    // Validate that the value is in the allowed set
    if (!rule.allowedValues?.includes(value)) {
      ret.error = true;
      ret.message = infoString(value, rule);
      return ret;
    }
    ret.value = value;
  }
  return ret;
}

function parseAndValidatePositiveInteger(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};

  // Check if the value is required
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof(value) === 'undefined' || value === null || value === '') {
    // Set default if missing
    ret.value = rule.defaultValue;
  } else {
    // Validate that the value is a positive integer
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      ret.error = true;
      ret.message = infoString(value, rule);
      return ret;
    }
    ret.value = parsed;
  }

  return ret;
}

function parseAndValidatePositiveNumber(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};
  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof(value) === 'undefined' || value === null || value === '') {
    ret.value = rule.defaultValue;
  } else {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      ret.error = true;
      ret.message = infoString(value, rule);
      return ret;
    }
    ret.value = parsed;
  }

  return ret;
}

function parseAndValidateYear(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};

  // Set default if missing
  if (typeof(value) === 'undefined' || value === null || value === '') {
    value = rule.defaultValue;
  }  
  // Validate and resolve the year
  // - must run on default value in order to parse shorthand year 
  // values like 'year-1' into a specific year
  if (/^\d{4}$/.test(value)) {
    const year = parseInt(value, 10);
    if (year >= 1000 && year <= 3000) {
      ret.value = year;
    } else {
      ret.error = true;
      ret.message = infoString(value, rule);
    }
  } else if (/^year-\d+$/.test(value)) {
    const n = parseInt(value.split('-')[1], 10);
    const now = new Date();
    now.setDate(1);
    ret.value = now.getFullYear() - n;
  } else {
    ret.error = true;
    ret.message = infoString(value, rule);
  }
  return ret;
}

function parseAndValidateLink(value, dataset, config, element, rule) {
  const ret = {value: undefined, error: undefined, message: undefined};

  const rm = requiredButMissing(value, dataset, config, element, rule);
  if (rm) return rm;

  if (typeof(value) === 'undefined' || value === null || value === '') {
    ret.value = rule.defaultValue;
    return ret;
  }

  // Split multiple links if they are separated by '^^^'
  const linkEntries = value.split('^^^').map((entry) => entry.trim()).filter(Boolean);

  // Each link entry has the format '<title>^^<text>^^<url>[^^<target>]'.
  let allValid = true;
  for (const entry of linkEntries) {
    const parts = entry.split('^^');
    if (parts.length < 3 || parts.length > 4) {
      allValid = false;
      break;
    }
  }

  if (allValid) {
    ret.value = linkEntries.join('^^^') ;
  } else {
    ret.error = true;
    ret.message = infoString(value, rule);
  }

  return ret;
} 

function createRule({
  key,
  datasetName,
  kind = 'optional',
  parseAndValidate,
  allowedValues,
  exampleValue,
  defaultValue,
  info=''
}) {
  return {
    key,
    datasetName,
    kind,
    parseAndValidate,
    allowedValues,
    exampleValue,
    defaultValue,
    info
  };
}

const RULES = {
  type: createRule({
    key: 'type',
    datasetName: 'visType',
    kind: 'required',
    parseAndValidate: parseAndValidateSet,
    allowedValues: KNOWN_VIS_TYPES,
    info: `The type of visualisation to render. Must be one of: 
      ${KNOWN_VIS_TYPES.join(', ')}.`
  }),
  control: createRule({
    key: 'control',
    datasetName: 'visControl',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'my-control-block',
    info: `The id of a control block to link to this visualisation. 
      The visualisation will respond to control-bus selections made in that control,
      such as geographic region and taxon group changes.`
  }),
  controlElements: createRule({
    key: 'controlElements',
    datasetName: 'visControlElements',
    parseAndValidate: (value, dataset, config, element, rule) => {
      const ret = {value: undefined, error: undefined, message: undefined};

      const rm = requiredButMissing(value, dataset, config, element, rule);
      if (rm) return rm;

      if (typeof(value) === 'undefined' || value === null || value === '') {
        ret.value = rule.defaultValue;
      } else {
        const allowedVals = new Set([
          'region',
          'groups',
          'order',
          'family',
          'language',
          'species',
          'start-year',
          'end-year'
        ]);
        const vals = value.split(/\s+/).map((token) => token.trim()).filter(Boolean);
        const hasInvalid = vals.some((token) => !allowedVals.has(token));
        if (hasInvalid) {
          ret.error = true;
          ret.message = infoString(value, rule);
        } else {
          ret.value = vals.join(' ');
        }
      }
      return ret;
    },
    defaultValue: 'region groups order family language species',
    info: `A space-separated list of control-block sections to show. Allowed values are: region, groups, order, family, language, species, start-year, end-year. The year controls are not shown by default.`
  }),
  regions: createRule({
    key: 'regions',
    datasetName: 'visRegions',
    parseAndValidate: (value, dataset, config, element, rule) => {
      const ret = { value: undefined, error: undefined, message: undefined };
      const missing = requiredButMissing(value, dataset, config, element, rule);
      if (missing) {
        return missing;
      }

      if (typeof value === 'undefined' || value === null || value === '') {
        ret.value = rule.defaultValue;
        return ret;
      }

      const regions = value.split(/\s+/).map((region) => region.trim()).filter(Boolean);
      if (regions.some((region) => !REGION_ATTRIBUTE_VALUES.includes(region))) {
        ret.error = true;
        ret.message = infoString(value, rule);
        return ret;
      }

      ret.value = [...new Set(regions)].join(' ');
      return ret;
    },
    defaultValue: DEFAULT_CONTROL_REGION_VALUES.join(' '),
    info: `The space-separated region values to offer in this control block.`
  }),
  showDataOptsToggle: createRule({
    key: 'showDataOptsToggle',
    datasetName: 'visShowDataOptsToggle',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show the data options toggle above the control block.` 
  }),
  showDataOptsExpanded: createRule({
    key: 'showDataOptsExpanded',
    datasetName: 'visShowDataOptsExpanded',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show the data options expanded in the control block.` 
  }),
  showImageCaption: createRule({
    key: 'showImageCaption',
    datasetName: 'visShowImageCaption',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show the caption, if available, for the species image.`
  }),
  showImageAttribution: createRule({
    key: 'showImageAttribution',
    datasetName: 'visShowImageAttribution',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show the attribution, if available, for the species image.`
  }),
  showImageLicense: createRule({
    key: 'showImageLicense',
    datasetName: 'visShowImageLicense',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show the license, if available, for the species image.`
  }),
  fullImageOnClick: createRule({
    key: 'fullImageOnClick',
    datasetName: 'visFullImageOnClick',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether clicking a species image opens its original image in a screen-fitted lightbox.`
  }),
  slideshow: createRule({
    key: 'slideshow',
    datasetName: 'visSlideshow',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: false,
    info: `Whether multiple species images should be shown as an automatically advancing slideshow.`
  }),
  slideshowInterval: createRule({
    key: 'slideshowInterval',
    datasetName: 'visSlideshowInterval',
    parseAndValidate: parseAndValidatePositiveNumber,
    defaultValue: 5,
    info: `The number of seconds between automatic slideshow advances. Must be a positive number.`
  }),
  fontSize: createRule({
    key: 'fontSize',
    datasetName: 'visFontSize',
    parseAndValidate: parseAndValidateString,
    exampleValue: '8px',
    info: `The font size to use for displaying data provider information. Any valid CSS font size value can be used.`
  }),
  providerSource: createRule({
    key: 'providerSource',
    datasetName: 'visProviderSource',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'my-species-map',
    info: `The id of a species map visualisation to subscribe to for data provider events.`
  }),
  taxonIdSource: createRule({
    key: 'taxonIdSource',
    datasetName: 'visTaxonIdSource',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'my-species-selector',
    info: `The id of a tanvis control or visualisation to subscribe to for taxon-identified 
      events. When a species is selected in the linked visualisation or control-block species selector, 
      the taxonId of that species will be used to update this visualisation and
      the visualisation will be re-rendered with the selected species.`
  }),
  taxonId: createRule({
    key: 'taxonId',
    datasetName: 'visTaxonid',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'NBNORG0000008963',
    info: `The taxon ID of the species to visualize. This is used to 
      fetch data for the visualisation.`
  }),
  groupId: createRule({
    key: 'groupId',
    datasetName: 'visGroupid',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'NHMSYS0000080071',
    info: `The taxon group ID to filter the data by or initialise the control block.`
  }),
  orderName: createRule({
    key: 'orderName',
    datasetName: 'visOrderName',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'Lepidoptera',
    info: `The order name to filter the data by or initialise the control block. Note that
    this takes priority over the group ID if both are specified.`
  }),
  familyName: createRule({
    key: 'familyName',
    datasetName: 'visFamilyName',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'Nymphalidae',
    info: `The family name to filter the data by or initialise the control block. Note that
    this takes priority over the order name and group ID if either specified.`
  }),
  language: createRule({
    key: 'language',
    datasetName: 'visLanguage',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['scientific', 'vernacular'],
    defaultValue: 'scientific',
    info: `The language to use for taxon group labels. This can be either 'scientific' or 'vernacular'.`
  }),
  startDate: createRule({
    key: 'startDate',
    datasetName: 'visStartDate',
    parseAndValidate: (value, dataset, config, element, rule) => {
      const ret = {value: undefined, error: undefined, message: undefined};

      // Set default if missing
      if (typeof(value) === 'undefined' || value === null || value === '') {
        value = rule.defaultValue;
      }  

      // Validate and resolve the date -
      // must run on default value in order to parse shorthand date 
      // values like 'month-1' or 'year-1' into a specific date.
      if (validateDate(value)) {
        ret.value = value;
      } else if (/^month-\d+$/.test(value)) {
        const n = parseInt(value.split('-')[1], 10);
        const now = new Date();
        now.setDate(1);
        now.setMonth(now.getMonth() - n);
        ret.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      } else if (/^year-\d+$/.test(value)) {
        const n = parseInt(value.split('-')[1], 10);
        const now = new Date();
        now.setDate(1);
        ret.value = `${now.getFullYear() - n}-01-01`;
      } else {
        ret.error = true;
        ret.message = infoString(value, rule);;
      }
      return ret;
    },
    defaultValue: 'year-1',
    info: `The start date for period from which to draw data. This can be a 
      specific date string of the format 'yyyy-mm-dd' or one of these relative date
      values: 'month-n', where n is any integer, which resolves to the first day of the current month minus n months
      (e.g. month-0 is the first day of the current month, month-1 is the first day of the previous month, etc.);
      or 'year-n', where n is any integer, which resolves to the first day of the current year minus n years
      (e.g. year-0 is the first day of the current year, year-1 is the first day of the previous year, etc.).`
  }),
  endDate: createRule({
    key: 'endDate',
    datasetName: 'visEndDate',
    parseAndValidate: (value, dataset, config, element, rule) => {
      const ret = {value: undefined, error: undefined, message: undefined};

      // Set default if missing
      if (typeof(value) === 'undefined' || value === null || value === '') {
        value = rule.defaultValue;
      }      
      // Validate and resolve the date -
      // must run on default value in order to parse shorthand date 
      // values like 'month-1' or 'year-1' into a specific date.
      if (validateDate(value)) {
        ret.value = value;
      } else if (/^month-\d+$/.test(value)) {
        const n = parseInt(value.split('-')[1], 10);
        const now = new Date();
        now.setDate(1);
        now.setMonth(now.getMonth() - n);
        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        ret.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${lastDay}`;
      } else if (/^year-\d+$/.test(value)) {
        const n = parseInt(value.split('-')[1], 10);
        const now = new Date();
        now.setDate(1);
        ret.value = `${now.getFullYear() - n}-12-31`;
      } else {
        ret.error = true;
        ret.message = infoString(value, rule);
      }
      return ret;
    },
    defaultValue: 'year-1',
    info: `The end date for period from which to draw data. This can be a 
      specific date string of the format 'yyyy-mm-dd' or one of these relative date
      values: 'month-n', where n is any integer, which resolves to the last day of the current month minus n months
      (e.g. month-0 is the last day of the current month, month-1 is the last day of the previous month, etc.);
      or 'year-n', where n is any integer, which resolves to the last day of the current year minus n years
      (e.g. year-0 is the last day of the current year, year-1 is the last day of the previous year, etc.).`
  }),
  region: createRule({
    key: 'region',
    datasetName: 'visRegion',
    parseAndValidate: (value, dataset, config, element, rule) => {
      const ret = parseAndValidateSet(value, dataset, config, element, rule);
      if (ret.error) {
        return ret;
      }
      ret.value = normalizeRegionContractValue(ret.value);
      return ret;
    },
    allowedValues: REGION_ATTRIBUTE_VALUES,
    defaultValue: 'vc-all',
    info: `The geographic region to visualize. This can be one of the following values: 
      'vc-58', 'vc-59', 'vc-60', 'vc-all', 'gmlrc', 'lern', 'mb' or 'record'. 
      Note that if a control block is linked to this visualisation, the region will be determined by 
      the control block selection and this attribute will be ignored.`
  }),
  boundaries: createRule({
    key: 'boundaries',
    datasetName: 'visBoundaries',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show boundaries on the map visualisations - Leaflet maps only,
      the boundary is always displayed on the static map. This is a boolean value.`
  }),
  gridStatsType: createRule({
    key: 'gridStatsType',
    datasetName: 'visGridStatsType',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['species', 'records', 'rarity', 'switch'],
    defaultValue: 'species',
    info: `The type of grid statistics to visualize. This can be one of the following values:
      'species' - to visualize species counts,
      'records' - to visualize record counts,
      'rarity' - to visualize rarity scores,
      'switch' - provide a control to switch between different grid statistics.`
  }),
  temporalStatsType: createRule({
    key: 'temporalStatsType',
    datasetName: 'visTemporalStatsType',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['records', 'squares', 'switch'],
    defaultValue: 'records',  
    info: `The type of temporal statistics to visualize. This can be one of the following values:
      'records' - to visualize record counts,
      'squares' - to visualize square counts,
      'switch' - provide a control to switch between different temporal statistics.`
  }), 

  imageVariant: createRule({
    key: 'imageVariant',
    datasetName: 'visImageVariant',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['none', 'large', 'thumbnail'],
    defaultValue: 'none',  
    info: `The variant of the species image to display. This can be one of the following values:
      'none' - default image will be displayed,
      'large' - to display a large image,
      'thumbnail' - to display a thumbnail image.`
  }), 
  uuid: createRule({
    key: 'uuid',
    datasetName: 'visUuid',
    parseAndValidate: parseAndValidateString,
    defaultValue: '',
    info: `The specific UUID of a specific image to display (get this from TanHub). This is a string value. Note that when
      this is specified, the sort order and 'is_primary' flags will be ignored.`
  }),
  imageSpec: createRule({
    key: 'imageSpec',
    datasetName: 'visImageSpec',
    parseAndValidate: parseAndValidateImageSpec,
    defaultValue: '',
    info: `One or more space-separated taxon identifiers and optional image UUIDs in the form 'taxonid[:uuid]'.
      UUIDs specified here will always take precedence over other values indicated in the data-vis-taxonid and
      data-vis-uuid attributes. If you want the image to react to the selection
      of a different taxon in a linked control block, you should omit this attribute.`
  }),
  hectads: createRule({
    key: 'hectads',
    datasetName: 'visHectads',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to show hectad grid lines on the map visualisations. This is a boolean value.`
  }),
  mapType: createRule({
    key: 'mapType',
    datasetName: 'visMapType',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['static', 'leaflet', 'switch'],
    defaultValue: 'static',
    info: `The type of map to render. This can be one of the following values:
      'static' - to render a classic atlas map,
      'leaflet' - to render an interactive Leaflet map,
      'switch' - provide a control to switch between different map types.`
  }),
  dotColour: createRule({
    key: 'dotColour',
    datasetName: 'visDotColour',
    parseAndValidate: parseAndValidateString,
    defaultValue: 'black',
    info: `The colour of the dots on the map visualisations. 
      This can be any valid CSS colour value, or one of 'viridis', 'cividis',
      'CBblue', 'CBpurple', 'BuPu', 'PuBuGn', 'YlGn' or 'YlOrRd' for a sequential
      colour gradient. 
      If one of the latter palettes is used, the colours will be determined
      by the value of a for each dot. For species maps, that is the number
      of records and for grid stats maps either the number of species, 
      number of records or rarity score.`
  }),
  transformation: createRule({
    key: 'transformation',
    datasetName: 'visTransformation',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['none', 'deciles', 'sqrt', 'cbrt', 'log10', 'log'],
    defaultValue: 'none',
    info: `The type of transformation to apply to the data. This can be one of the following values:
      'none' - no transformation,
      'deciles' - transform to deciles,
      'sqrt' - square root transformation,
      'cbrt' - cube root transformation,
      'log10' - base-10 logarithm transformation,
      'log' - logarithmic transformation.`
  }),
  dotShape: createRule({
    key: 'dotShape',
    datasetName: 'visDotShape',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['circle', 'square'],
    defaultValue: 'circle',
    info: `The shape of the dots on the map visualisations. This can be one of the following values:
      'circle' or 'square'.`
  }),
  taxonGroup: createRule({
    key: 'taxonGroup',
    datasetName: 'visTaxonGroup',
    parseAndValidate: parseAndValidateString,
    exampleValue: 'NHMSYS0000080071',
    info: `The taxon group to filter the data by. This can be any valid taxon group identifier.
      If not specified, data will not be filtered by taxon group. Note that if a control block is 
      linked to this visualisation, the taxon group will be determined by the control block selection.`
  }),
  expand: createRule({
    key: 'expand',
    datasetName: 'visExpand',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: false,
    info: `Whether to expand the visualisation to fill its container. Can be 'true' or 'false'`
  }),
  width: createRule({
    key: 'width',
    datasetName: 'visWidth',
    parseAndValidate: parseAndValidatePositiveInteger,
    exampleValue: 800,
    info: `The width of the visualisation in pixels. Must be a positive integer.`
  }),
  height: createRule({
    key: 'height',
    datasetName: 'visHeight',
    parseAndValidate: parseAndValidatePositiveInteger,
    exampleValue: 600,
    info: `The height of the visualisation in pixels. Must be a positive integer.`
  }),
  topN: createRule({
    key: 'topN',
    datasetName: 'visTopN',
    parseAndValidate: parseAndValidatePositiveInteger,
    defaultValue: 50,
    info: `The number of top species to display. Must be a positive integer.`
  }),
  pageSize: createRule({
    key: 'pageSize',
    datasetName: 'visPageSize',
    parseAndValidate: parseAndValidatePositiveInteger,
    defaultValue: 15,
    info: `The number of records to display per page in table visualisations. Must be a positive integer.`
  }),
  taxonomyChecklistPageSize: createRule({
    key: 'pageSize',
    datasetName: 'visPageSize',
    parseAndValidate: parseAndValidatePositiveInteger,
    defaultValue: 50,
    info: `The number of taxa to display per page in the taxonomy checklist table. Must be a positive integer.`
  }),
  year: createRule({
    key: 'year',
    datasetName: 'visYear',
    parseAndValidate: parseAndValidateYear,
    defaultValue: '2000',
    info: `The year after (and including) which taxa are not recorded. 
      This can be a specific year string of 
      the format 'yyyy' or one of these relative year values: 'year-n', where n is
      any integer, which resolves to the current year minus n years (e.g. year-0 is 
      the current year, year-1 is the previous year, etc.).`
  }),
  startYear: createRule({
    key: 'startYear',
    datasetName: 'visStartYear',
    parseAndValidate: parseAndValidateYear,
    defaultValue: 'year-11',
    info: `The start year for the data. This can be a specific year string of 
      the format 'yyyy' or one of these relative year values: 'year-n', where n is
      any integer, which resolves to the current year minus n years (e.g. year-0 is 
      the current year, year-1 is the previous year, etc.).`
  }),
  endYear: createRule({
    key: 'endYear',
    datasetName: 'visEndYear',
    parseAndValidate: parseAndValidateYear,
    defaultValue: 'year-1',
    info: `The end year for the data. This can be a specific year string of 
      the format 'yyyy' or one of these relative year values: 'year-n', where n is
      any integer, which resolves to the current year minus n years (e.g. year-0 is 
      the current year, year-1 is the previous year, etc.).`
  }),
  chartType: createRule({
    key: 'chartType',
    datasetName: 'visChartType',
    parseAndValidate: parseAndValidateSet,
    allowedValues: ['line', 'bar'],
    defaultValue: 'line',
    info: `The type of chart to render. This can be one of the following values:
      'line' - to render a line chart,
      'bar' - to render a bar chart.`
  }),
  recordsColour: createRule({
    key: 'recordsColour',
    datasetName: 'visRecordsColour',
    parseAndValidate: parseAndValidateColour,
    defaultValue: '#1d4ed8',
    info: `The colour to use for records in the chart. Must be a valid CSS colour string.`
  }),
  squaresColour: createRule({
    key: 'squaresColour',
    datasetName: 'visSquaresColour',
    parseAndValidate: parseAndValidateColour,
    defaultValue: '#c2410c',
    info: `The colour to use for squares in the chart. Must be a valid CSS colour string.`
  }),
  primaryName: createRule({
    key: 'primaryName',
    datasetName: 'visPrimaryName',
    allowedValues: ['vernacular', 'scientific'],
    defaultValue: 'scientific',
    parseAndValidate: parseAndValidateSet,
    info: `The first name to display in the species name block.`
  }),
  secondaryName: createRule({
    key: 'secondaryName',
    datasetName: 'visSecondaryName',
    allowedValues: ['vernacular', 'scientific', 'none'],
    defaultValue: 'vernacular',
    parseAndValidate: parseAndValidateSet,
    info: `The second name to display in the species name block. This
      can be 'none', in which case only the primary name will be displayed.
      The secondary name is always shown in parentheses after the primary 
      name.`
  }),
  authority: createRule({
    key: 'authority',
    datasetName: 'visAuthority',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: true,
    info: `Whether to include the scientific name authority 
      if the scientific name is shown in the species name block.
      The value is ignored if the scientific name is not shown.`
  }),
  preferCommon: createRule({
    key: 'preferCommon',
    datasetName: 'visPreferCommon',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: false,
    info: `Whether to prefer vernacular names over scientific names in the species taxonomy block.`
  }),
  includeRank: createRule({
    key: 'includeRank',
    datasetName: 'visIncludeRank',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: false,
    info: `Whether to include the taxonomic rank in the species taxonomy block.`
  }),
  sort: createRule({
    key: 'sort',
    datasetName: 'visSort',
    allowedValues: ['default', 'records', 'tetrads', 'group'],
    defaultValue: 'default',
    parseAndValidate: parseAndValidateSet,
    info: `The column by which to sort the table. If 'default' is selected, 
      the column used for sorting depends on the table thus: the inreasing species
      table is sorted on trend (descending), the new species table is sorted first record
      date (descending), and the species absent table is sorted last record date (descending).
      If 'records' or 'tetrads' is selected, the table will be sorted by the corresponding 
      column (descending) and if 'group' is selected, the table will be sorted by the group 
      column (ascending).`
  }),
  link: createRule({
    key: 'link',
    datasetName: 'visLink',
    parseAndValidate: parseAndValidateLink,
    exampleValue: 'NBN^^Link to NBN^^https://species.nbnatlas.org/species/<tvk>^^_blank',
    info: `Specifies links to add to tables. The format of each link is as follows:
      <column-title>^^<link-text>^^<link-url>[^^<target>]. The value of <column-title> will be
      used as the title of the link column in the table. The value of <link-text> will be
      displayed as the clickable text for the link, and the value of <link-url> will be
      used as the URL for the link. The optional <target> is set as the link's target
      attribute (for example, '_blank'). In the URL, '<tvk>' is replaced with the value
      of taxon__scientific_name_identifier, and '<tid>' is replaced with taxon_identifier.
      Either or both tokens may be used.
      If you want to specify multiple links, separate them with '^^^' (three carets).`
  }),
  tableResponsive: createRule({
    key: 'tableResponsive',
    datasetName: 'visTableResponsive',
    allowedValues: ['false', 'hide', 'collapse'],
    defaultValue: 'false',
    parseAndValidate: parseAndValidateSet,
    info: `Indicates whether the table should have responsive layout enabled and how it should behave.
      'false' means responsive layout is disabled, 'hide' means columns will be hidden on smaller screens,
      and 'collapse' means columns will be collapsed into a list on smaller screens.`
  }),
  downloadButton: createRule({
    key: 'downloadButton',
    datasetName: 'visDownloadButton',
    parseAndValidate: parseAndValidateBoolean,
    defaultValue: false,
    info: `Indicates whether the download button should be displayed.`
  }),
  providerStyle: createRule({
    key: 'providerStyle',
    datasetName: 'visProviderStyle',
    allowedValues: ['bullet', 'comma'],
    defaultValue: 'comma',
    parseAndValidate: parseAndValidateSet,
    info: `Specifies the style for the data provider display.`
  })
};

// Add the new data attributes for control-block.

const VIS_TYPE_RULE_SETS = {
  'control-block': ['region', 'regions', 'groupId', 'language','controlElements', 'showDataOptsToggle', 'showDataOptsExpanded'],
  'species-identifier': ['taxonId'],
  'species-map': ['taxonId', 'taxonIdSource', 'control', 'region', 'startYear', 'endYear', 'downloadButton', 'hectads', 'mapType', 'boundaries', 'dotShape', 'dotColour', 'transformation', 'expand', 'width', 'height'],
  'data-providers': ['providerSource', 'fontSize', 'providerStyle'],
  'grid-stats-map': ['gridStatsType', 'control', 'region', 'downloadButton', 'hectads', 'mapType', 'boundaries', 'dotShape', 'dotColour', 'transformation', 'expand', 'width', 'height'],
  'temporal-year-chart': ['taxonId', 'temporalStatsType', 'taxonIdSource', 'chartType', 'recordsColour', 'squaresColour','startYear', 'endYear', 'region', 'control', 'expand', 'width', 'height'],
  'temporal-phenology-chart': ['taxonId', 'taxonIdSource', 'chartType', 'recordsColour','region', 'control', 'startYear', 'endYear', 'expand', 'width', 'height'],
  'new-species-table': ['startDate', 'endDate', 'region', 'groupId', 'orderName', 'familyName', 'language','control', 'pageSize', 'sort', 'link', 'tableResponsive'],
  'increasing-species-table': ['topN', 'region', 'groupId', 'orderName', 'familyName', 'language','control', 'pageSize', 'sort', 'link', 'tableResponsive'],
  'species-absent-table': ['year', 'region', 'groupId', 'orderName', 'familyName', 'language','control', 'pageSize', 'sort', 'link', 'tableResponsive'],
  'taxonomy-checklist-table': ['region', 'groupId', 'orderName', 'familyName', 'control', 'downloadButton', 'taxonomyChecklistPageSize', 'tableResponsive'],
  'species-name-block': ['taxonId', 'taxonIdSource', 'primaryName', 'secondaryName', 'authority'],
  'species-remarks-block': ['taxonId', 'taxonIdSource'],
  'species-info-block': ['taxonId', 'taxonIdSource', 'control', 'region'],
  'species-taxonomy-block': ['taxonId', 'taxonIdSource', 'preferCommon', 'includeRank'],
  'species-image': ['taxonId', 'taxonIdSource', 'uuid', 'imageSpec', 'imageVariant', 'expand', 'width', 'height', 'showImageCaption', 'showImageAttribution', 'showImageLicense', 'fullImageOnClick', 'slideshow', 'slideshowInterval'],
  'records-table': ['taxonId', 'taxonIdSource', 'control', 'region', 'pageSize', 'tableResponsive'],
  'general-info-block': [],
  'help-block': []
};

const VIS_TYPE_DESCRIPTIONS = {
  'control-block': `A control block for selecting geographic region, taxon group, order, family, language, year range and taxon.
    Any visualisations on the page can subscribe to it to control their data and rendering.
    The elements of the control block can be shown or hidden individually.`,
  'species-identifier': `This is not a visualisation itself but a hidden element that can be 
    used to identify a taxon and provide its taxonId to other visualisations. It provides
    a way to specify a taxonId once and have several visualisations on the page respond to it. 
    When included on a page, it also examines the URL for a 'taxon-id' query parameter 
    and uses that to set the taxonId if present. Any visualisation on the page subscribed to 
    this element will receive taxonId updates when the taxonId changes.`,
  'species-map': `A map showing the distribution of a species. It can be configured
    to display a classic atlas map ('static') or an interactive Leaflet map ('leaflet'). Alternatively,
    a control can be provided to switch between the two map types.
    The map can show dots for records, grid squares, or both. The map can also show VC boundaries 
    and (for static only) hectad grid lines.`,
  'data-providers': `Displays the data providers that supplied records to a linked species map.`,
  'grid-stats-map': `A map showing grid-based statistics. It can be configured
    to display a classic atlas map ('static') or an interactive Leaflet map ('leaflet'). Alternatively,
    a control can be provided to switch between the two map types.
    The map can show dots for records, grid squares, or both. The map can also show VC boundaries 
    and (for static only) hectad grid lines.`,
  'temporal-year-chart': `A chart showing temporal trends for a species. It can be
    configured to show either a line chart or a bar chart. The chart can show either the number 
    of records or the number of grid squares for each year. Alternatively, it can be configured
    to display a control to switch between the two chart types.`,
  'temporal-phenology-chart': `A chart showing phenology - the seasonal spread of records - for a species. It can be
    configured to show either a line chart or a bar chart.`,
  'new-species-table': `A table showing newly recorded species between a given start and end date. 
    The table can be filtered by geographic region and taxon group, either directly or via a linked control block.`,
  'increasing-species-table': `A table showing the top 'N' (configurable) increasing 
    species based on a trend statistic. The table can be filtered by geographic region and taxon group, either 
    directly or via a linked control block.`,
  'species-absent-table': `A table showing species not recorded since a given year. The table can 
    be filtered by geographic region and taxon group, either directly or via a linked control block.`,
  'records-table': `A table showing records for a species. The table can be filtered by geographic 
    region either directly or via a linked control block. This table can also be linked to a species map 
    visualisation (via the data-vis-taxon-id-source attribute) so that it responds to the user clicking on
    a tetrad dot in the map. When that happens, the table will update to show records for the selected tetrad. `,
  'taxonomy-checklist-table': `A table showing all species with occurrences for a taxon group, order or family and optional geographic region.
    At least one of group ID, order name or family name must be specified. If several are provided, family takes priority over order, which takes priority over group.
    These values can be specified directly or via a linked control block, whose selections take priority.`,
  'species-name-block': `A block visualisation showing the name of a species. Some default
    styling is applied to the name, but it can be overridden with CSS. The block can show either
    the scientific name or the vernacular name first, and can optionally show the other name in parentheses.
    If the scientific name is shown, the authority can also be shown.`,
  'species-remarks-block': `A block visualisation showing remarks for a species.`,
  'species-info-block': `A block visualisation showing information for a species, including 
    its conservation status, a summary of the number of records and number of grid squares.`,
  'species-taxonomy-block': `A block visualisation showing the parent taxa for a species, with an option to prefer vernacular names.`,
  'species-image': `A block visualisation showing an image for a species, fetched from the 
    taxa API's taxon-media data.`,
  'general-info-block': `A block visualisation showing general information for the project.`,
  'help-block': `A block visualisation showing help information.`
};

export function getVisAttributeSchema(visType) {
  const configuredRuleNames = VIS_TYPE_RULE_SETS[visType] || Object.keys(RULES);
  const configuredRules = configuredRuleNames
    .map((ruleName) => RULES[ruleName])
    .filter(Boolean);

  const rules = [RULES.type, ...configuredRules.filter((rule) => rule.key !== 'type')];

  return {
    visType,
    rules
  };
}

export function getKnownVisTypes() {
  return [...KNOWN_VIS_TYPES];
}

export function getDataAttributeName(rule) {
  return toDataAttributeName(rule.datasetName);
}

export function getVisTypeDescription(visType) {
  return VIS_TYPE_DESCRIPTIONS[visType] || '';
}
