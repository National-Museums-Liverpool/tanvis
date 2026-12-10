(function (exports) {
  'use strict';

  function scan(root, selector = '.tanvis') {
    if (!root || typeof root.querySelectorAll !== 'function') {
      return [];
    }

    return Array.from(root.querySelectorAll(selector));
  }

  const REGION_ATTRIBUTE_VALUES = [
    'vc-58',
    'vc-59',
    'vc-60',
    'vc-all',
    'gmlrc',
    'lern',
    'mb',
    'record'
  ];

  const DEFAULT_CONTROL_REGION_VALUES = [
    'vc-58',
    'vc-59',
    'vc-60',
    'vc-all'
  ];

  const VICE_COUNTY_NUMBERS = new Set([58, 59, 60]);
  const API_REGION_CODES = new Set(['GMLRC', 'LERN', 'MB', 'RECORD']);

  function normalizeRegionContractValue(value) {
    if (value === '' || value === undefined || value === null) {
      return '';
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed || trimmed === 'vc-all' || trimmed === 'all') {
        return '';
      }

      if (/^vc-\d+$/.test(trimmed)) {
        return Number.parseInt(trimmed.substring(3), 10);
      }

      if (/^\d+$/.test(trimmed)) {
        return Number.parseInt(trimmed, 10);
      }

      const regionCode = trimmed.toUpperCase();
      if (API_REGION_CODES.has(regionCode)) {
        return regionCode;
      }
    }

    return value;
  }

  function getRegionApiIdentifier(value) {
    const normalized = normalizeRegionContractValue(value);
    if (typeof normalized === 'number' && VICE_COUNTY_NUMBERS.has(normalized)) {
      return normalized;
    }

    if (typeof normalized === 'string' && API_REGION_CODES.has(normalized)) {
      return normalized;
    }

    return undefined;
  }

  function formatRegionLabel(value) {
    const normalized = normalizeRegionContractValue(value);
    if (normalized === '') {
      return 'all regions';
    }

    if (typeof normalized === 'number') {
      return `vc${normalized}`;
    }

    if (typeof normalized === 'string') {
      if (API_REGION_CODES.has(normalized)) {
        return normalized === 'MB' ? 'MBB' : normalized;
      }

      const candidate = normalized.trim();
      if (/^vc\d+$/i.test(candidate)) {
        return candidate.toLowerCase();
      }

      if (/^\d+$/.test(candidate)) {
        return `vc${candidate}`;
      }

      return candidate;
    }

    return String(normalized);
  }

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
      info: `The font size to use for displaying text in the visualisation.`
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
          ret.message = infoString(value, rule);      }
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
    'species-image': ['taxonId', 'taxonIdSource', 'uuid', 'imageSpec', 'imageVariant', 'expand', 'width', 'height', 'showImageCaption', 'showImageAttribution', 'showImageLicense', 'fontSize','fullImageOnClick', 'slideshow', 'slideshowInterval'],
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

  function getVisAttributeSchema(visType) {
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

  function getKnownVisTypes() {
    return [...KNOWN_VIS_TYPES];
  }

  function getDataAttributeName(rule) {
    return toDataAttributeName(rule.datasetName);
  }

  function getVisTypeDescription(visType) {
    return VIS_TYPE_DESCRIPTIONS[visType] || '';
  }

  function parseOptions(element) {
    const dataset = element?.dataset || {};
    const schema = getVisAttributeSchema(dataset.visType);
    const config = {};

    for (const rule of schema.rules) {
      const rawValue = dataset[rule.datasetName];
      const result = rule.parseAndValidate?.(rawValue, dataset, config, element, rule);
      const resolvedValue = result?.value ?? rule.defaultValue;

      config[rule.key] = resolvedValue;
    }

    return config;
  }

  function validateAttributes(config, element) {
    const schema = getVisAttributeSchema(config?.type);

    for (const rule of schema.rules) {
      const value = config?.[rule.key];
      const result = rule.parseAndValidate?.(datasetValueForRule(rule, config, element), config, config, element, rule);

      if (result?.error) {
        return [result.message];
      }

      if (rule.kind === 'required' && (value === undefined || value === null || value === '')) {
        return [`Missing required data attribute ${rule.datasetName}`];
      }
    }

    return [];
  }

  function datasetValueForRule(rule, config, element) {
    return element?.dataset?.[rule.datasetName];
  }

  const renderers = new Map();

  function registerRenderer(name, renderer) {
    renderers.set(name, renderer);
  }

  function getRenderer(name) {
    return renderers.get(name);
  }

  // The object 'dataset' is the standard browser API for HTML data-* attributes.
  // When code sets something like: element.dataset.tanvisRendered = 'true'
  // the browser reflects that as: data-tanvis-rendered="true" on the element in the DOM.

  function markRendered(element) {
    element.dataset.tanvisRendered = 'true';
  }

  function warn(message) {
    if (typeof console !== 'undefined' && console.warn) {
      console.warn(`[tanvis] ${message}`);
    }
  }

  const VIS_STATUS_CLASS = 'tanvis-vis-status';
  const VIS_STATUS_STYLES_ID = 'tanvis-vis-status-styles';
  const VIS_STATUS_STYLES = `
.${VIS_STATUS_CLASS} {
  margin: 0.5rem 0 0;
  color: #4b5563;
  font: 500 0.85rem/1.3 system-ui, sans-serif;
}

.${VIS_STATUS_CLASS}.is-error {
  color: #9f1239;
}

.${VIS_STATUS_CLASS}.is-info {
  color: #92400e;
}
`;

  function createVisStatusReporter(container) {
    ensureVisStatusStyles();

    return {
      showInfo(message) {
        showStatus(container, message, 'info');
      },
      showError(message) {
        showStatus(container, message, 'error');
      },
      clear() {
        clearStatus(container);
      }
    };
  }

  function ensureStylesheetDependency(reporter, { libraryName, stylesheetHints, message }) {
    if (typeof document === 'undefined' || !document.head) {
      return true;
    }

    const hints = Array.isArray(stylesheetHints)
      ? stylesheetHints.filter(Boolean)
      : [stylesheetHints].filter(Boolean);

    if (hints.length === 0) {
      return true;
    }

    const hasStylesheet = hints.some((hint) => hasStylesheetLink(hint));
    if (!hasStylesheet) {
      const resolvedMessage = message || `${libraryName} stylesheet is missing. Include ${hints[0]} to ensure the visualisation is styled correctly.`;
      reporter?.showInfo?.(resolvedMessage);
    }

    return hasStylesheet;
  }

  function showStatus(container, message, tone) {
    const status = ensureStatusElement(container);
    const classNames = [VIS_STATUS_CLASS];

    if (tone === 'error') {
      classNames.push('is-error');
    } else if (tone === 'info') {
      classNames.push('is-info');
    }

    status.className = classNames.join(' ');
    status.textContent = message || '';
  }

  function ensureStatusElement(container) {
    if (container.__tanvisVisStatusElement) {
      const status = container.__tanvisVisStatusElement;
      if (!status.isConnected) {
        container.insertBefore(status, container.firstChild);
      } else if (status.nextSibling && status.parentNode?.firstChild !== status) {
        container.insertBefore(status, container.firstChild);
      }
      return status;
    }

    const status = document.createElement('p');
    status.className = VIS_STATUS_CLASS;
    container.insertBefore(status, container.firstChild);
    container.__tanvisVisStatusElement = status;
    return status;
  }

  function clearStatus(container) {
    const status = container.__tanvisVisStatusElement;
    if (status?.parentNode) {
      status.parentNode.removeChild(status);
    }

    delete container.__tanvisVisStatusElement;
  }

  function hasStylesheetLink(stylesheetHint) {
    const normalizedHint = String(stylesheetHint || '').toLowerCase();
    if (!normalizedHint) {
      return false;
    }

    return Array.from(document.head.querySelectorAll('link[rel~="stylesheet"]')).some((link) => {
      const href = String(link.getAttribute('href') || '').toLowerCase();
      return href.includes(normalizedHint);
    });
  }

  function ensureVisStatusStyles() {
    if (typeof document === 'undefined') {
      return;
    }

    if (document.getElementById(VIS_STATUS_STYLES_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = VIS_STATUS_STYLES_ID;
    style.textContent = VIS_STATUS_STYLES;
    document.head.appendChild(style);
  }

  function render(element) {
    const config = parseOptions(element);
    const errors = validateAttributes(config, element);

    //console.log("config", element, config);

    const status = createVisStatusReporter(element);

    if (errors.length > 0) {
      status.showError(errors[0]);
      warn(errors[0]);
      return { rendered: false, errors };
    }

    const renderer = getRenderer(config.type);

    if (!renderer) {
      const message = `No renderer registered for type "${config.type}"`;
      status.showError(message);
      warn(message);
      return { rendered: false, errors: [message] };
    }

    renderer(element, config);
    markRendered(element);

    return { rendered: true, errors: [] };
  }

  function clearElement(element) {
    while (element.firstChild) {
      element.removeChild(element.firstChild);
    }
  }

  function setTextWithEmphasis(element, segments) {
    const doc = element.ownerDocument || document;
    clearElement(element);

    for (const segment of segments) {
      if (typeof segment === 'string') {
        element.appendChild(doc.createTextNode(segment));
        continue;
      }

      const emphasis = doc.createElement('em');
      emphasis.textContent = segment.emphasis;
      element.appendChild(emphasis);
    }
  }

  // Returns the URL (with trailing slash) of the folder containing the data/ resources.
  // Hosts can set window.Tanvis.config.assetBase; otherwise it is derived from the
  // directory containing tanvis.iife.js, except local dist builds use the parent folder.
  function resolveAssetBase() {
    const override = typeof window !== 'undefined' ? window.Tanvis?.config?.assetBase : undefined;
    if (typeof override === 'string' && override) {
      return override.endsWith('/') ? override : `${override}/`;
    }

    const scripts = document.getElementsByTagName('script');
    for (let i = 0; i < scripts.length; i++) {
      const src = scripts[i].getAttribute('src');
      if (src && src.includes('tanvis.iife.js')) {
        const scriptDirectory = new URL('.', scripts[i].src);
        if (scriptDirectory.pathname.endsWith('/dist/')) {
          scriptDirectory.pathname = scriptDirectory.pathname.slice(0, -'/dist/'.length) + '/';
        }
        scriptDirectory.search = '';
        scriptDirectory.hash = '';
        return scriptDirectory.href;
      }
    }
    return '';
  }

  function getPayloadMessage(payload) {
    if (!payload || typeof payload !== 'object') {
      return '';
    }

    if (typeof payload.detail === 'string' && payload.detail.trim()) {
      return payload.detail.trim();
    }

    if (typeof payload.error === 'string' && payload.error.trim()) {
      return payload.error.trim();
    }

    if (typeof payload.message === 'string' && payload.message.trim()) {
      return payload.message.trim();
    }

    return '';
  }

  async function parseJsonSafe(response) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  function createApiError({ response, payload, defaultMessage, cause } = {}) {
    const payloadMessage = getPayloadMessage(payload);
    const causeMessage = typeof cause?.message === 'string' ? cause.message.trim() : '';
    const fallbackMessage = defaultMessage || 'Request failed';
    const message = payloadMessage || causeMessage || fallbackMessage;

    const error = new Error(message);
    error.name = 'ApiError';
    error.isApiError = true;

    if (Number.isFinite(response?.status)) {
      error.status = response.status;
    }

    if (typeof cause !== 'undefined') {
      error.cause = cause;
    }

    return error;
  }

  function normalizeErrorMessage(error, fallbackMessage = 'An unexpected error occurred') {
    const message = typeof error?.message === 'string' && error.message.trim()
      ? error.message.trim()
      : fallbackMessage;

    if (error?.isApiError) {
      return `API error: ${message}`;
    }

    return message;
  }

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

  function ensureSharedStyles() {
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

  const listenersByControlId = new Map();
  const latestEventByControlId = new Map();

  function subscribeToControl(controlId, handler) {
    if (!controlId || typeof handler !== 'function') {
      return () => {};
    }

    let listeners = listenersByControlId.get(controlId);
    if (!listeners) {
      listeners = new Set();
      listenersByControlId.set(controlId, listeners);
    }

    listeners.add(handler);

    return () => {
      const existing = listenersByControlId.get(controlId);
      if (!existing) {
        return;
      }

      existing.delete(handler);
      if (existing.size === 0) {
        listenersByControlId.delete(controlId);
      }
    };
  }

  function publishControlEvent(controlId, event) {
    if (!controlId) {
      return;
    }

    latestEventByControlId.set(controlId, event);

    const listeners = listenersByControlId.get(controlId);
    if (!listeners) {
      return;
    }

    // Publish to a snapshot so subscribe/unsubscribe during a handler does not
    // mutate the current dispatch cycle and cause re-entrant loops.
    const snapshot = Array.from(listeners);
    snapshot.forEach((handler) => handler(event));
  }

  function getLatestControlEvent(controlId) {
    if (!controlId) {
      return undefined;
    }

    return latestEventByControlId.get(controlId);
  }

  function createControlsPanel(options = {}) {
    ensureSharedStyles();

    const label = options.label || 'Data options';
    const ariaLabel = options.ariaLabel || 'Toggle controls';
    const expanded = options.expanded !== false;
    const showToggle = options.showToggle !== false;

    const panel = document.createElement('div');
    panel.className = 'tanvis-controls';

    const header = document.createElement('div');
    header.className = 'tanvis-controls-header';
    panel.appendChild(header);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'tanvis-controls-toggle';
    toggle.setAttribute('aria-label', ariaLabel);
    toggle.setAttribute('aria-expanded', String(expanded));
    header.appendChild(toggle);

    const toggleIcon = document.createElement('span');
    toggleIcon.className = 'tanvis-controls-toggle-icon';
    toggleIcon.setAttribute('aria-hidden', 'true');
    toggleIcon.textContent = options.symbol ? options.symbol : '⚙';

    const toggleLabel = document.createElement('span');
    toggleLabel.className = 'tanvis-controls-toggle-label';
    toggleLabel.textContent = label;

    toggle.appendChild(toggleIcon);
    toggle.appendChild(toggleLabel);
    if (!showToggle) {
      toggle.style.display = 'none';
    }

    const body = document.createElement('div');
    body.className = 'tanvis-controls-group';
    body.hidden = !expanded;
    panel.appendChild(body);

    toggle.addEventListener('click', () => {
      const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
      const nextExpanded = !isExpanded;
      toggle.setAttribute('aria-expanded', String(nextExpanded));
      body.hidden = !nextExpanded;
    });

    return { panel, body, toggle };
  }

  function createRadioGroup(options) {
    const group = document.createElement('div');
    group.className = options.groupClassName || 'tanvis-controls-options';

    for (const option of options.items || []) {
      const label = document.createElement('label');
      label.className = options.optionClassName || 'tanvis-controls-option';

      const input = document.createElement('input');
      input.className = options.inputClassName || 'tanvis-controls-input';
      input.type = 'radio';
      input.name = options.name;
      input.value = option.value;
      input.checked = options.selectedValue === option.value;
      input.addEventListener('change', () => {
        if (!input.checked || typeof options.onChange !== 'function') {
          return;
        }

        options.onChange(option.value);
      });

      const text = document.createElement('span');
      text.className = options.textClassName || 'tanvis-controls-text';
      text.textContent = option.label;

      label.appendChild(input);
      label.appendChild(text);
      group.appendChild(label);
    }

    return group;
  }

  const REGION_CONTROL_LABELS = {
    gmlrc: 'GMLRC',
    lern: 'LERN',
    mb: 'MBB',
    record: 'RECORD'
  };

  function normalizeRegionSelectionValue(value) {
    const normalized = normalizeRegionContractValue(value);
    if (normalized === '') {
      return '';
    }

    return String(normalized);
  }

  function createRegionOptions(regions) {
    const values = Array.isArray(regions)
      ? regions
      : typeof regions === 'string'
        ? regions.split(/\s+/)
        : DEFAULT_CONTROL_REGION_VALUES;
    const seen = new Set();
    const options = [];

    for (const value of values) {
      const regionValue = typeof value === 'string' ? value.trim().toLowerCase() : '';
      if (!REGION_ATTRIBUTE_VALUES.includes(regionValue) || seen.has(regionValue)) {
        continue;
      }

      seen.add(regionValue);
      const normalized = normalizeRegionContractValue(regionValue);
      if (normalized === '') {
        options.push({ label: 'all', value: '' });
      } else if (typeof normalized === 'number') {
        options.push({ label: `vc${normalized}`, value: String(normalized) });
      } else {
        options.push({
          label: REGION_CONTROL_LABELS[regionValue] || normalized,
          value: normalized
        });
      }
    }

    return options.length > 0 ? options : createRegionOptions(DEFAULT_CONTROL_REGION_VALUES);
  }

  createRegionOptions(DEFAULT_CONTROL_REGION_VALUES);

  function createRegionControls({ element, selectedValue, regions, onRegionChange, body }) {
    const targetBody = body || createControlsPanel({
      label: 'Data options',
      ariaLabel: 'Toggle map controls'
    }).body;

    if (body) {
      body.dataset.tanvisControls = 'region';
    }

    const groupName = element?.id ? `${element.id}-region` : 'tanvis-control-block-region';
    const items = createRegionOptions(regions);
    const requestedValue = normalizeRegionSelectionValue(selectedValue);
    const selectedOption = items.find((item) => item.value === requestedValue)
      || items.find((item) => item.value === '')
      || items[0];
    const selectedRegion = normalizeRegionContractValue(selectedOption?.value ?? '');
    if (element?.dataset) {
      element.dataset.visRegion = selectedRegion === '' ? '' : String(selectedRegion);
    }

    const group = createRadioGroup({
      name: groupName,
      selectedValue: selectedOption?.value ?? '',
      items,
      onChange: (value) => {
        const normalizedRegion = normalizeRegionContractValue(value);

        if (element?.dataset) {
          element.dataset.visRegion = normalizedRegion === '' ? '' : String(normalizedRegion);
        }

        if (typeof onRegionChange === 'function') {
          onRegionChange(normalizedRegion);
        }
      }
    });

    targetBody.appendChild(group);

    return targetBody;
  }

  const transOptsSel = {
    // Different views for the three VCs in the Cheshire/Lancashire region
    // and a combined view for all of them together.
    'vc-all': {
      id: 'vc-all',
      caption: 'Cheshire Lancashire VCs',
      initZoom: 8,
      bounds: {
        xmin: 302500,
        ymin: 325000,
        xmax: 425000,
        ymax: 495000
      },
      centroid: {
        lat: 53.585317,
        lon: -2.549048
      }
    },
    'vc-58': {
      id: 'vc-58',
      caption: 'Cheshire (58)',
      initZoom: 9,
      bounds: {
        xmin: 305000,
        ymin: 325000,
        xmax: 425000,
        ymax: 415000
      },
      centroid: {
        lat: 53.225875,
        lon: -2.525714
      }
    },
    'vc-59': {
      id: 'vc-59',
      caption: 'South Lancashire (59)',
      initZoom: 9,
      bounds: {
        xmin: 315000,
        ymin: 375000,
        xmax: 405000,
        ymax: 455000
      },
      centroid: {
        lat: 53.629982,
        lon: -2.606334
      }
    },
    'vc-60': {
      id: 'vc-60',
      caption: 'West Lancashire (60)',
      initZoom: 9,
      bounds: {
        xmin: 315000,
        ymin: 415000,
        xmax: 385000,
        ymax: 495000
      },
      centroid: {
        lat: 53.988606,
        lon: -2.764047
      }
    },
    gmlrc: {
      id: 'gmlrc',
      caption: 'GMLRC',
      initZoom: 9,
      bounds: {
        xmin: 345000,
        ymin: 375000,
        xmax: 415000,
        ymax: 435000
      },
      centroid: {
        lat: 53.506187,
        lon: -2.319978
      }
    },
    lern: {
      id: 'lern',
      caption: 'LERN',
      initZoom: 9,
      bounds: {
        xmin: 295000,
        ymin: 385000,
        xmax: 405000,
        ymax: 495000
      },
      centroid: {
        lat: 53.860553,
        lon: -2.776605
      }
    },
    mb: {
      id: 'mb',
      caption: 'MB',
      initZoom: 9,
      bounds: {
        xmin: 295000,
        ymin: 365000,
        xmax: 375000,
        ymax: 435000
      },
      centroid: {
        lat: 53.514784,
        lon: -3.032553
      }
    },
    record: {
      id: 'record',
      caption: 'RECORD',
      initZoom: 9,
      bounds: {
        xmin: 285000,
        ymin: 325000,
        xmax: 415000,
        ymax: 415000
      },
      centroid: {
        lat: 53.247913,
        lon: -2.70987
      }
    }
  };

  const elementIdCounters = new Map();

  function assignElementId(element, prefix) {
    if (element?.id) {
      return element.id;
    }

    const current = elementIdCounters.get(prefix) || 0;
    const next = current + 1;
    elementIdCounters.set(prefix, next);
    element.id = `${prefix}-${next}`;
    return element.id;
  }

  function clearControlSubscription$9(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
  }

  function clearExpandResizeHandlers(element) {
    const cleanup = element?.__tanvisExpandCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisExpandCleanup;
  }

  function getEffectiveRegion$a(config) {
    if (!config.control) {
      return normalizeRegionContractValue(config.region);
    }

    if (typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function subscribeToRegionControl(controlId, handler) {
    return subscribeToControl(controlId, (event) => {
      if (!event || event.type !== 'region-change' || event.region === undefined || event.region === null) {
        return;
      }

      handler(event.region, event);
    });
  }

  function parseOptionalPositiveNumber(value) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return undefined;
    }

    return parsed;
  }

  function calculateHeightFromBounds(width, bounds) {
    if (width === undefined || !bounds) {
      return undefined;
    }

    const boxWidth = bounds.xmax - bounds.xmin;
    const boxHeight = bounds.ymax - bounds.ymin;
    if (boxWidth <= 0 || boxHeight <= 0) {
      return undefined;
    }

    return Math.round(width * (boxHeight / boxWidth));
  }

  function getConfiguredWidth(element, config) {
    const configuredWidth = parseOptionalPositiveNumber(config.width);

    if (config.expand !== true) {
      return configuredWidth;
    }

    return getParentWidth(element) ?? configuredWidth;
  }

  function getParentWidth(element) {
    return parseOptionalPositiveNumber(element?.parentElement?.clientWidth);
  }

  function attachExpandResizeHandlers(element, config, map, onResize) {
    const resizeAction = () => {
          resizeExpandedMap(element, config, map);
        };

    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined' && element.parentElement) {
      resizeObserver = new ResizeObserver(resizeAction);
      resizeObserver.observe(element.parentElement);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', resizeAction);
    }

    element.__tanvisExpandCleanup = () => {
      if (resizeObserver) {
        resizeObserver.disconnect();
      }

      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', resizeAction);
      }
    };
  }

  function resizeExpandedMap(element, config, map) {
    if (!map || typeof map.setSize !== 'function') {
      return;
    }

    const width = getParentWidth(element);
    const explicitHeight = parseOptionalPositiveNumber(config.height);
    const bounds = getRegionBounds(config.region);
    const height = explicitHeight ?? calculateHeightFromBounds(width, bounds);

    if (width === undefined || height === undefined) {
      return;
    }

    map.setSize(width, height);

    if (typeof map.invalidateSize === 'function') {
      map.invalidateSize();
    }
  }

  function resolveRegionSelectionKey(region) {
    const normalizedRegion = normalizeRegionContractValue(region);
    if (typeof normalizedRegion === 'number') {
      return `vc-${normalizedRegion}`;
    }

    if (typeof normalizedRegion === 'string') {
      const regionKey = normalizedRegion.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(transOptsSel, regionKey)) {
        return regionKey;
      }
    }

    return 'vc-all';
  }

  function getRegionBounds(region) {
    return transOptsSel[resolveRegionSelectionKey(region)]?.bounds;
  }

  function getRegionCentroid(region) {
    return transOptsSel[resolveRegionSelectionKey(region)]?.centroid;
  }

  function getRegionInitZoom(region) {
    return transOptsSel[resolveRegionSelectionKey(region)]?.initZoom ?? 10;
  }

  function getBrcAtlasGlobal() {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.brcatlas || null;
  }

  function renderStaticAtlasMap(element, config, options = {}) {
    clearExpandResizeHandlers(element);
    clearControlSubscription$9(element);

    const status = createVisStatusReporter(element);
    clearElement(element);
    status.showInfo('Loading...');

    try {
      const brcAtlas = getBrcAtlasGlobal();

      if (!brcAtlas || typeof brcAtlas.svgMap !== 'function') {
        throw new Error('BRC Atlas is not available. Include brcatlas.min.umd.js before Tanvis.');
      }

      const hasStylesheet = ensureStylesheetDependency(status, {
        libraryName: 'BRC Atlas',
        stylesheetHints: ['brcatlas.umd.css'],
        message: 'BRC Atlas stylesheet is missing. Include brcatlas.umd.css to ensure the static map is styled correctly.'
      });

      const idPrefix = options.idPrefix || 'tanvis-map';
      assignElementId(element, idPrefix);
      ensureMapTetradInfo$1(element);

      const effectiveRegion = getEffectiveRegion$a(config);
      const renderConfig = effectiveRegion === config.region
        ? config
        : {
            ...config,
            region: effectiveRegion
          };

      element.dataset.visRegion = renderConfig.region;

      //console.log('config', createStaticMapOptions(element, renderConfig, options));
      console.log('rendering static map for region:', renderConfig.region);
      const map = brcAtlas.svgMap(createStaticMapOptions(element, renderConfig, options));
      const instanceId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      map.__tanvisMapInstanceId = instanceId;
      map.__tanvisMapRegion = renderConfig.region;
      map.__tanvisMapElementId = element.id;
      console.log('[species-map] created static map instance', {
        instanceId,
        region: renderConfig.region,
        elementId: element.id
      });
      // pause execution to allow the map to render before continuing (for testing purposes)

      //await new Promise(resolve => setTimeout(resolve, 1000));

      if (map && typeof map.redrawMap === 'function') {
        console.log('[species-map] redraw static map instance', {
          instanceId,
          region: renderConfig.region,
          elementId: element.id
        });
        map.redrawMap();
      }

      if (renderConfig.control && options.subscribeToRegionControl !== false) {
        element.__tanvisControlCleanup = subscribeToRegionControl(renderConfig.control, (region) => {
          if (region === element.dataset.visRegion) {
            return;
          }

          element.dataset.visRegion = region;
          renderStaticAtlasMap(element, {
            ...renderConfig,
            region
          }, options);
        });
      }

      if (hasStylesheet) {
        status.clear();
      }
      return map;
    } catch (error) {
      clearElement(element);
      status.showError(normalizeErrorMessage(error, options.errorMessage || 'Failed to render static map'));
      return null;
    }
  }

  function createStaticMapOptions(element, config, options) {
    const includeHectads = config.hectads !== false;
    const shouldExpand = config.expand === true;
    const width = parseOptionalPositiveNumber(config.width);
    const explicitHeight = parseOptionalPositiveNumber(config.height);
    const selectedBounds = getRegionBounds(config.region);
    const height = explicitHeight ?? calculateHeightFromBounds(width, selectedBounds);

    const regionSelectionKey = resolveRegionSelectionKey(config.region);

    const basePath = resolveAssetBase();
   
    return {
      selector: `#${element.id}`,
      captionId: 'map-tetrad-info',
      transOptsControl: false,
      transOptsSel,
      transOptsKey: regionSelectionKey,
      boundaryGjson: `${basePath}data/vcs/simp-100/${regionSelectionKey}-100.geojson`,
      ...(height !== undefined ? { height } : {}),
      ...(shouldExpand ? { expand: true } : {}),
      ...(includeHectads
        ? { gridGjson: `${basePath}data/vcs/hectad-grids/${regionSelectionKey}-hectads.geojson` }
        : { gridLineStyle: 'none' }),
      mapTypesSel: options.mapTypesSel,
      mapTypesKey: options.mapTypesKey,
      ...(options.onclick ? { onclick: options.onclick } : {})
    };
  }

  function ensureMapTetradInfo$1(element) {
    if (typeof document === 'undefined') {
      return;
    }

    ensureSharedStyles();

    const parent = element?.parentElement;
    if (!parent) {
      return;
    }

    let info = document.getElementById('map-tetrad-info');
    if (!info) {
      info = document.createElement('div');
      info.id = 'map-tetrad-info';
    }

    info.setAttribute('data-placeholder', 'Tetrad information');
    ensureMapTetradInfoPlaceholderBehavior$1(info);
    parent.insertBefore(info, element);
  }

  function ensureMapTetradInfoPlaceholderBehavior$1(info) {
    if (!info) {
      return;
    }

    if (!info.__tanvisMapTetradInfoObserver) {
      const observer = new MutationObserver(() => {
        syncMapTetradInfoEmptyState$1(info);
      });

      observer.observe(info, {
        childList: true,
        subtree: true,
        characterData: true
      });

      info.__tanvisMapTetradInfoObserver = observer;
    }

    syncMapTetradInfoEmptyState$1(info);
  }

  function syncMapTetradInfoEmptyState$1(info) {
    const isEmpty = !String(info.textContent || '').trim();
    info.classList.toggle('tanvis-map-tetrad-info-empty', isEmpty);
  }

  const REGION_BOUNDARY_LAYER_NAME = 'Tanvis region boundary';
  const REGION_BOUNDARY_KEYS = new Set(['gmlrc', 'lern', 'mb', 'record']);

  function renderLeafletAtlasMap(element, config, options = {}) {
    clearExpandResizeHandlers(element);
    clearControlSubscription$9(element);

    const status = createVisStatusReporter(element);
    clearElement(element);
    status.showInfo('Loading...');

    try {
      const brcAtlas = getBrcAtlasGlobal();

      if (!brcAtlas || typeof brcAtlas.leafletMap !== 'function') {
        throw new Error('BRC Atlas is not available. Include brcatlas.min.umd.js before Tanvis.');
      }

      if (typeof window === 'undefined' || typeof window.L === 'undefined') {
        throw new Error('Leaflet is not available. Include leaflet.js before using the Tanvis Leaflet mapping.');
      }

      const hasStylesheet = ensureStylesheetDependency(status, {
        libraryName: 'Leaflet',
        stylesheetHints: ['leaflet.css'],
        message: 'Leaflet stylesheet is missing. Include leaflet.css to ensure the map is styled correctly.'
      });

      const idPrefix = options.idPrefix || 'tanvis-leaflet-map';
      assignElementId(element, idPrefix);
      ensureMapTetradInfo(element);

      const effectiveRegion = getEffectiveRegion$a(config);
      const renderConfig = effectiveRegion === config.region
        ? config
        : {
            ...config,
            region: effectiveRegion
          };

      element.dataset.visRegion = renderConfig.region;

      const map = brcAtlas.leafletMap(createLeafletMapOptions(element, renderConfig, options));

      if (renderConfig.expand === true) {
        attachExpandResizeHandlers(element, renderConfig, map);
      }

      panToRegionCentroid(renderConfig.region, map);
      let activeBoundaryRegion = updateRegionBoundary(
        map,
        renderConfig.region,
        renderConfig.boundaries === true,
        null
      );


      if (map && typeof map.redrawMap === 'function') {
        map.redrawMap();
      }

      if (renderConfig.control) {
        element.__tanvisControlCleanup = subscribeToRegionControl(renderConfig.control, (region) => {
          if (region === element.dataset.visRegion) {
            return;
          }

          element.dataset.visRegion = region;
          panToRegionCentroid(region, map);
          activeBoundaryRegion = updateRegionBoundary(
            map,
            region,
            renderConfig.boundaries === true,
            activeBoundaryRegion
          );
        });
      }

      if (hasStylesheet) {
        status.clear();
      }
      return map;
    } catch (error) {
      clearElement(element);
      status.showError(normalizeErrorMessage(error, options.errorMessage || 'Failed to render slippy map'));
      return null;
    }
  }

  function updateRegionBoundary(map, region, enabled, activeRegion) {
    const regionKey = enabled ? resolveRegionSelectionKey(region) : null;
    const nextRegion = REGION_BOUNDARY_KEYS.has(regionKey) ? regionKey : null;

    if (nextRegion === activeRegion) {
      return activeRegion;
    }

    if (typeof map?.addGeojsonLayer !== 'function' || typeof map?.removeGeojsonLayer !== 'function') {
      throw new Error('BRC Atlas GeoJSON layer methods are unavailable.');
    }

    if (activeRegion) {
      map.removeGeojsonLayer(REGION_BOUNDARY_LAYER_NAME);
    }

    if (!nextRegion) {
      return null;
    }

    map.addGeojsonLayer({
      name: REGION_BOUNDARY_LAYER_NAME,
      url: `${resolveAssetBase()}data/vcs/simp-100.wgs84/${nextRegion}-100.geojson`,
      style: {
        color: 'blue',
        weight: 3,
        opacity: 0.65,
        fillOpacity: 0
      }
    });

    return nextRegion;
  }

  function createLeafletMapOptions(element, config, options) {
    const width = getConfiguredWidth(element, config);
    const explicitHeight = parseOptionalPositiveNumber(config.height);
    const selectedBounds = getRegionBounds(config.region);
    const height = explicitHeight ?? calculateHeightFromBounds(width, selectedBounds);
    const showBoundaries = config.boundaries === true;

    return {
      selector: `#${element.id}`,
      captionId: 'map-tetrad-info',
      showVcs: showBoundaries,
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(options?.mapTypesSel ? { mapTypesSel: options.mapTypesSel } : {}),
      ...(options?.mapTypesKey ? { mapTypesKey: options.mapTypesKey } : {}),
      ...(options?.onclick ? { onclick: options.onclick } : {}),
      basemapConfigs: [
        {
          name: 'OpenStreetMap',
          type: 'tileLayer',
          selected: true,
          url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
          opts: {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          }
        },
        {
          name: 'OpenTopoMap',
          type: 'tileLayer',
          selected: false,
          url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
          opts: {
            maxZoom: 17,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)'
          }
        }
      ]
    };
  }

  function ensureMapTetradInfo(element) {
    if (typeof document === 'undefined') {
      return;
    }

    ensureSharedStyles();

    const parent = element?.parentElement;
    if (!parent) {
      return;
    }

    let info = document.getElementById('map-tetrad-info');
    if (!info) {
      info = document.createElement('div');
      info.id = 'map-tetrad-info';
    }

    info.setAttribute('data-placeholder', 'Tetrad information');
    ensureMapTetradInfoPlaceholderBehavior(info);
    parent.insertBefore(info, element);
  }

  function ensureMapTetradInfoPlaceholderBehavior(info) {
    if (!info) {
      return;
    }

    if (!info.__tanvisMapTetradInfoObserver) {
      const observer = new MutationObserver(() => {
        syncMapTetradInfoEmptyState(info);
      });

      observer.observe(info, {
        childList: true,
        subtree: true,
        characterData: true
      });

      info.__tanvisMapTetradInfoObserver = observer;
    }

    syncMapTetradInfoEmptyState(info);
  }

  function syncMapTetradInfoEmptyState(info) {
    const isEmpty = !String(info.textContent || '').trim();
    info.classList.toggle('tanvis-map-tetrad-info-empty', isEmpty);
  }

  function panToRegionCentroid(regionKey, map) {
    const centroid = getRegionCentroid(regionKey);
    const zoom = getRegionInitZoom(regionKey);
    const leafletMap = map?.lmap;

    if (!centroid || !leafletMap || typeof leafletMap.setView !== 'function') {
      return;
    }

    leafletMap.setView([centroid.lat, centroid.lon], zoom);
  }

  function logApiRequest(url, options = {}) {
    const method = (options?.method || 'GET').toUpperCase();
    console.info(`[api-request] ${method} ${url}`);
  }

  function normalizeNamePart(value) {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  function parseTaxonGroupDisplayNames(group) {
    const title = normalizeNamePart(group?.title);
    const friendly = normalizeNamePart(group?.friendly);

    if (friendly) {
      return {
        scientificName: title,
        vernacularName: friendly
      };
    }

    const match = title.match(/^(.*?)\s*\((.*?)\)$/);
    if (match) {
      const [, before, inside] = match;
      return {
        scientificName: normalizeNamePart(inside),
        vernacularName: normalizeNamePart(before)
      };
    }

    return {
      scientificName: title,
      vernacularName: title
    };
  }

  const LABEL_MODE_OPTIONS = [
    { label: 'Scientific', value: 'scientific' },
    { label: 'Vernacular', value: 'vernacular' }
  ];

  function createLanguageControls({ rootElement, body, state, onChange }) {
    if (!body) {
      return null;
    }

    const labelModeField = document.createElement('div');
    labelModeField.className = 'tanvis-controls-field tanvis-controls-gap-top';
    body.appendChild(labelModeField);

    const radioGroup = createRadioGroup({
      name: `${rootElement?.id || 'tanvis'}-taxon-group-label-mode`,
      selectedValue: state.labelMode,
      items: LABEL_MODE_OPTIONS,
      onChange: (value) => {
        state.labelMode = value;
        if (typeof onChange === 'function') {
          onChange(value);
        }
      }
    });

    labelModeField.appendChild(radioGroup);
    return labelModeField;
  }

  function createTaxonGroupControls({
    rootElement,
    apiBase,
    selectedValue = '',
    labelMode = 'scientific',
    loadToken,
    body,
    showSelector = true,
    showOrder = false,
    showFamily = false,
    showLabelMode = true
  }) {
    const initialGroupIdFromDataset = rootElement?.dataset?.visGroupid || '';
    const initialSelectedValue = selectedValue || initialGroupIdFromDataset || rootElement?.dataset?.visTaxonGroup || '';
    const initialLabelMode = rootElement?.dataset?.visTaxonGroupLabelMode || rootElement?.dataset?.visLanguage || labelMode || 'scientific';

    const targetBody = body || createControlsPanel({
      label: 'Taxon groups',
      ariaLabel: 'Toggle taxon group controls'
    }).body;

    if (body) {
      body.dataset.tanvisControls = 'taxon-groups';
    }

    const state = {
      groups: [],
      selectedValue: initialSelectedValue,
      labelMode: initialLabelMode,
      selectedOrderScientificName: '',
      selectedFamilyScientificName: ''
    };
    let higherTaxonChangeBatch = null;
    let groupOptionsLoaded = !showSelector;

    syncRootDataset();

    if (showOrder || showFamily || (showSelector && state.selectedValue)) {
      startHigherTaxonChangeBatch({
        orderPending: showOrder,
        familyPending: showFamily,
        groupPending: !groupOptionsLoaded
      });
      higherTaxonChangeBatch.changed = Boolean(state.selectedValue);
    }

    let selectField = null;
    let select = null;
    let orderControls = null;
    let familyControls = null;

    if (showSelector) {
      selectField = document.createElement('label');
      selectField.className = 'tanvis-controls-field tanvis-controls-gap-top';

      select = document.createElement('select');
      select.className = 'tanvis-controls-select';
      select.disabled = true;
      select.value = state.selectedValue;

      select.addEventListener('change', () => {
        state.selectedValue = select.value;
        state.selectedOrderScientificName = '';
        state.selectedFamilyScientificName = '';
        syncRootDataset();
        const batch = startHigherTaxonChangeBatch({
          orderPending: showOrder,
          familyPending: showFamily,
          groupPending: !groupOptionsLoaded
        });
        batch.changed = true;
        orderControls?.clearSelection();
        familyControls?.clearSelection();
        orderControls?.reload();
        familyControls?.reload();
        publishHigherTaxonChangeWhenReady(batch);
      });

      selectField.appendChild(select);
      targetBody.appendChild(selectField);
    }

    if (showOrder) {
      orderControls = createTaxonRankControls({
        rootElement,
        apiBase,
        body: targetBody,
        loadToken,
        state,
        rank: 'order',
        allLabel: 'All orders',
        onLoadComplete: () => onTaxonRankLoadComplete('order'),
        onSelectionChange: (scientificName, { automatic = false } = {}) => {
          const batch = automatic
            ? getOrStartHigherTaxonChangeBatch({ orderPending: true })
            : getOrStartHigherTaxonChangeBatch({ familyPending: showFamily });
          batch.changed = true;
          state.selectedOrderScientificName = scientificName;
          state.selectedFamilyScientificName = '';
          syncRootDataset();
          familyControls?.clearSelection();
          if (showFamily) {
            batch.familyPending = true;
            familyControls?.reload();
          }
          publishHigherTaxonChangeWhenReady(batch);
        }
      });
    }

    if (showFamily) {
      familyControls = createTaxonRankControls({
        rootElement,
        apiBase,
        body: targetBody,
        loadToken,
        state,
        rank: 'family',
        allLabel: 'All families',
        getOrderScientificName: () => state.selectedOrderScientificName,
        onLoadComplete: () => onTaxonRankLoadComplete('family'),
        onSelectionChange: (scientificName, { automatic = false } = {}) => {
          const batch = automatic
            ? getOrStartHigherTaxonChangeBatch({ familyPending: true })
            : getOrStartHigherTaxonChangeBatch();
          if (automatic) {
            batch.familyPending = true;
          }
          batch.changed = true;
          state.selectedFamilyScientificName = scientificName;
          syncRootDataset();
          publishHigherTaxonChangeWhenReady(batch);
        }
      });
    }

    const status = select ? createVisStatusReporter(targetBody) : null;
    status?.showInfo('Loading taxon groups...');

    if (showLabelMode) {
      createLanguageControls({
        rootElement,
        body: targetBody,
        state,
        onChange: (value) => {
          state.labelMode = value;
          syncRootDataset();
          renderOptions();
          publishLanguageChange();
        }
      });
    }

    renderOptions();

    if (select) {
      fetchTaxonGroups(apiBase)
        .then((groups) => {
          if (!isCurrentLoad()) {
            return;
          }

          state.groups = groups;
          groupOptionsLoaded = true;
          status.clear();
          select.disabled = false;
          renderOptions();
          onTaxonGroupOptionsLoaded();
        })
        .catch((error) => {
          if (!isCurrentLoad()) {
            return;
          }

          const groupChanged = state.selectedValue !== '';
          state.groups = [];
          groupOptionsLoaded = true;
          state.selectedValue = '';
          status.showError(`${normalizeErrorMessage(error, 'Unable to load taxon groups')}. Showing All groups only.`);
          select.disabled = false;
          renderOptions();
          if (groupChanged) {
            state.selectedOrderScientificName = '';
            state.selectedFamilyScientificName = '';
            syncRootDataset();
            const batch = startHigherTaxonChangeBatch({
              orderPending: showOrder,
              familyPending: showFamily
            });
            batch.changed = true;
            orderControls?.clearSelection();
            familyControls?.clearSelection();
            orderControls?.reload();
            familyControls?.reload();
            publishHigherTaxonChangeWhenReady(batch);
          }
          onTaxonGroupOptionsLoaded();
        });
    }

    return targetBody;

    function renderOptions() {
      if (!select) {
        syncRootDataset();
        return;
      }

      const previousSelectedValue = state.selectedValue;
      const currentSelectedValue = state.selectedValue;
      select.innerHTML = '';

      const allOption = document.createElement('option');
      allOption.value = '';
      allOption.textContent = 'All groups';
      select.appendChild(allOption);

      const visibleGroups = state.groups.filter((group) => (
        typeof group?.friendly === 'string' && group.friendly.trim()
      ));
      const groupOptions = visibleGroups.map((group) => {
        return { group, displayName: getTaxonGroupDisplayName(group, state.labelMode) };
      });

      if (state.labelMode === 'vernacular') {
        groupOptions.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' }));
      }

      for (const { group, displayName } of groupOptions) {
        const option = document.createElement('option');
        option.value = group.external_key;
        option.textContent = displayName;
        select.appendChild(option);
      }

      if (state.groups.length > 0 && !visibleGroups.some((group) => group.external_key === currentSelectedValue)) {
        state.selectedValue = '';
        select.value = '';
      } else {
        select.value = currentSelectedValue;
      }

      syncRootDataset();
      if (previousSelectedValue !== state.selectedValue) {
        state.selectedOrderScientificName = '';
        state.selectedFamilyScientificName = '';
        syncRootDataset();
        const batch = startHigherTaxonChangeBatch({
          orderPending: showOrder,
          familyPending: showFamily,
          groupPending: !groupOptionsLoaded
        });
        batch.changed = true;
        orderControls?.clearSelection();
        familyControls?.clearSelection();
        orderControls?.reload();
        familyControls?.reload();
        publishHigherTaxonChangeWhenReady(batch);
      }
    }

    function syncRootDataset() {
      if (!rootElement?.dataset) {
        return;
      }

      rootElement.dataset.visTaxonGroup = state.selectedValue;
      rootElement.dataset.visTaxonGroupLabelMode = state.labelMode;
      rootElement.dataset.visLanguage = state.labelMode;
      rootElement.dataset.visTaxonGroupNameMode = state.labelMode;
      rootElement.dataset.visTaxonOrder = state.selectedOrderScientificName;
      rootElement.dataset.visTaxonFamily = state.selectedFamilyScientificName;
      rootElement.dataset.visTaxonGroupName = getSelectedTaxonGroupDisplayName();
    }

    function publishHigherTaxonChange() {
      if (!rootElement?.id) {
        return;
      }

      publishControlEvent(rootElement.id, {
        type: 'higher-taxon-change',
        taxonGroup: state.selectedValue,
        taxonOrder: state.selectedOrderScientificName,
        taxonFamily: state.selectedFamilyScientificName,
        taxonGroupName: getSelectedTaxonGroupDisplayName()
      });
    }

    function startHigherTaxonChangeBatch({
      orderPending = false,
      familyPending = false,
      groupPending = false
    } = {}) {
      higherTaxonChangeBatch = {
        orderPending,
        familyPending,
        groupPending,
        published: false,
        changed: false
      };
      return higherTaxonChangeBatch;
    }

    function getOrStartHigherTaxonChangeBatch(pendingRanks) {
      if (!higherTaxonChangeBatch || higherTaxonChangeBatch.published) {
        return startHigherTaxonChangeBatch(pendingRanks);
      }

      return higherTaxonChangeBatch;
    }

    function publishHigherTaxonChangeWhenReady(batch) {
      if (batch !== higherTaxonChangeBatch
        || batch.published
        || batch.orderPending
        || batch.familyPending
        || batch.groupPending) {
        return;
      }

      batch.published = true;
      if (batch.changed) {
        publishHigherTaxonChange();
      }
    }

    function onTaxonRankLoadComplete(rank) {
      if (!higherTaxonChangeBatch || higherTaxonChangeBatch.published) {
        return;
      }

      higherTaxonChangeBatch[`${rank}Pending`] = false;
      publishHigherTaxonChangeWhenReady(higherTaxonChangeBatch);
    }

    function onTaxonGroupOptionsLoaded() {
      if (!higherTaxonChangeBatch || higherTaxonChangeBatch.published) {
        return;
      }

      higherTaxonChangeBatch.groupPending = false;
      publishHigherTaxonChangeWhenReady(higherTaxonChangeBatch);
    }

    function getSelectedTaxonGroupDisplayName() {
      const selectedGroup = state.groups.find((group) => group?.external_key === state.selectedValue);
      return selectedGroup
        ? getTaxonGroupDisplayName(selectedGroup, state.labelMode)
        : '';
    }

    function publishLanguageChange() {
      if (!rootElement?.id) {
        return;
      }

      publishControlEvent(rootElement.id, {
        type: 'language-change',
        labelMode: state.labelMode
      });
    }

    function isCurrentLoad() {
      if (!rootElement) {
        return true;
      }

      return rootElement.__tanvisControlBlockLoadToken === loadToken;
    }
  }

  function getTaxonGroupDisplayName(group, labelMode) {
    const parsedNames = parseTaxonGroupDisplayNames(group);
    return labelMode === 'vernacular'
      ? (parsedNames.vernacularName || parsedNames.scientificName || group.external_key)
      : (parsedNames.scientificName || parsedNames.vernacularName || group.external_key);
  }

  function createTaxonRankControls({
    rootElement,
    apiBase,
    body,
    loadToken,
    state,
    rank,
    allLabel,
    onSelectionChange,
    onLoadComplete,
    getOrderScientificName
  }) {
    const pluralRank = rank === 'family' ? 'families' : `${rank}s`;
    const displayRank = rank.charAt(0).toUpperCase() + rank.slice(1);
    const field = document.createElement('div');
    field.className = 'tanvis-controls-field tanvis-controls-gap-top';
    field.dataset.tanvisControls = rank;

    const select = document.createElement('select');
    select.className = 'tanvis-controls-select';
    select.setAttribute('aria-label', displayRank);
    if (rootElement?.id) {
      select.id = `${rootElement.id}-${rank}`;
    }
    select.disabled = true;
    field.appendChild(select);
    body.appendChild(field);
    select.addEventListener('change', () => {
      const selectedScientificName = select.value
        ? normalizeScientificName(select.selectedOptions[0]?.textContent)
        : '';
      onSelectionChange?.(selectedScientificName, { automatic: false });
    });

    const status = createVisStatusReporter(field);
    let taxa = [];
    let requestToken = 0;

    const renderOptions = () => {
      const selectedValue = select.value;
      select.replaceChildren();

      const allOption = document.createElement('option');
      allOption.value = '';
      allOption.textContent = allLabel;
      select.appendChild(allOption);

      for (const taxon of taxa) {
        const scientificName = normalizeScientificName(taxon?.scientific_name);
        if (!scientificName) {
          continue;
        }

        const option = document.createElement('option');
        option.value = String(taxon?.taxon_identifier || taxon?.identifier || taxon?.id || scientificName);
        option.textContent = scientificName;
        select.appendChild(option);
      }

      select.value = selectedValue;
      if (select.options.length === 2) {
        const onlyOption = select.options[1];
        if (select.value !== onlyOption.value) {
          select.value = onlyOption.value;
          onSelectionChange?.(normalizeScientificName(onlyOption.textContent), { automatic: true });
        }
      } else if (selectedValue && !select.value) {
        onSelectionChange?.('', { automatic: true });
      }
    };

    const reload = () => {
      const currentRequestToken = ++requestToken;
      taxa = [];
      select.disabled = true;
      renderOptions();
      status.showInfo(`Loading ${pluralRank}...`);

      fetchTaxaByRank(
        apiBase,
        state.selectedValue,
        rank,
        pluralRank,
        getOrderScientificName?.() || ''
      )
        .then((nextTaxa) => {
          if (!isCurrentLoad() || requestToken !== currentRequestToken) {
            return;
          }

          taxa = nextTaxa;
          status.clear();
          select.disabled = false;
          renderOptions();
          onLoadComplete?.();
        })
        .catch((error) => {
          if (!isCurrentLoad() || requestToken !== currentRequestToken) {
            return;
          }

          taxa = [];
          status.showError(`${normalizeErrorMessage(error, `Unable to load ${pluralRank}`)}. Showing ${allLabel} only.`);
          select.disabled = false;
          renderOptions();
          onLoadComplete?.();
        });
    };

    const isCurrentLoad = () => !rootElement
      || rootElement.__tanvisControlBlockLoadToken === loadToken;

    renderOptions();
    reload();

    return {
      reload,
      clearSelection: () => {
        select.value = '';
      }
    };
  }

  function normalizeScientificName(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  async function fetchTaxonGroups(apiBase) {
    const resourceUrl = resolveResourceUrl$8(apiBase, 'taxon-groups');
    const payload = await fetchJson$c(resourceUrl.toString(), 'Failed to load taxon groups');
    return getListData$7(payload);
  }

  async function fetchTaxaByRank(apiBase, groupId, rank, pluralRank, orderScientificName = '') {
    const resourceUrl = resolveResourceUrl$8(apiBase, 'taxa');
    const include = rank === 'family' && orderScientificName
      ? 'parent-taxa,taxon-rank'
      : groupId
        ? 'taxon-group,taxon-rank'
        : 'taxon-rank';
    resourceUrl.searchParams.set('include', include);
    resourceUrl.searchParams.set('taxon_rank__rank[eq]', rank);
    if (groupId && !(rank === 'family' && orderScientificName)) {
      resourceUrl.searchParams.set('taxon_group__external_key[eq]', groupId);
    }
    if (rank === 'family' && orderScientificName) {
      resourceUrl.searchParams.set('order__scientific_name', orderScientificName);
    }

    const payload = await fetchJson$c(resourceUrl.toString(), `Failed to load ${pluralRank}`);
    return getListData$7(payload);
  }

  function resolveResourceUrl$8(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$c(url, defaultErrorMessage) {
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

  function getListData$7(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  const SPECIES_SEARCH_DEBOUNCE_MS = 300;
  const SPECIES_SEARCH_LIMIT = 100;

  function createSpeciesSearchControls({ rootElement, apiBase, body, loadToken }) {
    if (!body) {
      return null;
    }

    const panel = document.createElement('div');
    panel.className = 'tanvis-controls-field tanvis-controls-gap-top';
    panel.dataset.tanvisControls = 'species-selector';

    const searchMode = rootElement?.dataset?.visTaxonGroupLabelMode === 'vernacular' ? 'vernacular' : 'scientific';
    const label = document.createElement('label');
    label.className = 'tanvis-controls-label';

    const input = document.createElement('input');
    input.className = 'tanvis-controls-text-input tanvis-species-search-input';
    input.type = 'text';
    input.placeholder = getSearchPlaceholder(searchMode);
    input.autocomplete = 'off';

    const results = document.createElement('div');
    results.className = 'tanvis-species-search-results';

    const status = createVisStatusReporter(panel);
    const searchState = {
      query: '',
      searchMode,
      activeRequestToken: 0,
      taxonFilter: getTaxonSearchFilter(rootElement)
    };

    label.appendChild(input);
    panel.appendChild(label);
    panel.appendChild(results);
    body.appendChild(panel);

    let debounceTimer = null;

    input.addEventListener('input', () => {
      const nextQuery = input.value.trim();
      searchState.query = nextQuery;
      status.clear();

      if (!nextQuery) {
        clearResults();
        searchState.activeRequestToken += 1;
        return;
      }

      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      debounceTimer = setTimeout(() => {
        queueSearch(nextQuery);
      }, SPECIES_SEARCH_DEBOUNCE_MS);
    });

    const syncSearchModeFromRoot = () => {
      const nextMode = rootElement?.dataset?.visTaxonGroupLabelMode === 'vernacular' ? 'vernacular' : 'scientific';
      const nextTaxonFilter = getTaxonSearchFilter(rootElement);
      const searchModeChanged = searchState.searchMode !== nextMode;
      const taxonFilterChanged = !areTaxonFiltersEqual(searchState.taxonFilter, nextTaxonFilter);

      if (searchModeChanged) {
        searchState.searchMode = nextMode;
        input.placeholder = getSearchPlaceholder(nextMode);
      }

      searchState.taxonFilter = nextTaxonFilter;
      if ((searchModeChanged || taxonFilterChanged) && searchState.query.trim()) {
        queueSearch(searchState.query);
      }
    };

    if (rootElement) {
      rootElement.addEventListener('change', syncSearchModeFromRoot);
    }

    function queueSearch(query) {
      const currentRequestToken = ++searchState.activeRequestToken;
      const searchField = searchState.searchMode === 'vernacular'
        ? 'taxon__vernacular_name'
        : 'taxon__scientific_name';
      const taxonFilter = getTaxonSearchFilter(rootElement);

      fetchSuggestedTaxa({
        apiBase,
        query,
        searchField,
        sortField: searchState.searchMode === 'vernacular' ? 'taxon__vernacular_name' : 'taxon__scientific_name',
        taxonFilter
      }).then((taxa) => {
        if (!isCurrentLoad() || searchState.activeRequestToken !== currentRequestToken) {
          return;
        }

        renderResults(taxa);
      }).catch((error) => {
        if (!isCurrentLoad() || searchState.activeRequestToken !== currentRequestToken) {
          return;
        }

        status.showError(normalizeErrorMessage(error, 'Unable to search species'));
        clearResults();
      });
    }

    function renderResults(taxa) {
      clearResults();

      if (!Array.isArray(taxa) || taxa.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'tanvis-species-search-empty';
        emptyState.textContent = '';
        results.appendChild(emptyState);
        return;
      }

      const list = document.createElement('ul');
      list.className = 'tanvis-species-search-list';

      taxa.slice(0, SPECIES_SEARCH_LIMIT).forEach((taxon) => {
        const item = document.createElement('li');
        item.className = 'tanvis-species-search-item';

        const option = document.createElement('div');
        option.className = 'tanvis-species-search-result';
        option.innerHTML = formatTaxonLabel(taxon);
        option.tabIndex = 0;
        option.role = 'button';
        option.addEventListener('click', () => {
          const speciesId = taxon.taxon_identifier || taxon.identifier || taxon.id || '';
          if (!speciesId) {
            return;
          }

          input.value = '';
          searchState.query = '';
          clearResults();
          searchState.activeRequestToken += 1;
          if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
          }
          status.clear();

          const event = new CustomEvent('taxon-identified', {
            detail: { speciesId },
            bubbles: true,
            cancelable: true
          });

          rootElement?.dispatchEvent?.(event);
        });
        option.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            option.click();
          }
        });

        item.appendChild(option);
        list.appendChild(item);
      });

      results.appendChild(list);
    }

    function clearResults() {
      results.innerHTML = '';
    }

    function formatTaxonLabel(taxon) {
      const scientificName = taxon.taxon__scientific_name || taxon.scientific_name || taxon.scientificName || '';
      const vernacularName = taxon.taxon__vernacular_name || taxon.vernacular_name || taxon.vernacularName || '';
      if (searchState.searchMode === 'vernacular' && vernacularName) {
        return `${vernacularName}${scientificName ? ` <em>(${escapeHtml(scientificName)})</em>` : ''}`;
      }

      if (scientificName) {
        return `<em>${escapeHtml(scientificName)}</em>`;
      }

      return escapeHtml(vernacularName || taxon.taxon_identifier || taxon.identifier || taxon.id || 'Unknown species');
    }

    function escapeHtml(value) {
      return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
    }

    function getSearchPlaceholder(mode) {
      return mode === 'vernacular'
        ? 'Type vernacular name...'
        : 'Type scientific name...';
    }

    function isCurrentLoad() {
      if (!rootElement) {
        return true;
      }

      return rootElement.__tanvisControlBlockLoadToken === loadToken;
    }

    return panel;
  }

  async function fetchSuggestedTaxa({ apiBase, query, searchField, sortField, taxonFilter }) {
    if (!query) {
      return [];
    }

    const resourceUrl = resolveResourceUrl$7(apiBase, 'taxon-stats');
    const url = new URL(resourceUrl.toString());
    url.searchParams.set(`${searchField}[contains]`, query);
    url.searchParams.set('sort', sortField);
    url.searchParams.set('include', taxonFilter.include);
    url.searchParams.set('occurrences_count[gte]', '1');
    url.searchParams.set('higher_geography_identifier[eq]', 'null');
    if (taxonFilter.field) {
      url.searchParams.set(taxonFilter.field, taxonFilter.value);
    }
    url.searchParams.set('limit', String(SPECIES_SEARCH_LIMIT));

    const payload = await fetchJson$b(url.toString(), 'Failed to search taxon stats');
    return getListData$6(payload);
  }

  function resolveResourceUrl$7(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  function getTaxonSearchFilter(rootElement) {
    const familyName = rootElement?.dataset?.visTaxonFamily || '';
    if (familyName) {
      return {
        field: 'family__scientific_name',
        value: familyName,
        include: 'taxon,parent-taxa'
      };
    }

    const orderName = rootElement?.dataset?.visTaxonOrder || '';
    if (orderName) {
      return {
        field: 'order__scientific_name',
        value: orderName,
        include: 'taxon,parent-taxa'
      };
    }

    const taxonGroupExternalKey = rootElement?.dataset?.visTaxonGroup || '';
    if (taxonGroupExternalKey) {
      return {
        field: 'taxon_group__external_key[eq]',
        value: taxonGroupExternalKey,
        include: 'taxon,taxon-group'
      };
    }

    return {
      field: '',
      value: '',
      include: 'taxon'
    };
  }

  function areTaxonFiltersEqual(left, right) {
    return left.field === right.field
      && left.value === right.value
      && left.include === right.include;
  }

  async function fetchJson$b(url, defaultErrorMessage) {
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

  function getListData$6(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  const MIN_YEAR = 1600;
  const DEFAULT_START_YEAR = 2000;

  function createYearRangeControls({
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

  const DEFAULT_API_BASE = 'https://tanhub.northwestinvertebrates.org.uk/api/v1';

  // Hosts (e.g. the WordPress plugin) can override the default with window.Tanvis.config.apiBase.
  function resolveApiBase() {
    const override = typeof window !== 'undefined' ? window.Tanvis?.config?.apiBase : undefined;
    return typeof override === 'string' && override ? override : DEFAULT_API_BASE;
  }

  const CONTROL_ELEMENT_TOKENS = new Set([
    'region',
    'groups',
    'order',
    'family',
    'language',
    'species',
    'start-year',
    'end-year'
  ]);

  function createControlBlockAdapter() {
    return {
      name: 'control-block',
      render(element, config) {

        const loadToken = (element.__tanvisControlBlockLoadToken || 0) + 1;
        element.__tanvisControlBlockLoadToken = loadToken;

        clearElement(element);

        const visibleControls = parseVisibleControls(config.controlElements ?? element?.dataset?.visControlElements);

        const { panel, body } = createControlsPanel({
          label: 'Data options',
          ariaLabel: 'Toggle data controls',
          expanded: config.showDataOptsExpanded === true,
          showToggle: config.showDataOptsToggle !== false
        });
        panel.dataset.tanvisControls = 'data-options';
        element.appendChild(panel);

        if (visibleControls.has('region')) {
          createRegionControls({
            element,
            selectedValue: config.region,
            regions: config.regions,
            body,
            onRegionChange: (value) => {
              publishControlEvent(element.id, {
                type: 'region-change',
                region: normalizeRegionContractValue(value)
              });
            }
          });
        }

        if (visibleControls.has('start-year') || visibleControls.has('end-year')) {
          createYearRangeControls({
            rootElement: element,
            body,
            showStartYear: visibleControls.has('start-year'),
            showEndYear: visibleControls.has('end-year')
          });
        }

        if (visibleControls.has('groups') || visibleControls.has('order') || visibleControls.has('family') || visibleControls.has('language')) {
          createTaxonGroupControls({
            rootElement: element,
            apiBase: resolveApiBase(),
            selectedValue: config.groupId || '',
            labelMode: config.language || 'scientific',
            body,
            loadToken,
            showSelector: visibleControls.has('groups'),
            showOrder: visibleControls.has('order'),
            showFamily: visibleControls.has('family'),
            showLabelMode: visibleControls.has('language')
          });
        }

        if (visibleControls.has('species')) {
          createSpeciesSearchControls({
            rootElement: element,
            apiBase: resolveApiBase(),
            body,
            loadToken
          });
        }

        if (visibleControls.has('region')) {
          publishControlEvent(element.id, {
            type: 'region-change',
            region: normalizeRegionContractValue(element.dataset.visRegion)
          });
        }
      }
    };
  }

  function parseVisibleControls(value) {
    if (typeof value !== 'string') {
      return new Set(['region', 'groups', 'order', 'family', 'language', 'species']);
    }

    const controls = value.split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => CONTROL_ELEMENT_TOKENS.has(token));

    return new Set(controls.length > 0 ? controls : ['region', 'groups', 'order', 'family', 'language', 'species']);
  }

  const controlBlockAdapter = createControlBlockAdapter();

  function renderControlBlock(element, config) {
    controlBlockAdapter.render(element, config);
  }

  function createSpeciesIdentifierAdapter() {
    return {
      name: 'species-identifier',
      render(element, config) {
        clearElement(element);

        const loadToken = (element.__tanvisSpeciesIdentifierLoadToken || 0) + 1;
        element.__tanvisSpeciesIdentifierLoadToken = loadToken;

        const cleanup = element.__tanvisSpeciesIdentifierLoadCleanup;
        if (typeof cleanup === 'function') {
          cleanup();
        }
        delete element.__tanvisSpeciesIdentifierLoadCleanup;

        const speciesId = resolveSelectedSpeciesId(config);
        if (!speciesId) {
          return;
        }

        const emitSelection = () => {
          if (element.__tanvisSpeciesIdentifierLoadToken !== loadToken) {
            return;
          }

          const event = new CustomEvent('taxon-identified', {
            detail: { speciesId },
            bubbles: true,
            cancelable: true
          });

          element.dispatchEvent(event);
        };

        if (document.readyState === 'complete') {
          setTimeout(emitSelection, 0);
          return;
        }

        const onWindowLoad = () => {
          emitSelection();
        };

        window.addEventListener('load', onWindowLoad, { once: true });
        element.__tanvisSpeciesIdentifierLoadCleanup = () => {
          window.removeEventListener('load', onWindowLoad);
        };
      }
    };
  }

  function resolveSelectedSpeciesId(config) {
    const queryTaxonId = getTaxonIdFromQuery();
    if (queryTaxonId !== undefined) {
      return normalizeSpeciesId(queryTaxonId);
    }

    return normalizeSpeciesId(config?.taxonId);
  }

  function getTaxonIdFromQuery() {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const params = new URLSearchParams(window.location.search || '');
    if (!params.has('taxon-id')) {
      return undefined;
    }

    return params.get('taxon-id');
  }

  function normalizeSpeciesId(value) {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  const speciesIdentifierAdapter = createSpeciesIdentifierAdapter();

  function renderSpeciesIdentifier(element, config) {
    speciesIdentifierAdapter.render(element, config);
  }

  const DATA_PROVIDERS_UPDATED_EVENT = 'data-providers-updated';

  function createDataProvidersAdapter() {
    return {
      name: 'data-providers',
      render(element, config) {
        clearProviderSourceSubscription(element);

        const status = createVisStatusReporter(element);
        const content = ensureContentStructure$5(element);
        content.replaceChildren();

        const providerSourceId = normalizeValue$6(config?.providerSource)
          || normalizeValue$6(element?.dataset?.visProviderSource);
        if (!providerSourceId) {
          status.showError('Set data-vis-provider-source to the id of a species map.');
          return;
        }

        if (typeof document === 'undefined') {
          status.showError('Cannot find the species map source outside a document.');
          return;
        }

        const providerSource = document.getElementById(providerSourceId);
        if (!providerSource) {
          status.showError(`Species map source "${providerSourceId}" was not found.`);
          return;
        }

        if (providerSource.dataset.visType !== 'species-map') {
          status.showError(`Provider source "${providerSourceId}" must reference a species-map visualisation.`);
          return;
        }

        const fontSize = normalizeValue$6(config?.fontSize);
        const providerStyle = config?.providerStyle === 'bullet' ? 'bullet' : 'comma';
        const onDataProvidersUpdated = (event) => {
          const eventProviders = event?.detail?.dataProviders;
          const dataProviders = Array.isArray(eventProviders)
            ? eventProviders
            : providerSource.__tanvisSpeciesMapDataProviders;
          renderDataProviders$1(content, dataProviders, fontSize, providerStyle);
        };

        providerSource.addEventListener(DATA_PROVIDERS_UPDATED_EVENT, onDataProvidersUpdated);
        element.__tanvisDataProvidersSourceCleanup = () => {
          providerSource.removeEventListener(DATA_PROVIDERS_UPDATED_EVENT, onDataProvidersUpdated);
        };

        status.clear();
        renderDataProviders$1(content, providerSource.__tanvisSpeciesMapDataProviders, fontSize, providerStyle);
      }
    };
  }

  function renderDataProviders$1(content, providers, fontSize, providerStyle) {
    const doc = content.ownerDocument;
    content.style.fontSize = fontSize;

    const label = doc.createElement('span');
    label.dataset.tanvisDataProviders = 'label';
    label.textContent = 'Data providers:';

    const dataProviders = normalizeProviders(providers);
    if (dataProviders.length === 0) {
      const emptyState = doc.createElement('span');
      emptyState.dataset.tanvisDataProviders = 'empty';
      emptyState.textContent = 'No data providers available.';
      content.replaceChildren(label, doc.createTextNode(' '), emptyState);
      return;
    }

    if (providerStyle === 'bullet') {
      const list = doc.createElement('ul');
      list.dataset.tanvisDataProviders = 'list';

      for (const provider of dataProviders) {
        const item = doc.createElement('li');
        item.textContent = provider;
        list.appendChild(item);
      }

      content.replaceChildren(label, list);
      return;
    }

    const commaList = doc.createElement('span');
    commaList.dataset.tanvisDataProviders = 'comma';
    commaList.textContent = dataProviders.join(', ');
    content.replaceChildren(label, doc.createTextNode(' '), commaList);
  }

  function normalizeProviders(providers) {
    if (!Array.isArray(providers)) {
      return [];
    }

    return [...new Set(
      providers
        .filter((provider) => typeof provider === 'string')
        .map((provider) => provider.trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));
  }

  function ensureContentStructure$5(element) {
    if (element.__tanvisDataProvidersContent?.isConnected) {
      return element.__tanvisDataProvidersContent;
    }

    clearElement(element);

    const doc = element?.ownerDocument || document;
    const content = doc.createElement('div');
    content.dataset.tanvisDataProviders = 'content';
    element.appendChild(content);
    element.__tanvisDataProvidersContent = content;
    return content;
  }

  function clearProviderSourceSubscription(element) {
    const cleanup = element?.__tanvisDataProvidersSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisDataProvidersSourceCleanup;
  }

  function normalizeValue$6(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  const dataProvidersAdapter = createDataProvidersAdapter();

  function renderDataProviders(element, config) {
    dataProvidersAdapter.render(element, config);
  }

  const SAFE_PROTOCOLS = new Set(['http:', 'https:']);

  function createLinkColumn(entry) {
    const [title, text, urlTemplate, target] = entry.split('^^');

    return {
      title,
      field: 'speciesId',
      headerSort: false,
      formatter: (cell) => {
        const rowData = cell.getRow().getData();
        const tokens = [
          ['<tvk>', rowData.taxonScientificNameIdentifier],
          ['<tid>', rowData.speciesId]
        ];
        let href = urlTemplate;

        for (const [token, identifier] of tokens) {
          if (!href.includes(token)) {
            continue;
          }
          if (identifier === undefined || identifier === null || identifier === '') {
            return '';
          }
          href = href.replaceAll(token, encodeURIComponent(String(identifier)));
        }

        let parsed;
        try {
          parsed = new URL(href, window.location.href);
        } catch {
          return '';
        }
        if (!SAFE_PROTOCOLS.has(parsed.protocol)) {
          return '';
        }

        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.textContent = text;
        if (target !== undefined) {
          anchor.target = target;
        }
        anchor.rel = 'noopener';
        // Stop the click from also triggering the row's taxon-identified selection.
        anchor.addEventListener('click', (event) => event.stopPropagation());
        return anchor;
      }
    };
  }

  // Returns Tabulator column definitions for a '^^^'-separated list of 'Title^^Text^^URL' links.
  function createLinkColumns(linkValue) {
    if (typeof linkValue !== 'string' || !linkValue) {
      return [];
    }

    return linkValue.split('^^^').map((entry) => entry.trim()).filter(Boolean).map(createLinkColumn);
  }

  const TAXON_GROUP_FILTER_KEY = 'taxon_group__external_key[eq]';
  const TAXON_ORDER_FILTER_KEY = 'order__scientific_name[eq]';
  const TAXON_FAMILY_FILTER_KEY = 'family__scientific_name[eq]';

  function getEffectiveTaxonFilter$1(config) {
    const controlElement = config?.control && typeof document !== 'undefined'
      ? document.getElementById(config.control)
      : null;

    const controlSelections = [
      ['visTaxonFamily', 'taxonFamily', TAXON_FAMILY_FILTER_KEY],
      ['visTaxonOrder', 'taxonOrder', TAXON_ORDER_FILTER_KEY],
      ['visTaxonGroup', 'taxonGroup', TAXON_GROUP_FILTER_KEY]
    ];

    for (const [datasetName, eventProperty, key] of controlSelections) {
      const value = getControlTaxonValue(config, controlElement, datasetName, eventProperty);
      if (value) {
        return { key, value };
      }
    }

    const configuredSelections = [
      [config?.familyName, TAXON_FAMILY_FILTER_KEY],
      [config?.orderName, TAXON_ORDER_FILTER_KEY],
      [config?.groupId, TAXON_GROUP_FILTER_KEY]
    ];

    for (const [value, key] of configuredSelections) {
      const normalizedValue = normalizeTaxonFilterValue$1(value);
      if (normalizedValue) {
        return { key, value: normalizedValue };
      }
    }

    return null;
  }

  function getTaxonGroupExternalKey(taxonFilter) {
    return taxonFilter?.key === TAXON_GROUP_FILTER_KEY ? taxonFilter.value : '';
  }

  function getTaxonFilterIdentity(taxonFilter) {
    return taxonFilter ? `${taxonFilter.key}:${taxonFilter.value}` : '';
  }

  function getHigherTaxonSummaryParts(taxonFilter, taxonGroupName = '') {
    if (taxonFilter?.key === TAXON_FAMILY_FILTER_KEY) {
      return [' for family ', { emphasis: taxonFilter.value }];
    }
    if (taxonFilter?.key === TAXON_ORDER_FILTER_KEY) {
      return [' for order ', { emphasis: taxonFilter.value }];
    }
    if (getTaxonGroupExternalKey(taxonFilter) && taxonGroupName) {
      return [' for taxon group ', { emphasis: taxonGroupName }];
    }
    return [];
  }

  function getControlTaxonValue(config, controlElement, datasetName, eventProperty) {
    if (controlElement
      && Object.prototype.hasOwnProperty.call(controlElement.dataset, datasetName)) {
      return normalizeTaxonFilterValue$1(controlElement.dataset[datasetName]);
    }

    const latestEvent = config?.control ? getLatestControlEvent(config.control) : null;
    if (latestEvent?.type === 'higher-taxon-change' && latestEvent[eventProperty] !== undefined) {
      return normalizeTaxonFilterValue$1(latestEvent[eventProperty]);
    }

    return '';
  }

  function normalizeTaxonFilterValue$1(value) {
    return value === undefined || value === null ? '' : String(value).trim();
  }

  const TAXON_STATS_RESOURCE$4 = 'taxon-stats';
  const DEFAULT_PAGE_SIZE$3 = 10;
  const columns$2 = [
    { title: 'Scientific', field: 'scientificName', formatter: 'html', headerSort: false },
    { title: 'Vernacular', field: 'commonName', headerSort: false },
    { title: 'Group', field: 'taxonGroup', headerSort: false },
    { title: 'Verified', field: 'verifiedStatus', headerSort: false, 
      formatter: "tickCross", hozAlign: "center", formatterParams: {
        allowTruthy: true,     // Allows any non-empty/truthy value to show a tick
        crossElement: false,   // Disables the red cross symbol entirely
        allowEmpty: true       // Keeps empty strings, null, and undefined blank
      }
    },
    { title: 'First record', field: 'firstRecordDate', headerSort: false  },
    { title: 'First recorder', field: 'firstRecorder', headerSort: false  },
    { title: 'Records', field: 'occurrencesCount', headerSort: false },
    { title: 'Tetrads', field: 'gridSquareCount', headerSort: false },
    { title: 'TVK', field: 'speciesId', visible: false } 
    ];

  function createNewSpeciesTableAdapter() {
    return {
      name: 'new-species-table',
      render(element, config) {
        clearControlSubscription$8(element);
        const status = createVisStatusReporter(element);
        clearElement(element);
        status.showInfo('Loading...');

        const effectiveRegion = getEffectiveRegion$9(config);
        const renderConfig = effectiveRegion === config.region
          ? config
          : {
              ...config,
              region: effectiveRegion
            };

        const startDate = renderConfig.startDate;
        const endDate = renderConfig.endDate || getCurrentIsoDate();
        element.__tanvisNewSpeciesActiveDateRange = { startDate, endDate };
        const apiBase = resolveApiBase();
        const higherGeographyIdentifier = regionToHigherGeographyIdentifier$2(renderConfig.region);
        const taxonFilter = getEffectiveTaxonFilter$1(renderConfig);
        const taxonGroupExternalKey = getTaxonGroupExternalKey(taxonFilter);
        const taxonFilterIdentity = getTaxonFilterIdentity(taxonFilter);
        const effectiveLabelMode = getEffectiveLabelMode$2(renderConfig);
        const loadId = (element.__tanvisNewSpeciesLoadId || 0) + 1;
        element.__tanvisNewSpeciesLoadId = loadId;
        element.dataset.visRegion = renderConfig.region;
        element.dataset.visTaxonGroup = taxonGroupExternalKey;
        element.__tanvisTaxonFilterIdentity = taxonFilterIdentity;
        element.dataset.visTaxonGroupLabelMode = effectiveLabelMode;
        const pageSize = getConfiguredPageSize$3(renderConfig);

        if (renderConfig.control) {
          element.__tanvisControlCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event) {
              return;
            }

            if (event.type === 'year-range-change') {
              const dateRange = createCalendarYearDateRange(event);
              if (!dateRange) {
                return;
              }

              element.__tanvisNewSpeciesActiveDateRange = dateRange;
              createNewSpeciesTableAdapter().render(element, {
                ...renderConfig,
                ...dateRange
              });
              return;
            }

            if (event.type === 'region-change' || event.type === 'higher-taxon-change') {
              const nextRegion = getEffectiveRegion$9(renderConfig);
              const nextTaxonFilter = getEffectiveTaxonFilter$1(renderConfig);
              const nextTaxonGroupExternalKey = getTaxonGroupExternalKey(nextTaxonFilter);
              const nextTaxonFilterIdentity = getTaxonFilterIdentity(nextTaxonFilter);

              if (nextRegion === element.dataset.visRegion
                && nextTaxonFilterIdentity === element.__tanvisTaxonFilterIdentity) {
                return;
              }

              element.dataset.visRegion = nextRegion === '' ? '' : String(nextRegion);
              element.dataset.visTaxonGroup = nextTaxonGroupExternalKey;
              element.__tanvisTaxonFilterIdentity = nextTaxonFilterIdentity;
              createNewSpeciesTableAdapter().render(element, {
                ...renderConfig,
                ...getActiveDateRange(element, renderConfig),
                region: nextRegion
              });
              return;
            }

            if (event.type === 'language-change') {
              const nextLabelMode = getEffectiveLabelMode$2(renderConfig, event.labelMode);
              if (nextLabelMode === element.dataset.visTaxonGroupLabelMode) {
                return;
              }

              element.dataset.visTaxonGroupLabelMode = nextLabelMode;
              rerenderTableRows$2(element, { labelMode: nextLabelMode });
              refreshSummary$3(element, nextLabelMode);
            }
          });
        }

        const Tabulator = getTabulatorGlobal$4();

        if (!Tabulator) {
          clearElement(element);
          status.showError('Tabulator is not available. Include the Tabulator script before Tanvis.');
          return;
        }

        clearElement(element);
        const summary = createSummary$3(startDate, endDate, 0, renderConfig.region, taxonFilter);
        element.appendChild(summary);
        element.__tanvisSummaryElement = summary;
        element.__tanvisSummaryState = {
          startDate,
          endDate,
          region: renderConfig.region,
          count: 0,
          taxonFilter,
          taxonGroupInfo: null
        };

        if (taxonGroupExternalKey) {
          resolveTaxonGroupInfo$2(apiBase, taxonGroupExternalKey).then((taxonGroupInfo) => {
            if (element.__tanvisNewSpeciesLoadId !== loadId || !element.__tanvisSummaryState) {
              return;
            }

            element.__tanvisSummaryState.taxonGroupInfo = taxonGroupInfo;
            refreshSummary$3(element, getEffectiveLabelModeForElement$2(element, renderConfig));
          });
        }

        createTableContainer$3({
          Tabulator,
          pageSize,
          tableResponsive: renderConfig.tableResponsive,
          link: renderConfig.link,
          requestPage: async ({ pageNumber, pageSize: requestedPageSize }) => {
            const labelModeForRequest = getEffectiveLabelModeForElement$2(element, renderConfig);
            const pageResult = await buildNewSpeciesRecordsPage({
              apiBase,
              startDate,
              endDate,
              higherGeographyIdentifier,
              taxonFilter,
              pageNumber,
              pageSize: requestedPageSize,
              sort: renderConfig.sort,
              labelMode: labelModeForRequest
            });

            if (element.__tanvisNewSpeciesLoadId !== loadId) {
              return {
                data: [],
                last_page: 1,
                last_row: 0
              };
            }

            element.__tanvisSummaryState.startDate = startDate;
            element.__tanvisSummaryState.endDate = endDate;
            element.__tanvisSummaryState.region = renderConfig.region;
            element.__tanvisSummaryState.count = pageResult.totalRows;
            refreshSummary$3(element, labelModeForRequest);
            element.__tanvisLatestRows = pageResult.records;
            return {
              data: pageResult.records,
              last_page: pageResult.totalPages,
              last_row: pageResult.totalRows
            };
          },
          element,
          loadId,
          status
        });

        const hasStylesheet = ensureStylesheetDependency(status, {
          libraryName: 'Tabulator',
          stylesheetHints: ['tabulator.min.css'],
          message: 'Tabulator stylesheet is missing. Include tabulator.min.css to ensure the table is styled correctly.'
        });

        if (hasStylesheet) {
          status.clear();
        }

      }
    };
  }

  function rerenderTableRows$2(element, { labelMode }) {
    const tableContainer = element?.querySelector('[data-tanvis-table-container="true"]');
    if (!tableContainer?.__tanvisTable) {
      return;
    }

    const table = tableContainer.__tanvisTable;
    const tableRows = typeof table?.getData === 'function' ? table.getData() : null;
    const rows = Array.isArray(tableRows) && tableRows.length > 0
      ? tableRows
      : (Array.isArray(element.__tanvisLatestRows)
        ? element.__tanvisLatestRows
        : []);

    const remappedRows = rows.map((row) => ({
      ...row,
      taxonGroup: formatGroupName$2({
        title: row?.taxonGroupTitle,
        friendly: row?.taxonGroupFriendly
      }, labelMode)
    }));

    if (typeof table.setData === 'function') {
      table.setData(remappedRows);
    }

    element.__tanvisLatestRows = remappedRows;
  }

  function createSummary$3(startDate, endDate, count, region, taxonFilter) {
    const summary = document.createElement('div');
    summary.classList.add('tanvis-table-header-text');
    setTextWithEmphasis(summary, buildSummaryParts$2(startDate, endDate, count, region, taxonFilter, ''));
    return summary;
  }

  function buildSummaryParts$2(startDate, endDate, count, region, taxonFilter, taxonGroupName) {
    return [
      `${count} new species between `,
      { emphasis: startDate },
      ' and ',
      { emphasis: endDate },
      ' for ',
      { emphasis: formatTableRegionLabel$3(region) },
      ...getHigherTaxonSummaryParts(taxonFilter, taxonGroupName)
    ];
  }

  function refreshSummary$3(element, labelMode) {
    const state = element.__tanvisSummaryState;
    const summary = element.__tanvisSummaryElement;
    if (!state || !summary) {
      return;
    }

    const taxonGroupName = state.taxonGroupInfo ? formatGroupName$2(state.taxonGroupInfo, labelMode) : '';
    setTextWithEmphasis(summary, buildSummaryParts$2(
      state.startDate,
      state.endDate,
      state.count,
      state.region,
      state.taxonFilter,
      taxonGroupName
    ));
  }

  function formatTableRegionLabel$3(region) {
    return formatRegionLabel(region);
  }

  function createTableContainer$3({ Tabulator, pageSize, tableResponsive, link, requestPage, element, loadId, status }) {
    const container = document.createElement('div');
    element.appendChild(container);
    const responsiveLayout = tableResponsive === 'false'
      ? false
      : tableResponsive ?? false;

    const table = new Tabulator(container, {
      columns: [...columns$2, ...createLinkColumns(link)],
      layout: 'fitDataFill',
      responsiveLayout,
      pagination: true,
      paginationMode: 'remote',
      paginationSize: pageSize,
      placeholder: 'No records found',
      ajaxURL: 'custom_handler',
      ajaxURLGenerator: function ajaxURLGenerator(url) {
        return url;
      },
      ajaxRequestFunc: async (url, config, params) => {
        try {
          const pageNumber = Number(params?.page || 1);
          const requestedPageSize = Number(params?.size || pageSize);
          return await requestPage({ pageNumber, pageSize: requestedPageSize });
        } catch (error) {
          if (element.__tanvisNewSpeciesLoadId === loadId) {
            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to render new species table'));
          }
          throw error;
        }
      }
    });

    if (table && typeof table.on === 'function') {
      table.on('rowClick', function (e, row) {
        const rowData = row.getData();
        const speciesId = rowData.speciesId;

        const rowSelectedEvent = new CustomEvent('taxon-identified', {
          detail: { speciesId },
          bubbles: true,
          cancelable: true
        });

        container.dispatchEvent(rowSelectedEvent);
      });

    }

    container.dataset.tanvisTableContainer = 'true';
    container.__tanvisTable = table;
    return { container, table };
  }

  function getCurrentIsoDate() {
    return new Date().toISOString().slice(0, 10);
  }

  async function buildNewSpeciesRecordsPage({ apiBase, startDate, endDate, higherGeographyIdentifier, taxonFilter, pageNumber, pageSize, sort, labelMode = 'scientific' }) {
    const offset = (pageNumber - 1) * pageSize;
    const payload = await fetchTaxonStatsInRange({
      apiBase,
      startDate,
      endDate,
      higherGeographyIdentifier,
      taxonFilter,
      sort,
      limit: pageSize,
      offset
    });

    //console.log('Fetched verified dates:', payload.data.map((row) => row.first_verified_record_date));

    const rows = getListData$5(payload);
    const totalRows = getTotalCount$2(payload);
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

    return {
      records: rows.map((row) => {
        return {
          speciesId: row.taxon_identifier,
          taxonScientificNameIdentifier: row.taxon__scientific_name_identifier,
          scientificName: `<i>${row.taxon__scientific_name}</i>`,
          commonName: row.taxon__vernacular_name || '',
          firstRecordDate: row.first_record_date,
          firstRecorder: row.first_recorder,
          occurrencesCount: row.occurrences_count,
          gridSquareCount: row.grid_square_count,
          taxonGroup: formatGroupName$2({title: row.taxon_group__title, friendly: row.taxon_group__friendly}, labelMode),
          taxonGroupTitle: row.taxon_group__title,
          taxonGroupFriendly: row.taxon_group__friendly,
          verifiedStatus: row.first_verified_record_date
        };
      }),
      totalRows,
      totalPages
    };
  }

  function formatGroupName$2(group, labelMode = 'scientific') {
    const parsedNames = parseTaxonGroupDisplayNames(group);
    const displayName = labelMode === 'vernacular'
      ? (parsedNames.vernacularName || parsedNames.scientificName)
      : (parsedNames.scientificName || parsedNames.vernacularName);
    return displayName;
  }

  const taxonGroupsByApiBase$2 = new Map();

  // Resolved independently of table rows so the name is available even when a query returns no records.
  async function resolveTaxonGroupInfo$2(apiBase, taxonGroupExternalKey) {
    if (!taxonGroupExternalKey) {
      return null;
    }

    if (!taxonGroupsByApiBase$2.has(apiBase)) {
      taxonGroupsByApiBase$2.set(apiBase, fetchTaxonGroupsMap$2(apiBase));
    }

    const groupsMap = await taxonGroupsByApiBase$2.get(apiBase);
    return groupsMap.get(taxonGroupExternalKey) || null;
  }

  async function fetchTaxonGroupsMap$2(apiBase) {
    try {
      const resourceUrl = resolveResourceUrl$6(apiBase, 'taxon-groups');
      const payload = await fetchJson$a(resourceUrl.toString(), 'Failed to load taxon groups');
      const groups = getListData$5(payload);
      const map = new Map();
      for (const group of groups) {
        if (group?.external_key) {
          map.set(group.external_key, { title: group.title, friendly: group.friendly });
        }
      }
      return map;
    } catch {
      return new Map();
    }
  }

  async function fetchTaxonStatsInRange({ apiBase, startDate, endDate, higherGeographyIdentifier, taxonFilter, sort, limit, offset }) {
    const resourceUrl = resolveResourceUrl$6(apiBase, TAXON_STATS_RESOURCE$4);
    const pageUrl = new URL(resourceUrl.toString());
    pageUrl.searchParams.set('first_record_date[gte]', startDate);
    pageUrl.searchParams.set('first_record_date[lte]', endDate);
    pageUrl.searchParams.set('include', taxonFilter && taxonFilter.key !== 'taxon_group__external_key[eq]'
      ? 'taxon,taxon-group,taxon-rank,parent-taxa'
      : 'taxon,taxon-group,taxon-rank');
    const vcId = higherGeographyIdentifier === undefined ? null : higherGeographyIdentifier;
    pageUrl.searchParams.set('higher_geography_identifier[eq]', String(vcId));
    if (taxonFilter) {
      pageUrl.searchParams.set(taxonFilter.key, taxonFilter.value);
    }
    pageUrl.searchParams.set('taxon_rank__rank[eq]', 'Species');
    pageUrl.searchParams.set('limit', String(limit));
    pageUrl.searchParams.set('offset', String(offset));
    pageUrl.searchParams.set('sort', sort === 'records' ? '-occurrences_count' : sort === 'tetrads' ? '-grid_square_count' : sort === 'group' ? 'taxon_group__title' : '-first_record_date');

    const payload = await fetchJson$a(pageUrl.toString(), 'Failed to load taxon-stats');
    return payload || {};
  }

  function resolveResourceUrl$6(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$a(url, defaultErrorMessage) {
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

  function getListData$5(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  function getTotalCount$2(payload) {
    if (Number.isFinite(payload?.meta?.total)) {
      return Number(payload.meta.total);
    }

    if (Number.isFinite(payload?.total)) {
      return Number(payload.total);
    }

    if (Number.isFinite(payload?.last_row)) {
      return Number(payload.last_row);
    }

    return getListData$5(payload).length;
  }

  function regionToHigherGeographyIdentifier$2(region) {
    return getRegionApiIdentifier(region);
  }

  function clearControlSubscription$8(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
  }

  function getActiveDateRange(element, config) {
    return element.__tanvisNewSpeciesActiveDateRange || {
      startDate: config.startDate,
      endDate: config.endDate
    };
  }

  function createCalendarYearDateRange(event) {
    const startYear = Number(event.startYear);
    const endYear = Number(event.endYear);
    if (!Number.isInteger(startYear) || !Number.isInteger(endYear)) {
      console.error('Ignoring invalid year-range-change event for new-species table', event);
      return null;
    }

    return {
      startDate: `${startYear}-01-01`,
      endDate: `${endYear}-12-31`
    };
  }

  function getEffectiveRegion$9(config) {
    if (!config.control) {
      return normalizeRegionContractValue(config.region);
    }

    if (typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function getConfiguredPageSize$3(config) {
    const configuredPageSize = Number(config?.pageSize ?? config?.['data-vis-page-size'] ?? config?.['data-visPageSize'] ?? DEFAULT_PAGE_SIZE$3);
    if (!Number.isFinite(configuredPageSize) || configuredPageSize <= 0) {
      return DEFAULT_PAGE_SIZE$3;
    }

    return configuredPageSize;
  }

  function getEffectiveLabelMode$2(config, fallbackMode) {
    if (fallbackMode) {
      return fallbackMode;
    }

    const explicitControlValue = readControlLanguageValue$1(config);
    if (explicitControlValue) {
      return explicitControlValue;
    }

    if (config?.language) {
      return config.language;
    }

    return 'scientific';
  }

  function readControlLanguageValue$1(config) {
    if (!config.control || typeof document === 'undefined') {
      return '';
    }

    const controlElement = document.getElementById(config.control);
    const controlLanguageValue = controlElement?.dataset?.visTaxonGroupLabelMode || controlElement?.dataset?.visLanguage || '';
    if (controlLanguageValue) {
      return controlLanguageValue;
    }

    return '';
  }

  function getEffectiveLabelModeForElement$2(element, config) {
    return element?.dataset?.visTaxonGroupLabelMode || getEffectiveLabelMode$2(config);
  }

  function getTabulatorGlobal$4() {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.Tabulator || null;
  }

  const newSpeciesTableAdapter = createNewSpeciesTableAdapter();

  function renderNewSpeciesTable(element, config) {
    // Renderers are Tanvis-facing entry points keyed by data-vis-type.
    // Adapters keep the implementation details for a specific library or API integration.
    newSpeciesTableAdapter.render(element, config);
  }

  const TAXON_STATS_RESOURCE$3 = 'taxon-stats';
  const DEFAULT_PAGE_SIZE$2 = 10;
  const DEFAULT_TOP_N = 50;
  const columns$1 = [
    { title: 'Scientific', field: 'scientificName', formatter: 'html', headerSort: false },
    { title: 'Vernacular', field: 'commonName', headerSort: false },
    { title: 'Group', field: 'taxonGroup', headerSort: false },
    { title: 'Trend', field: 'frequencyTrendScore', headerSort: false },
    { title: 'Records', field: 'totalRecords', headerSort: false },
    { title: 'Tetrads', field: 'occupiedGridSquares', headerSort: false },
    { title: 'TVK', field: 'speciesId', visible: false }
  ];

  function createIncreasingSpeciesTableAdapter() {
    return {
      name: 'increasing-species-table',
      render(element, config) {
        clearControlSubscription$7(element);
        const status = createVisStatusReporter(element);
        clearElement(element);
        status.showInfo('Loading...');

        const effectiveRegion = getEffectiveRegion$8(config);
        const renderConfig = effectiveRegion === config.region
          ? config
          : {
              ...config,
              region: effectiveRegion
            };

        const topN = parseTopN(renderConfig.topN) ?? DEFAULT_TOP_N;
        const apiBase = resolveApiBase();
        const higherGeographyIdentifier = regionToHigherGeographyIdentifier$1(renderConfig.region);
        const taxonFilter = getEffectiveTaxonFilter$1(renderConfig);
        const taxonGroupExternalKey = getTaxonGroupExternalKey(taxonFilter);
        const taxonFilterIdentity = getTaxonFilterIdentity(taxonFilter);
        const effectiveLabelMode = getEffectiveLabelMode$1(renderConfig);
        const loadId = (element.__tanvisIncreasingLoadId || 0) + 1;
        element.__tanvisIncreasingLoadId = loadId;
        element.dataset.visRegion = renderConfig.region;
        element.dataset.visTaxonGroup = taxonGroupExternalKey;
        element.__tanvisTaxonFilterIdentity = taxonFilterIdentity;
        element.dataset.visTaxonGroupLabelMode = effectiveLabelMode;
        const pageSize = getConfiguredPageSize$2(renderConfig);

        if (renderConfig.control) {
          element.__tanvisControlCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event) {
              return;
            }

            if (event.type === 'region-change' || event.type === 'higher-taxon-change') {
              const nextRegion = getEffectiveRegion$8(renderConfig);
              const nextTaxonFilter = getEffectiveTaxonFilter$1(renderConfig);
              const nextTaxonGroupExternalKey = getTaxonGroupExternalKey(nextTaxonFilter);
              const nextTaxonFilterIdentity = getTaxonFilterIdentity(nextTaxonFilter);

              if (nextRegion === element.dataset.visRegion
                && nextTaxonFilterIdentity === element.__tanvisTaxonFilterIdentity) {
                return;
              }

              element.dataset.visRegion = nextRegion === '' ? '' : String(nextRegion);
              element.dataset.visTaxonGroup = nextTaxonGroupExternalKey;
              element.__tanvisTaxonFilterIdentity = nextTaxonFilterIdentity;
              createIncreasingSpeciesTableAdapter().render(element, {
                ...renderConfig,
                region: nextRegion
              });
              return;
            }

            if (event.type === 'language-change') {
              const nextLabelMode = getEffectiveLabelMode$1(renderConfig, event.labelMode);
              if (nextLabelMode === element.dataset.visTaxonGroupLabelMode) {
                return;
              }

              element.dataset.visTaxonGroupLabelMode = nextLabelMode;
              rerenderTableRows$1(element, { labelMode: nextLabelMode });
              refreshSummary$2(element, nextLabelMode);
            }
          });
        }

        const Tabulator = getTabulatorGlobal$3();

        if (!Tabulator) {
          clearElement(element);
          status.showError('Tabulator is not available. Include the Tabulator script before Tanvis.');
          return;
        }

        clearElement(element);
        const summary = createSummary$2(topN, 0, renderConfig.region, taxonFilter);
        element.appendChild(summary);
        element.__tanvisSummaryElement = summary;
        element.__tanvisSummaryState = {
          topN,
          region: renderConfig.region,
          taxonFilter,
          taxonGroupInfo: null
        };

        if (taxonGroupExternalKey) {
          resolveTaxonGroupInfo$1(apiBase, taxonGroupExternalKey).then((taxonGroupInfo) => {
            if (element.__tanvisIncreasingLoadId !== loadId || !element.__tanvisSummaryState) {
              return;
            }

            element.__tanvisSummaryState.taxonGroupInfo = taxonGroupInfo;
            refreshSummary$2(element, getEffectiveLabelModeForElement$1(element, renderConfig));
          });
        }

        createTableContainer$2({
          Tabulator,
          pageSize,
          tableResponsive: renderConfig.tableResponsive,
          link: renderConfig.link,
          requestPage: async ({ pageNumber, pageSize: requestedPageSize }) => {
            const labelModeForRequest = getEffectiveLabelModeForElement$1(element, renderConfig);
            const pageResult = await buildIncreasingSpeciesRecordsPage({
              apiBase,
              topN,
              higherGeographyIdentifier,
              taxonFilter,
              pageNumber,
              pageSize: requestedPageSize,
              sort: renderConfig.sort,
              labelMode: labelModeForRequest
            });

            if (element.__tanvisIncreasingLoadId !== loadId) {
              return {
                data: [],
                last_page: 1,
                last_row: 0
              };
            }

            element.__tanvisSummaryState.topN = topN;
            element.__tanvisSummaryState.region = renderConfig.region;
            refreshSummary$2(element, labelModeForRequest);
            element.__tanvisLatestRows = pageResult.records;
            return {
              data: pageResult.records,
              last_page: pageResult.totalPages,
              last_row: pageResult.totalRows
            };
          },
          element,
          loadId,
          status
        });

        const hasStylesheet = ensureStylesheetDependency(status, {
          libraryName: 'Tabulator',
          stylesheetHints: ['tabulator.min.css'],
          message: 'Tabulator stylesheet is missing. Include tabulator.min.css to ensure the table is styled correctly.'
        });

        if (hasStylesheet) {
          status.clear();
        }

      }
    };
  }

  function rerenderTableRows$1(element, { labelMode }) {
    const tableContainer = element?.querySelector('[data-tanvis-table-container="true"]');
    if (!tableContainer?.__tanvisTable) {
      return;
    }

    const table = tableContainer.__tanvisTable;
    const tableRows = typeof table?.getData === 'function' ? table.getData() : null;
    const rows = Array.isArray(tableRows) && tableRows.length > 0
      ? tableRows
      : (Array.isArray(element.__tanvisLatestRows)
        ? element.__tanvisLatestRows
        : []);

    const remappedRows = rows.map((row) => ({
      ...row,
      taxonGroup: formatGroupName$1({
        title: row?.taxonGroupTitle,
        friendly: row?.taxonGroupFriendly
      }, labelMode)
    }));

    if (typeof table.setData === 'function') {
      table.setData(remappedRows);
    }

    element.__tanvisLatestRows = remappedRows;
  }

  function createSummary$2(topN, count, region, taxonFilter) {
    const summary = document.createElement('div');
    summary.classList.add('tanvis-table-header-text');
    setTextWithEmphasis(summary, buildSummaryParts$1(topN, region, taxonFilter, ''));
    return summary;
  }

  function buildSummaryParts$1(topN, region, taxonFilter, taxonGroupName) {
    return [
      `Top ${topN} species by frequency trend for `,
      { emphasis: formatTableRegionLabel$2(region) },
      ...getHigherTaxonSummaryParts(taxonFilter, taxonGroupName)
    ];
  }

  function refreshSummary$2(element, labelMode) {
    const state = element.__tanvisSummaryState;
    const summary = element.__tanvisSummaryElement;
    if (!state || !summary) {
      return;
    }

    const taxonGroupName = state.taxonGroupInfo ? formatGroupName$1(state.taxonGroupInfo, labelMode) : '';
    setTextWithEmphasis(summary, buildSummaryParts$1(
      state.topN,
      state.region,
      state.taxonFilter,
      taxonGroupName
    ));
  }

  function formatTableRegionLabel$2(region) {
    return formatRegionLabel(region);
  }

  function createTableContainer$2({ Tabulator, pageSize, tableResponsive, link, requestPage, element, loadId, status }) {
    const container = document.createElement('div');
    element.appendChild(container);
    const responsiveLayout = tableResponsive === 'false'
      ? false
      : tableResponsive ?? 'collapse';

    const table = new Tabulator(container, {
      columns: [...columns$1, ...createLinkColumns(link)],
      layout: 'fitDataFill',
      responsiveLayout,
      pagination: true,
      paginationMode: 'remote',
      paginationSize: pageSize,
      placeholder: 'No records found',
      ajaxURL: 'custom_handler',
      ajaxURLGenerator: function ajaxURLGenerator(url) {
        return url;
      },
      ajaxRequestFunc: async (url, config, params) => {
        try {
          const pageNumber = Number(params?.page || 1);
          const requestedPageSize = Number(params?.size || pageSize);
          return await requestPage({ pageNumber, pageSize: requestedPageSize });
        } catch (error) {
          if (element.__tanvisIncreasingLoadId === loadId) {
            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to render increasing species table'));
          }
          throw error;
        }
      }
    });

    if (table && typeof table.on === 'function') {
      table.on('rowClick', function (e, row) {
        const rowData = row.getData();
        const speciesId = rowData.speciesId;

        const rowSelectedEvent = new CustomEvent('taxon-identified', {
          detail: { speciesId },
          bubbles: true,
          cancelable: true
        });

        container.dispatchEvent(rowSelectedEvent);
      });

    }

    container.dataset.tanvisTableContainer = 'true';
    container.__tanvisTable = table;
    return { container, table };
  }

  function parseTopN(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return undefined;
    }

    return Math.floor(parsed);
  }

  function getTabulatorGlobal$3() {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.Tabulator || null;
  }

  async function buildIncreasingSpeciesRecordsPage({ apiBase, topN, higherGeographyIdentifier, taxonFilter, pageNumber, pageSize, sort, labelMode = 'scientific' }) {
    const effectiveTopN = Math.max(0, Math.floor(topN ?? DEFAULT_TOP_N));
    const effectivePageSize = Math.max(1, Math.floor(pageSize ?? DEFAULT_PAGE_SIZE$2));
    const offset = (pageNumber - 1) * effectivePageSize;
    const totalRows = effectiveTopN;
    const totalPages = Math.max(1, Math.ceil(totalRows / effectivePageSize));

    if (offset >= effectiveTopN) {
      return {
        records: [],
        totalRows,
        totalPages
      };
    }

    const limit = Math.min(effectivePageSize, Math.max(1, effectiveTopN - offset));
    const payload = await fetchTaxonStats$1({ apiBase, topN, higherGeographyIdentifier, taxonFilter, sort, limit, offset });
    const taxonStatsRows = getListData$4(payload);
    const rankedRows = taxonStatsRows.slice(0, effectiveTopN - offset);

    return {
      records: rankedRows.map((row) => {
        return {
          speciesId: row.taxon_identifier,
          taxonScientificNameIdentifier: row.taxon__scientific_name_identifier,
          vcNumber: row.geographic_region_identifier,
          rarityCategory: row.taxon__rarity_category || '',
          firstRecordDate: row.first_record_date,
          totalRecords: row.occurrences_count,
          occupiedGridSquares: row.grid_square_count,
          frequencyTrendScore: row.frequency_trend,
          scientificName: `<i>${row.taxon__scientific_name || ''}</i>`,
          commonName: formatVernacularName$1(row),
          taxonGroup: formatGroupName$1({ title: row.taxon_group__title, friendly: row.taxon_group__friendly }, labelMode),
          taxonGroupTitle: row.taxon_group__title,
          taxonGroupFriendly: row.taxon_group__friendly
        };
      }),
      totalRows,
      totalPages
    };
  }

  function formatGroupName$1(group, labelMode = 'scientific') {
    const parsedNames = parseTaxonGroupDisplayNames(group);
    const displayName = labelMode === 'vernacular'
      ? (parsedNames.vernacularName || parsedNames.scientificName)
      : (parsedNames.scientificName || parsedNames.vernacularName);
    return displayName;
  }

  const taxonGroupsByApiBase$1 = new Map();

  // Resolved independently of table rows so the name is available even when a query returns no records.
  async function resolveTaxonGroupInfo$1(apiBase, taxonGroupExternalKey) {
    if (!taxonGroupExternalKey) {
      return null;
    }

    if (!taxonGroupsByApiBase$1.has(apiBase)) {
      taxonGroupsByApiBase$1.set(apiBase, fetchTaxonGroupsMap$1(apiBase));
    }

    const groupsMap = await taxonGroupsByApiBase$1.get(apiBase);
    return groupsMap.get(taxonGroupExternalKey) || null;
  }

  async function fetchTaxonGroupsMap$1(apiBase) {
    try {
      const resourceUrl = resolveResourceUrl$5(apiBase, 'taxon-groups');
      const payload = await fetchJson$9(resourceUrl.toString(), 'Failed to load taxon groups');
      const groups = getListData$4(payload);
      const map = new Map();
      for (const group of groups) {
        if (group?.external_key) {
          map.set(group.external_key, { title: group.title, friendly: group.friendly });
        }
      }
      return map;
    } catch {
      return new Map();
    }
  }

  async function fetchTaxonStats$1({ apiBase, topN, higherGeographyIdentifier, taxonFilter, sort, limit, offset }) {
    const resourceUrl = resolveResourceUrl$5(apiBase, TAXON_STATS_RESOURCE$3);
    const pageUrl = new URL(resourceUrl.toString());
    pageUrl.searchParams.set('include', taxonFilter && taxonFilter.key !== 'taxon_group__external_key[eq]'
      ? 'taxon, taxon-group, taxon-rank, parent-taxa'
      : 'taxon, taxon-group, taxon-rank');
    const vcId = higherGeographyIdentifier === undefined ? null : higherGeographyIdentifier;
    pageUrl.searchParams.set('higher_geography_identifier[eq]', String(vcId));
    if (taxonFilter) {
      pageUrl.searchParams.set(taxonFilter.key, taxonFilter.value);
    }
    pageUrl.searchParams.set('taxon_rank__rank[eq]', 'Species');
    pageUrl.searchParams.set('sort', sort === 'records' ? '-occurrences_count' : sort === 'tetrads' ? '-grid_square_count' : sort === 'group' ? 'taxon_group__title' : '-frequency_trend');
    pageUrl.searchParams.set('limit', String(limit));
    pageUrl.searchParams.set('offset', String(offset));

    const payload = await fetchJson$9(pageUrl.toString(), 'Failed to load taxon-stats');
    return payload || {};
  }
  function resolveResourceUrl$5(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$9(url, defaultErrorMessage) {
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

  function getListData$4(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  function formatVernacularName$1(taxon) {
    const plural = taxon?.vernacular_names;
    if (Array.isArray(plural)) {
      return plural.join(', ');
    }

    return taxon?.taxon__vernacular_name || '';
  }

  function regionToHigherGeographyIdentifier$1(region) {
    return getRegionApiIdentifier(region);
  }

  function clearControlSubscription$7(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
  }

  function getEffectiveRegion$8(config) {
    if (!config.control) {
      return normalizeRegionContractValue(config.region);
    }

    if (typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function getConfiguredPageSize$2(config) {
    const configuredPageSize = Number(config?.pageSize ?? config?.['data-vis-page-size'] ?? config?.['data-visPageSize'] ?? DEFAULT_PAGE_SIZE$2);
    if (!Number.isFinite(configuredPageSize) || configuredPageSize <= 0) {
      return DEFAULT_PAGE_SIZE$2;
    }

    return configuredPageSize;
  }

  function getEffectiveLabelMode$1(config, fallbackMode) {
    if (fallbackMode) {
      return fallbackMode;
    }

    if (!config.control || typeof document === 'undefined') {
      return 'scientific';
    }

    const controlElement = document.getElementById(config.control);
    return controlElement?.dataset?.visTaxonGroupLabelMode || 'scientific';
  }

  function getEffectiveLabelModeForElement$1(element, config) {
    return element?.dataset?.visTaxonGroupLabelMode || getEffectiveLabelMode$1(config);
  }

  const increasingSpeciesTableAdapter = createIncreasingSpeciesTableAdapter();

  function renderIncreasingSpeciesTable(element, config) {
    // Renderers are Tanvis-facing entry points keyed by data-vis-type.
    // Adapters keep the implementation details for a specific library or API integration.
    increasingSpeciesTableAdapter.render(element, config);
  }

  const TAXON_STATS_RESOURCE$2 = 'taxon-stats';
  const DEFAULT_PAGE_SIZE$1 = 10;
  const columns = [
    { title: 'Scientific', field: 'scientificName', formatter: 'html', headerSort: false },
    { title: 'Vernacular', field: 'commonName', headerSort: false },
    { title: 'Group', field: 'taxonGroup', headerSort: false },
    { title: 'Last record', field: 'lastRecordDate', headerSort: false },
    { title: 'Last recorder', field: 'lastRecorder', headerSort: false  },
    { title: 'Records', field: 'occurrencesCount', headerSort: false },
    { title: 'Tetrads', field: 'gridSquareCount', headerSort: false },
    { title: 'TVK', field: 'speciesId', visible: false }
  ];

  function createSpeciesAbsentTableAdapter() {
    return {
      name: 'species-absent-table',
      render(element, config) {
        clearControlSubscription$6(element);
        const status = createVisStatusReporter(element);
        clearElement(element);
        status.showInfo('Loading...');

        const effectiveRegion = getEffectiveRegion$7(config);
        const renderConfig = effectiveRegion === config.region
          ? config
          : {
              ...config,
              region: effectiveRegion
            };

        const year = Number(renderConfig.year);
        element.__tanvisSpeciesAbsentActiveYear = year;
        const apiBase = resolveApiBase();
        const higherGeographyIdentifier = regionToHigherGeographyIdentifier(renderConfig.region);
        const taxonFilter = getEffectiveTaxonFilter$1(renderConfig);
        const taxonGroupExternalKey = getTaxonGroupExternalKey(taxonFilter);
        const taxonFilterIdentity = getTaxonFilterIdentity(taxonFilter);
        const effectiveLabelMode = getEffectiveLabelMode(renderConfig);
        const loadId = (element.__tanvisSpeciesAbsentLoadId || 0) + 1;
        element.__tanvisSpeciesAbsentLoadId = loadId;
        element.dataset.visRegion = renderConfig.region;
        element.dataset.visTaxonGroup = taxonGroupExternalKey;
        element.__tanvisTaxonFilterIdentity = taxonFilterIdentity;
        element.dataset.visTaxonGroupLabelMode = effectiveLabelMode;
        const pageSize = getConfiguredPageSize$1(renderConfig);

        if (renderConfig.control) {
          element.__tanvisControlCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event) {
              return;
            }

            if (event.type === 'year-range-change') {
              const endYear = Number(event.endYear);
              if (!Number.isInteger(endYear)) {
                console.error('Ignoring invalid year-range-change event for species-absent table', event);
                return;
              }

              element.__tanvisSpeciesAbsentActiveYear = endYear;
              createSpeciesAbsentTableAdapter().render(element, {
                ...renderConfig,
                year: endYear
              });
              return;
            }

            if (event.type === 'region-change' || event.type === 'higher-taxon-change') {
              const nextRegion = getEffectiveRegion$7(renderConfig);
              const nextTaxonFilter = getEffectiveTaxonFilter$1(renderConfig);
              const nextTaxonGroupExternalKey = getTaxonGroupExternalKey(nextTaxonFilter);
              const nextTaxonFilterIdentity = getTaxonFilterIdentity(nextTaxonFilter);

              if (nextRegion === element.dataset.visRegion
                && nextTaxonFilterIdentity === element.__tanvisTaxonFilterIdentity) {
                return;
              }

              element.dataset.visRegion = nextRegion === '' ? '' : String(nextRegion);
              element.dataset.visTaxonGroup = nextTaxonGroupExternalKey;
              element.__tanvisTaxonFilterIdentity = nextTaxonFilterIdentity;
              createSpeciesAbsentTableAdapter().render(element, {
                ...renderConfig,
                year: element.__tanvisSpeciesAbsentActiveYear ?? year,
                region: nextRegion
              });
              return;
            }

            if (event.type === 'language-change') {
              const nextLabelMode = getEffectiveLabelMode(renderConfig, event.labelMode);
              if (nextLabelMode === element.dataset.visTaxonGroupLabelMode) {
                return;
              }

              element.dataset.visTaxonGroupLabelMode = nextLabelMode;
              rerenderTableRows(element, { labelMode: nextLabelMode });
              refreshSummary$1(element, nextLabelMode);
            }
          });
        }

        const Tabulator = getTabulatorGlobal$2();

        if (!Tabulator) {
          clearElement(element);
          status.showError('Tabulator is not available. Include the Tabulator script before Tanvis.');
          return;
        }

        clearElement(element);
        const summary = createSummary$1(year, 0, renderConfig.region, taxonFilter);
        element.appendChild(summary);
        element.__tanvisSummaryElement = summary;
        element.__tanvisSummaryState = {
          year,
          region: renderConfig.region,
          count: 0,
          taxonFilter,
          taxonGroupInfo: null
        };

        if (taxonGroupExternalKey) {
          resolveTaxonGroupInfo(apiBase, taxonGroupExternalKey).then((taxonGroupInfo) => {
            if (element.__tanvisSpeciesAbsentLoadId !== loadId || !element.__tanvisSummaryState) {
              return;
            }

            element.__tanvisSummaryState.taxonGroupInfo = taxonGroupInfo;
            refreshSummary$1(element, getEffectiveLabelModeForElement(element, renderConfig));
          });
        }

        createTableContainer$1({
          Tabulator,
          pageSize,
          tableResponsive: renderConfig.tableResponsive,
          link: renderConfig.link,
          requestPage: async ({ pageNumber, pageSize: requestedPageSize }) => {
            const labelModeForRequest = getEffectiveLabelModeForElement(element, renderConfig);
            const pageResult = await buildSpeciesAbsentTableRecordsPage({
              apiBase,
              year,
              higherGeographyIdentifier,
              taxonFilter,
              pageNumber,
              pageSize: requestedPageSize,
              sort: renderConfig.sort,
              labelMode: labelModeForRequest
            });

            if (element.__tanvisSpeciesAbsentLoadId !== loadId) {
              return {
                data: [],
                last_page: 1,
                last_row: 0
              };
            }

            element.__tanvisSummaryState.year = year;
            element.__tanvisSummaryState.region = renderConfig.region;
            element.__tanvisSummaryState.count = pageResult.totalRows;
            refreshSummary$1(element, labelModeForRequest);
            element.__tanvisLatestRows = pageResult.records;
            return {
              data: pageResult.records,
              last_page: pageResult.totalPages,
              last_row: pageResult.totalRows
            };
          },
          element,
          loadId,
          status
        });

        const hasStylesheet = ensureStylesheetDependency(status, {
          libraryName: 'Tabulator',
          stylesheetHints: ['tabulator.min.css'],
          message: 'Tabulator stylesheet is missing. Include tabulator.min.css to ensure the table is styled correctly.'
        });

        if (hasStylesheet) {
          status.clear();
        }

      }
    };
  }

  function rerenderTableRows(element, { labelMode }) {
    const tableContainer = element?.querySelector('[data-tanvis-table-container="true"]');
    if (!tableContainer?.__tanvisTable) {
      return;
    }

    const table = tableContainer.__tanvisTable;
    const tableRows = typeof table?.getData === 'function' ? table.getData() : null;
    const rows = Array.isArray(tableRows) && tableRows.length > 0
      ? tableRows
      : (Array.isArray(element.__tanvisLatestRows) ? element.__tanvisLatestRows : []);

    const remappedRows = rows.map((row) => ({
      ...row,
      taxonGroup: formatGroupName({
        title: row?.taxonGroupTitle,
        friendly: row?.taxonGroupFriendly
      }, labelMode)
    }));

    if (typeof table.setData === 'function') {
      table.setData(remappedRows);
    }

    element.__tanvisLatestRows = remappedRows;
  }

  function createSummary$1(year, count, region, taxonFilter) {
    const summary = document.createElement('div');
    summary.classList.add('tanvis-table-header-text');
    setTextWithEmphasis(summary, buildSummaryParts(year, count, region, taxonFilter, ''));
    return summary;
  }

  function buildSummaryParts(year, count, region, taxonFilter, taxonGroupName) {
    return [
      `${count} species with last record date on or before `,
      { emphasis: String(year) },
      ' for ',
      { emphasis: formatTableRegionLabel$1(region) },
      ...getHigherTaxonSummaryParts(taxonFilter, taxonGroupName)
    ];
  }

  function refreshSummary$1(element, labelMode) {
    const state = element.__tanvisSummaryState;
    const summary = element.__tanvisSummaryElement;
    if (!state || !summary) {
      return;
    }

    const taxonGroupName = state.taxonGroupInfo ? formatGroupName(state.taxonGroupInfo, labelMode) : '';
    setTextWithEmphasis(summary, buildSummaryParts(
      state.year,
      state.count,
      state.region,
      state.taxonFilter,
      taxonGroupName
    ));
  }

  function formatTableRegionLabel$1(region) {
    return formatRegionLabel(region);
  }

  function createTableContainer$1({ Tabulator, pageSize, tableResponsive, link, requestPage, element, loadId, status }) {
    const container = document.createElement('div');
    element.appendChild(container);
    const responsiveLayout = tableResponsive === 'false'
      ? false
      : tableResponsive ?? 'collapse';

    const table = new Tabulator(container, {
      columns: [...columns, ...createLinkColumns(link)],
      layout: 'fitDataFill',
      responsiveLayout,
      pagination: true,
      paginationMode: 'remote',
      paginationSize: pageSize,
      placeholder: 'No records found',
      ajaxURL: 'custom_handler',
      ajaxURLGenerator: function ajaxURLGenerator(url) {
        return url;
      },
      ajaxRequestFunc: async (url, config, params) => {
        try {
          const pageNumber = Number(params?.page || 1);
          const requestedPageSize = Number(params?.size || pageSize);
          return await requestPage({ pageNumber, pageSize: requestedPageSize });
        } catch (error) {
          if (element.__tanvisSpeciesAbsentLoadId === loadId) {
            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to render species absent since table'));
          }
          throw error;
        }
      }
    });

    table.on('rowClick', (event, row) => {
      const speciesId = row?.getData?.()?.speciesId;
      if (!speciesId) {
        return;
      }

      const rowSelectedEvent = new CustomEvent('taxon-identified', {
        detail: { speciesId },
        bubbles: true,
        cancelable: true
      });

      container.dispatchEvent(rowSelectedEvent);
    });

    container.dataset.tanvisTableContainer = 'true';
    container.__tanvisTable = table;
    return { container, table };
  }

  async function buildSpeciesAbsentTableRecordsPage({ apiBase, year, higherGeographyIdentifier, taxonFilter, pageNumber, pageSize, sort, labelMode = 'scientific' }) {
    const cutoffDate = `${year}-12-31`;
    const offset = (pageNumber - 1) * pageSize;
    const payload = await fetchTaxonStatsAbsentSince({
      apiBase,
      cutoffDate,
      higherGeographyIdentifier,
      taxonFilter,
      sort,
      limit: pageSize,
      offset
    });

    const taxonStatsRows = getListData$3(payload);
    const totalRows = getTotalCount$1(payload);
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

    return {
      records: taxonStatsRows.map((row) => {
        return {
          speciesId: row.taxon_identifier,
          taxonScientificNameIdentifier: row.taxon__scientific_name_identifier,
          scientificName: `<i>${row.taxon__scientific_name || ''}</i>`,
          commonName: formatVernacularName(row),
          lastRecordDate: row.last_record_date,
          lastRecorder: row.last_recorder,
          occurrencesCount: row.occurrences_count,
          gridSquareCount: row.grid_square_count,
          taxonGroup: formatGroupName({ title: row.taxon_group__title, friendly: row.taxon_group__friendly }, labelMode),
          taxonGroupTitle: row.taxon_group__title,
          taxonGroupFriendly: row.taxon_group__friendly,
          vcNumber: row.geographic_region_identifier
        };
      }),
      totalRows,
      totalPages
    };
  }

  async function fetchTaxonStatsAbsentSince({ apiBase, cutoffDate, higherGeographyIdentifier, taxonFilter, sort, limit, offset }) {
    const resourceUrl = resolveResourceUrl$4(apiBase, TAXON_STATS_RESOURCE$2);
    const pageUrl = new URL(resourceUrl.toString());
    pageUrl.searchParams.set('last_record_date[lte]', cutoffDate);
    pageUrl.searchParams.set('include', taxonFilter && taxonFilter.key !== 'taxon_group__external_key[eq]'
      ? 'taxon,taxon-group,taxon-rank,parent-taxa'
      : 'taxon,taxon-group,taxon-rank');
    pageUrl.searchParams.set('taxon_rank__rank[eq]', 'Species');
    const vcId = higherGeographyIdentifier === undefined ? null : higherGeographyIdentifier;
    pageUrl.searchParams.set('higher_geography_identifier[eq]', String(vcId));
    if (taxonFilter) {
      pageUrl.searchParams.set(taxonFilter.key, taxonFilter.value);
    }
    pageUrl.searchParams.set('limit', String(limit));
    pageUrl.searchParams.set('offset', String(offset));
    pageUrl.searchParams.set('sort', sort === 'records' ? '-occurrences_count' : sort === 'tetrads' ? '-grid_square_count' : sort === 'group' ? 'taxon_group__title' : '-last_record_date');

    const payload = await fetchJson$8(pageUrl.toString(), 'Failed to load taxon-stats');
    return payload || {};
  }

  function resolveResourceUrl$4(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$8(url, defaultErrorMessage) {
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

  function getListData$3(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  function getTotalCount$1(payload) {
    if (Number.isFinite(payload?.meta?.total)) {
      return Number(payload.meta.total);
    }

    if (Number.isFinite(payload?.total)) {
      return Number(payload.total);
    }

    if (Number.isFinite(payload?.last_row)) {
      return Number(payload.last_row);
    }

    return getListData$3(payload).length;
  }

  function formatVernacularName(taxon) {
    const plural = taxon?.taxon__vernacular_names;
    if (Array.isArray(plural)) {
      return plural.join(', ');
    }

    return taxon?.vernacular_name || '';
  }

  function formatGroupName(group, labelMode = 'scientific') {
    const parsedNames = parseTaxonGroupDisplayNames(group);
    const displayName = labelMode === 'vernacular'
      ? (parsedNames.vernacularName || parsedNames.scientificName)
      : (parsedNames.scientificName || parsedNames.vernacularName);
    return displayName;
  }

  const taxonGroupsByApiBase = new Map();

  // Resolved independently of table rows so the name is available even when a query returns no records.
  async function resolveTaxonGroupInfo(apiBase, taxonGroupExternalKey) {
    if (!taxonGroupExternalKey) {
      return null;
    }

    if (!taxonGroupsByApiBase.has(apiBase)) {
      taxonGroupsByApiBase.set(apiBase, fetchTaxonGroupsMap(apiBase));
    }

    const groupsMap = await taxonGroupsByApiBase.get(apiBase);
    return groupsMap.get(taxonGroupExternalKey) || null;
  }

  async function fetchTaxonGroupsMap(apiBase) {
    try {
      const resourceUrl = resolveResourceUrl$4(apiBase, 'taxon-groups');
      const payload = await fetchJson$8(resourceUrl.toString(), 'Failed to load taxon groups');
      const groups = getListData$3(payload);
      const map = new Map();
      for (const group of groups) {
        if (group?.external_key) {
          map.set(group.external_key, { title: group.title, friendly: group.friendly });
        }
      }
      return map;
    } catch {
      return new Map();
    }
  }

  function regionToHigherGeographyIdentifier(region) {
    return getRegionApiIdentifier(region);
  }

  function clearControlSubscription$6(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
  }

  function getEffectiveRegion$7(config) {
    if (!config.control) {
      return normalizeRegionContractValue(config.region);
    }

    if (typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function getConfiguredPageSize$1(config) {
    const configuredPageSize = Number(config?.pageSize ?? config?.['data-vis-page-size'] ?? config?.['data-visPageSize'] ?? DEFAULT_PAGE_SIZE$1);
    if (!Number.isFinite(configuredPageSize) || configuredPageSize <= 0) {
      return DEFAULT_PAGE_SIZE$1;
    }

    return configuredPageSize;
  }

  function getEffectiveLabelMode(config, fallbackMode) {
    if (fallbackMode) {
      return fallbackMode;
    }

    const explicitControlValue = readControlLanguageValue(config);
    if (explicitControlValue) {
      return explicitControlValue;
    }

    if (config?.language) {
      return config.language;
    }

    return 'scientific';
  }

  function readControlLanguageValue(config) {
    if (!config.control || typeof document === 'undefined') {
      return '';
    }

    const controlElement = document.getElementById(config.control);
    const controlLanguageValue = controlElement?.dataset?.visTaxonGroupLabelMode || controlElement?.dataset?.visLanguage || '';
    if (controlLanguageValue) {
      return controlLanguageValue;
    }

    return '';
  }

  function getEffectiveLabelModeForElement(element, config) {
    return element?.dataset?.visTaxonGroupLabelMode || getEffectiveLabelMode(config);
  }

  function getTabulatorGlobal$2() {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.Tabulator || null;
  }

  const speciesAbsentTableAdapter = createSpeciesAbsentTableAdapter();

  function renderSpeciesAbsentTable(element, config) {
    speciesAbsentTableAdapter.render(element, config);
  }

  function resolveResourceUrl$3(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$7(url, defaultErrorMessage) {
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

  function getListData$2(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  function formatGbThreatStatus(value) {
    if (value === undefined || value === null || value === '') {
      return 'None specified';
    }
    return translateStatusCode(String(value));
  }

  function formatGbRarityStatus(value) {
    if (value === undefined || value === null || value === '') {
      return 'None specified';
    }

    const statuses = String(value)
      .split(';')
      .map((status) => status.trim())
      .filter(Boolean);
    const displayedStatuses = statuses.length > 1
      ? statuses.filter((status) => status !== 'None')
      : statuses;

    return displayedStatuses.length > 0
      ? displayedStatuses.map(translateStatusCode).join('; ')
      : 'None specified';
  }

  function formatRarityCategory(value) {
    if (value === undefined || value === null || value === '') {
      return 'None specified';
    }
    switch (value) {
      case '1':
        return 'Rare';
      case '2':
        return 'Scarce';
      case '3':
        return 'Uncommon';
      case '4':
        return 'Frequent';
      case '5':
        return 'Common';
      default:
        return String(value);
    }
  }

  function formatPercentage(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return '0.0%';
    }
    return `${parsed.toFixed(1)}%`;
  }

  function formatFrequencyTrend(value) {
    if (value === undefined || value === null || value === '') {
      return 'None specified';
    }
    return String(value).replace(/_/g, ' ');
  }

  function translateStatusCode(value) {
    switch (value) {
      case 'DD':
        return 'Data Deficient';
      case 'LC':
        return 'Least Concern';
      case 'NT':
        return 'Near Threatened';
      case 'VU':
        return 'Vulnerable';
      case 'EN':
        return 'Endangered';
      case 'CR':
        return 'Critically Endangered';
      case 'RE':
        return 'Regionally Extinct';
      case 'EW':
        return 'Extinct in the Wild';
      case 'EX':
        return 'Extinct';
      case 'NE':
        return 'Not Evaluated';
      case 'NR':
        return 'Nationally Rare';
      case 'NS':
        return 'Nationally Scarce';
      default:
        return String(value);
    }
  }

  const TAXON_STATS_RESOURCE$1 = 'taxon-stats';
  const COLUMNS = [
    { title: 'Order', field: 'order__scientific_name' },
    { title: 'Superfamily', field: 'superfamily__scientific_name' },
    { title: 'Family', field: 'family__scientific_name' },
    { title: 'Species', field: 'taxon__scientific_name' },
    { title: 'Authority', field: 'taxon__scientific_name_authorship' },
    { title: 'Vernacular', field: 'taxon__vernacular_name' },
    { title: 'GB threat status', field: 'taxon__gb_red_list', formatter: (cell) => formatGbThreatStatus(cell.getValue()) },
    { title: 'GB rarity status', field: 'taxon__gb_status', formatter: (cell) => formatGbRarityStatus(cell.getValue()) },
    { title: 'Regional frequency', field: 'taxon__rarity_category', formatter: (cell) => formatRarityCategory(cell.getValue()) },
    { title: 'Occurrences', field: 'occurrences_count' },
    { title: 'Tetrads', field: 'grid_square_count' },
    { title: 'Occupied square percentage', field: 'occupied_square_percentage', formatter: (cell) => formatPercentage(cell.getValue()) },
    { title: 'Frequency trend', field: 'frequency_trend_state', formatter: (cell) => formatFrequencyTrend(cell.getValue()) },
    { title: 'First record date', field: 'first_record_date' },
    { title: 'Last record date', field: 'last_record_date' },
    { title: 'Recs per year (all years)', field: 'mean_occurrences_per_year', formatter: (cell) => formatMeanOccurrencesPerYear(cell.getValue()) },
    { title: 'TVK', field: 'taxon__scientific_name_identifier' },
    { title: 'Taxon ID', field: 'taxon_identifier' }
  ];

  function createTaxonomyChecklistTableAdapter() {
    return {
      name: 'taxonomy-checklist-table',
      render(element, config) {
        clearControlSubscription$5(element);
        destroyTable(element);
        clearElement(element);
        delete element.__tanvisTaxonomyChecklistSummaryElement;
        delete element.__tanvisTaxonomyChecklistSummaryState;

        const status = createVisStatusReporter(element);
        const loadId = (element.__tanvisTaxonomyChecklistLoadId || 0) + 1;
        element.__tanvisTaxonomyChecklistLoadId = loadId;

        const effectiveRegion = getEffectiveRegion$6(config);
        const taxonFilter = getEffectiveTaxonFilter(config);
        const regionValue = effectiveRegion === undefined || effectiveRegion === null ? '' : String(effectiveRegion);
        const taxonFilterValue = taxonFilter ? `${taxonFilter.key}:${taxonFilter.value}` : '';
        const taxonGroupName = getEffectiveTaxonGroupName(config, taxonFilter);
        element.dataset.visRegion = regionValue;
        element.__tanvisTaxonomyChecklistFilter = taxonFilterValue;
        element.__tanvisTaxonomyChecklistGroupName = taxonGroupName;

        if (config.control) {
          element.__tanvisControlCleanup = subscribeToControl(config.control, (event) => {
            if (event?.type === 'language-change') {
              const nextTaxonGroupName = getEffectiveTaxonGroupName(
                config,
                getEffectiveTaxonFilter(config)
              );
              if (nextTaxonGroupName !== element.__tanvisTaxonomyChecklistGroupName) {
                element.__tanvisTaxonomyChecklistGroupName = nextTaxonGroupName;
                if (element.__tanvisTaxonomyChecklistSummaryState) {
                  element.__tanvisTaxonomyChecklistSummaryState.groupName = nextTaxonGroupName;
                }
                updateChecklistTitle(element);
              }
              return;
            }

            if (event?.type !== 'region-change' && event?.type !== 'higher-taxon-change') {
              return;
            }

            const nextRegion = getEffectiveRegion$6(config);
            const nextTaxonFilter = getEffectiveTaxonFilter(config);
            const nextRegionValue = nextRegion === undefined || nextRegion === null ? '' : String(nextRegion);
            const nextTaxonFilterValue = nextTaxonFilter ? `${nextTaxonFilter.key}:${nextTaxonFilter.value}` : '';
            const nextTaxonGroupName = getEffectiveTaxonGroupName(config, nextTaxonFilter);
            if (nextRegionValue === element.dataset.visRegion
              && nextTaxonFilterValue === element.__tanvisTaxonomyChecklistFilter) {
              if (nextTaxonGroupName !== element.__tanvisTaxonomyChecklistGroupName) {
                element.__tanvisTaxonomyChecklistGroupName = nextTaxonGroupName;
                if (element.__tanvisTaxonomyChecklistSummaryState) {
                  element.__tanvisTaxonomyChecklistSummaryState.groupName = nextTaxonGroupName;
                }
                updateChecklistTitle(element);
              }
              return;
            }

            createTaxonomyChecklistTableAdapter().render(element, config);
          });
        }

        if (!taxonFilter) {
          status.clear();
          renderPlaceholder$4(element);
          return;
        }

        const Tabulator = getTabulatorGlobal$1();
        if (!Tabulator) {
          status.showError('Tabulator is not available. Include the Tabulator script before Tanvis.');
          return;
        }

        status.showInfo('Loading...');
        const apiBase = resolveApiBase();
        const higherGeographyIdentifier = getRegionApiIdentifier(effectiveRegion);
        const url = buildTaxonomyChecklistUrl(apiBase, higherGeographyIdentifier, taxonFilter);

        fetchJson$7(url.toString(), 'Failed to load taxonomy checklist')
          .then((payload) => {
            if (element.__tanvisTaxonomyChecklistLoadId !== loadId) {
              return;
            }

            const rows = getListData$2(payload);
            const currentTaxonGroupName = getEffectiveTaxonGroupName(config, taxonFilter, rows);
            element.__tanvisTaxonomyChecklistGroupName = currentTaxonGroupName;
            const summary = document.createElement('div');
            summary.classList.add('tanvis-table-header-text');
            element.appendChild(summary);
            element.__tanvisTaxonomyChecklistSummaryElement = summary;
            element.__tanvisTaxonomyChecklistSummaryState = {
              count: rows.length,
              taxonFilter,
              region: effectiveRegion,
              groupName: currentTaxonGroupName
            };
            updateChecklistTitle(element);

            const container = document.createElement('div');
            element.appendChild(container);
            element.__tanvisTaxonomyChecklistTable = new Tabulator(container, {
              columns: getChecklistColumns(rows),
              data: sortChecklistRows(rows),
              layout: 'fitDataFill',
              pagination: true,
              paginationMode: 'local',
              paginationSize: getPageSize(config),
              responsiveLayout: config.tableResponsive === 'false'
                ? false
                : config.tableResponsive ?? 'collapse'
            });
            container.dataset.tanvisTableContainer = 'true';

            if (config.downloadButton === true) {
              const button = document.createElement('button');
              button.type = 'button';
              button.classList.add('tanvis-table-download-button');
              button.textContent = 'Download';
              button.addEventListener('click', () => {
                const state = element.__tanvisTaxonomyChecklistSummaryState;
                const higherGroup = getChecklistHigherGroup(state.taxonFilter, state.groupName);
                const filename = buildChecklistFilename(state.region, higherGroup);
                element.__tanvisTaxonomyChecklistTable.download('csv', filename);
              });
              element.appendChild(button);
            }

            const hasStylesheet = ensureStylesheetDependency(status, {
              libraryName: 'Tabulator',
              stylesheetHints: ['tabulator.min.css'],
              message: 'Tabulator stylesheet is missing. Include tabulator.min.css to ensure the table is styled correctly.'
            });
            if (hasStylesheet) {
              status.clear();
            }
          })
          .catch((error) => {
            if (element.__tanvisTaxonomyChecklistLoadId !== loadId) {
              return;
            }

            destroyTable(element);
            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to load taxonomy checklist'));
          });
      }
    };
  }

  function getEffectiveTaxonGroupName(config, taxonFilter, rows = []) {
    if (taxonFilter?.key !== 'taxon_group__external_key[eq]') {
      return '';
    }

    const groupId = taxonFilter.value;
    let labelMode = 'scientific';
    if (config.control && typeof document !== 'undefined') {
      const controlElement = document.getElementById(config.control);
      if (controlElement) {
        labelMode = controlElement.dataset.visTaxonGroupLabelMode
          || controlElement.dataset.visLanguage
          || labelMode;
      }

      const latestEvent = getLatestControlEvent(config.control);
      if (latestEvent?.type === 'higher-taxon-change'
        && latestEvent.taxonGroup === groupId
        && latestEvent.taxonGroupName) {
        return latestEvent.taxonGroupName;
      }

      if (controlElement?.dataset.visTaxonGroup === groupId && controlElement.dataset.visTaxonGroupName) {
        return controlElement.dataset.visTaxonGroupName;
      }
    }

    const groupRow = rows.find((row) => hasValue(row?.taxon_group__title));
    if (groupRow) {
      const names = parseTaxonGroupDisplayNames({
        title: groupRow.taxon_group__title,
        friendly: groupRow.taxon_group__friendly
      });
      const displayName = labelMode === 'vernacular'
        ? (names.vernacularName || names.scientificName)
        : (names.scientificName || names.vernacularName);
      if (displayName) {
        return displayName;
      }
    }

    return groupId;
  }

  function updateChecklistTitle(element) {
    const summary = element.__tanvisTaxonomyChecklistSummaryElement;
    const state = element.__tanvisTaxonomyChecklistSummaryState;
    if (!summary || !state) {
      return;
    }

    const higherGroup = getChecklistHigherGroup(state.taxonFilter, state.groupName);
    clearElement(summary);
    summary.appendChild(document.createTextNode(
      `Checklist of ${state.count} species belonging to ${higherGroup.label} `
    ));
    summary.appendChild(createEmphasis(higherGroup.name));
    summary.appendChild(document.createTextNode(' which have been recorded in '));
    summary.appendChild(createEmphasis(formatRegionLabel(state.region)));
  }

  function getChecklistHigherGroup(taxonFilter, groupName) {
    if (taxonFilter.key === 'family__scientific_name[eq]') {
      return { label: 'the family', name: taxonFilter.value };
    }
    if (taxonFilter.key === 'order__scientific_name[eq]') {
      return { label: 'the order', name: taxonFilter.value };
    }
    return { label: 'the group', name: groupName || taxonFilter.value };
  }

  function createEmphasis(text) {
    const emphasis = document.createElement('em');
    emphasis.textContent = text;
    return emphasis;
  }

  function buildChecklistFilename(region, higherGroup) {
    const regionPart = sanitizeFilenamePart(formatRegionLabel(region));
    const taxonPart = sanitizeFilenamePart(
      `${higherGroup.label.replace(/^the /, '')}-${higherGroup.name}`
    );
    return `taxonomy-checklist-${regionPart}-${taxonPart}.csv`;
  }

  function sanitizeFilenamePart(value) {
    return String(value)
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function buildTaxonomyChecklistUrl(apiBase, higherGeographyIdentifier, taxonFilter) {
    const url = resolveResourceUrl$3(apiBase, TAXON_STATS_RESOURCE$1);
    const includesTaxonGroup = taxonFilter.key === 'taxon_group__external_key[eq]';
    url.searchParams.set('include', includesTaxonGroup
      ? 'taxon,taxon-rank,parent-taxa,taxon-group'
      : 'taxon,taxon-rank,parent-taxa');
    url.searchParams.set('occurrences_count[gte]', '1');
    url.searchParams.set('taxon_rank[eq]', 'species');
    url.searchParams.set('higher_geography_identifier[eq]', String(higherGeographyIdentifier ?? null));
    url.searchParams.set(taxonFilter.key, taxonFilter.value);
    url.searchParams.set('limit', '5000');
    return url;
  }

  function getEffectiveRegion$6(config) {
    if (!config.control || typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')) {
      return normalizeRegionContractValue(controlElement.dataset.visRegion);
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function getEffectiveTaxonFilter(config) {
    const familyName = getEffectiveTaxonValue(config, 'visTaxonFamily', 'taxonFamily', config.familyName);
    if (familyName) {
      return { key: 'family__scientific_name[eq]', value: familyName };
    }

    const orderName = getEffectiveTaxonValue(config, 'visTaxonOrder', 'taxonOrder', config.orderName);
    if (orderName) {
      return { key: 'order__scientific_name[eq]', value: orderName };
    }

    const groupId = getEffectiveTaxonValue(config, 'visTaxonGroup', 'taxonGroup', config.groupId);
    return groupId
      ? { key: 'taxon_group__external_key[eq]', value: groupId }
      : null;
  }

  function getEffectiveTaxonValue(config, datasetName, eventProperty, configValue) {
    if (config.control && typeof document !== 'undefined') {
      const controlElement = document.getElementById(config.control);
      if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, datasetName)) {
        return normalizeTaxonFilterValue(controlElement.dataset[datasetName]);
      }

      const latestEvent = getLatestControlEvent(config.control);
      if (latestEvent?.type === 'higher-taxon-change' && latestEvent[eventProperty] !== undefined) {
        return normalizeTaxonFilterValue(latestEvent[eventProperty]);
      }
    }

    return normalizeTaxonFilterValue(configValue);
  }

  function normalizeTaxonFilterValue(value) {
    return value === undefined || value === null ? '' : String(value).trim();
  }

  function clearControlSubscription$5(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }
    delete element.__tanvisControlCleanup;
  }

  function destroyTable(element) {
    element.__tanvisTaxonomyChecklistTable?.destroy?.();
    delete element.__tanvisTaxonomyChecklistTable;
  }

  function getTabulatorGlobal$1() {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.Tabulator || null;
  }

  function getPageSize(config) {
    const pageSize = Number(config?.pageSize ?? 50);
    return Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 50;
  }

  function getChecklistColumns(rows) {
    const hasSuperfamily = rows.some((row) => hasValue(row?.superfamily__scientific_name));
    return COLUMNS
      .filter((column) => column.field !== 'superfamily__scientific_name' || hasSuperfamily)
      .map((column) => ({ ...column, headerSort: false }));
  }

  function sortChecklistRows(rows) {
    const sortFields = ['order__scientific_name', 'family__scientific_name', 'taxon__scientific_name'];
    return [...rows].sort((left, right) => {
      for (const field of sortFields) {
        const leftValue = String(left?.[field] ?? '').trim();
        const rightValue = String(right?.[field] ?? '').trim();
        if (!leftValue && rightValue) {
          return 1;
        }
        if (leftValue && !rightValue) {
          return -1;
        }

        const comparison = leftValue.localeCompare(rightValue, undefined, {
          numeric: true,
          sensitivity: 'base'
        });
        if (comparison !== 0) {
          return comparison;
        }
      }

      return 0;
    });
  }

  function hasValue(value) {
    return value !== undefined && value !== null && String(value).trim() !== '';
  }

  function renderPlaceholder$4(element) {
    const doc = element?.ownerDocument || document;
    const placeholder = doc.createElement('div');
    placeholder.dataset.tanvisTaxonomyChecklistTable = 'placeholder';
    placeholder.textContent = 'No taxon group, order or family specified.';
    element.appendChild(placeholder);
  }

  function formatMeanOccurrencesPerYear(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed.toFixed(1) : '0.0';
  }

  const taxonomyChecklistTableAdapter = createTaxonomyChecklistTableAdapter();

  function renderTaxonomyChecklistTable(element, config) {
    taxonomyChecklistTableAdapter.render(element, config);
  }

  async function fetchTaxonInfo(apiBase, taxonIdentifier) {
    if (!taxonIdentifier) {
      return null;
    }

    const taxonUrl = resolveResourceUrl$3(apiBase, `taxa/${encodeURIComponent(taxonIdentifier)}`);
    taxonUrl.searchParams.set('include', 'taxon-rank');
    const payload = await fetchJson$7(taxonUrl.toString(), 'Failed to load taxon rank');
    const taxon = Array.isArray(payload?.data)
      ? payload.data[0]
      : payload?.data ?? payload;

    return {
      rank: taxon?.taxon_rank__rank ?? null,
      scientificName: taxon?.taxon__scientific_name ?? taxon?.scientific_name ?? null
    };
  }

  function applyTaxonOccurrenceFilter(pageUrl, taxonIdentifier, taxonInfo) {
    const rank = taxonInfo?.rank;
    const scientificName = taxonInfo?.scientificName;

    if (rank && rank !== 'Species' && scientificName) {
      pageUrl.searchParams.set('include', 'taxon,parent-taxa');
      pageUrl.searchParams.set(`${rank.toLowerCase()}__scientific_name`, scientificName);
    } else {
      pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);
    }

    return pageUrl;
  }

  const OCCURRENCES_RESOURCE$2 = 'occurrences';
  const SPECIES_MAP_DATA_APPLIED_EVENT$1 = 'species-map-data-applied';
  const DEFAULT_PAGE_SIZE = 10;
  const DEFAULT_PLACEHOLDER_TEXT$4 = 'No species selected.';

  // Update this map to change how occurrence attributes are titled in the table.
  const COLUMN_TITLE_OVERRIDES = {
    grid_ref: 'Grid ref',
    grid_ref_2km: 'Tetrad',
    locality: 'Location',
    recorded_by: 'Recorder',
    identified_by: 'Identifier',
    identification_verification_status: 'Verification',
    sex: 'Sex',
    life_stage: 'Stage',
    organism_quantity: 'Quantity',
    higher_geography_identifier: 'Regions',
    data_provider_name: 'Data provider',
    data_resource_name: 'Dataset',
    license: 'License'
  };
  const EXPECTED_OCCURRENCE_FIELDS = new Set(Object.keys(COLUMN_TITLE_OVERRIDES));

  function createRecordsTableAdapter() {
    return {
      name: 'records-table',
      render(element, config) {
        clearControlSubscription$4(element);
        clearTaxonIdSourceSubscription$8(element);
        delete element.__tanvisRecordsTableInstance;
        delete element.__tanvisSummaryElement;
        delete element.__tanvisSummaryState;
        const status = createVisStatusReporter(element);
        clearElement(element);
        status.showInfo('Loading...');

        const effectiveRegion = getEffectiveRegion$5(config);
        const renderConfig = effectiveRegion === config.region
          ? config
          : {
              ...config,
              region: effectiveRegion
            };

        const taxonIdentifier = resolveTaxonIdentifier$5(element, renderConfig);
        const apiBase = resolveApiBase();
        const loadId = (element.__tanvisRecordsTableLoadId || 0) + 1;
        element.__tanvisRecordsTableLoadId = loadId;
        let occurrenceDataGeneration = 0;
        let activeGridReference = renderConfig.gridReference;
        element.dataset.visRegion = normalizeRegionDatasetValue$1(renderConfig.region);
        element.dataset.visTaxonid = taxonIdentifier;
        const pageSize = getConfiguredPageSize(renderConfig);
        let taxonInfoPromise;
        const getTaxonInfoForRender = () => {
          if (!taxonInfoPromise) {
            taxonInfoPromise = fetchTaxonInfo(apiBase, taxonIdentifier).catch(() => null);
          }
          return taxonInfoPromise;
        };

        if (renderConfig.control) {
          element.__tanvisControlCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event || event.type !== 'region-change') {
              return;
            }

            const nextRegion = getEffectiveRegion$5(renderConfig);
            if (normalizeRegionDatasetValue$1(nextRegion) === element.dataset.visRegion) {
              return;
            }

            createRecordsTableAdapter().render(element, {
              ...renderConfig,
              region: nextRegion
            });
          });
        }

        if (renderConfig.taxonIdSource) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$8(
            renderConfig.taxonIdSource,
            (speciesId) => {
              if (!speciesId || (speciesId === element.dataset.visTaxonid && !renderConfig.gridReference)) {
                return;
              }

              createRecordsTableAdapter().render(element, {
                ...renderConfig,
                taxonId: speciesId,
                gridReference: undefined
              });
            },
            ({ taxonId, gridReference }) => {
              createRecordsTableAdapter().render(element, {
                ...renderConfig,
                taxonId,
                gridReference
              });
            },
            () => {
              occurrenceDataGeneration += 1;
              activeGridReference = undefined;
              showNoSpeciesSelected(element);
            }
          );
        }

        if (!taxonIdentifier) {
          clearElement(element);
          status.clear();
          renderPlaceholder$3(element);
          return;
        }

        const Tabulator = getTabulatorGlobal();

        if (!Tabulator) {
          clearElement(element);
          status.showError('Tabulator is not available. Include the Tabulator script before Tanvis.');
          return;
        }

        clearElement(element);
        const summary = createSummary(taxonIdentifier, 0, renderConfig.region, renderConfig.gridReference);
        element.appendChild(summary);
        element.__tanvisSummaryElement = summary;
        element.__tanvisSummaryState = {
          taxonIdentifier,
          region: renderConfig.region,
          gridReference: renderConfig.gridReference,
          count: 0
        };

        createTableContainer({
          Tabulator,
          pageSize,
          tableResponsive: renderConfig.tableResponsive,
          getRequestGeneration: () => occurrenceDataGeneration,
          requestPage: async ({ pageNumber, pageSize: requestedPageSize, requestGeneration }) => {
            const taxonInfo = await getTaxonInfoForRender();
            if (
              element.__tanvisRecordsTableLoadId !== loadId
              || requestGeneration !== occurrenceDataGeneration
            ) {
              return {
                data: [],
                last_page: 1,
                last_row: 0
              };
            }

            const pageResult = await buildRecordsTablePage({
              apiBase,
              taxonIdentifier,
              taxonInfo,
              region: renderConfig.region,
              gridReference: activeGridReference,
              pageNumber,
              pageSize: requestedPageSize
            });

            if (
              element.__tanvisRecordsTableLoadId !== loadId
              || requestGeneration !== occurrenceDataGeneration
            ) {
              return {
                data: [],
                last_page: 1,
                last_row: 0
              };
            }

            element.__tanvisSummaryState.count = pageResult.totalRows;
            refreshSummary(element);
            return {
              data: pageResult.records,
              last_page: pageResult.totalPages,
              last_row: pageResult.totalRows
            };
          },
          element,
          loadId,
          status
        });

        const hasStylesheet = ensureStylesheetDependency(status, {
          libraryName: 'Tabulator',
          stylesheetHints: ['tabulator.min.css'],
          message: 'Tabulator stylesheet is missing. Include tabulator.min.css to ensure the table is styled correctly.'
        });

        if (hasStylesheet) {
          status.clear();
        }
      }
    };
  }

  function resolveTaxonIdentifier$5(element, config) {
    const fromConfig = normalizeValue$5(config?.taxonId);
    if (fromConfig) {
      return fromConfig;
    }

    const fromDataset = normalizeValue$5(element?.dataset?.visTaxonid);
    if (fromDataset) {
      return fromDataset;
    }
    return '';
  }

  function normalizeValue$5(value) {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  function normalizeRegionDatasetValue$1(region) {
    if (region === undefined || region === null) {
      return '';
    }

    return String(region);
  }

  function renderPlaceholder$3(element) {
    const doc = element?.ownerDocument || document;
    const placeholder = doc.createElement('div');
    placeholder.dataset.tanvisRecordsTable = 'placeholder';
    placeholder.textContent = DEFAULT_PLACEHOLDER_TEXT$4;
    element.appendChild(placeholder);
  }

  function createSummary(taxonIdentifier, count, region, gridReference) {
    const summary = document.createElement('div');
    summary.classList.add('tanvis-table-header-text');
    summary.textContent = buildSummaryText(count, region, gridReference);
    return summary;
  }

  function buildSummaryText(count, region, gridReference) {
    const location = normalizeValue$5(gridReference) || formatTableRegionLabel(region);
    return `${count} records in ${location}`;
  }

  function refreshSummary(element) {
    const state = element.__tanvisSummaryState;
    const summary = element.__tanvisSummaryElement;
    if (!state || !summary) {
      return;
    }

    summary.textContent = buildSummaryText(state.count, state.region, state.gridReference);
  }

  function showNoSpeciesSelected(element) {
    const table = element?.__tanvisRecordsTableInstance;
    if (typeof table?.clearData === 'function') {
      table.clearData();
    }

    clearElement(element);
    delete element.__tanvisRecordsTableInstance;
    delete element.__tanvisSummaryElement;
    delete element.__tanvisSummaryState;
    renderPlaceholder$3(element);
  }

  function formatTableRegionLabel(region) {
    return formatRegionLabel(region);
  }

  // Columns are not fixed since the table shows whatever attributes the occurrences API returns.
  function createTableContainer({
    Tabulator,
    pageSize,
    tableResponsive,
    requestPage,
    getRequestGeneration,
    element,
    loadId,
    status
  }) {
    const container = document.createElement('div');
    element.appendChild(container);
    const responsiveLayout = tableResponsive === 'false'
      ? false
      : tableResponsive ?? 'collapse';

    const table = new Tabulator(container, {
      autoColumns: true,
      autoColumnsDefinitions: (definitions) => {
        definitions.forEach((definition) => {
          definition.headerSort = false;
        });
        definitions.forEach((definition) => {
          const overrideTitle = COLUMN_TITLE_OVERRIDES[definition.field];
          if (overrideTitle) {
            definition.title = overrideTitle;
          }
        });
        return definitions;
      },
      layout: 'fitDataFill',
      responsiveLayout,
      pagination: true,
      paginationMode: 'remote',
      paginationSize: pageSize,
      placeholder: 'No records found',
      ajaxURL: 'custom_handler',
      ajaxURLGenerator: function ajaxURLGenerator(url) {
        return url;
      },
      ajaxRequestFunc: async (url, config, params) => {
        const requestGeneration = getRequestGeneration();
        try {
          const pageNumber = Number(params?.page || 1);
          const requestedPageSize = Number(params?.size || pageSize);
          return await requestPage({ pageNumber, pageSize: requestedPageSize, requestGeneration });
        } catch (error) {
          if (
            element.__tanvisRecordsTableLoadId === loadId
            && requestGeneration === getRequestGeneration()
          ) {
            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to render records table'));
          }
          throw error;
        }
      }
    });

    container.dataset.tanvisTableContainer = 'true';
    container.__tanvisTable = table;
    element.__tanvisRecordsTableInstance = table;
    return { container, table };
  }

  function getTabulatorGlobal() {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.Tabulator || null;
  }

  async function buildRecordsTablePage({ apiBase, taxonIdentifier, taxonInfo, region, gridReference, pageNumber, pageSize }) {
    const effectivePageSize = Math.max(1, Math.floor(pageSize ?? DEFAULT_PAGE_SIZE));
    const offset = Math.max(0, (Math.max(1, Math.floor(pageNumber || 1)) - 1) * effectivePageSize);

    const resourceUrl = resolveResourceUrl$3(apiBase, OCCURRENCES_RESOURCE$2);
    const pageUrl = new URL(resourceUrl.toString());
    applyTaxonOccurrenceFilter(pageUrl, taxonIdentifier, taxonInfo);
    const includes = new Set((pageUrl.searchParams.get('include') || '').split(',').filter(Boolean));
    includes.add('taxon');
    pageUrl.searchParams.set('include', [...includes].join(','));

    if (region) {
      pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
    }

    if (gridReference) {
      pageUrl.searchParams.set('grid_ref_2km[eq]', String(gridReference));
    }

    pageUrl.searchParams.set('sort', '-to_date');
    pageUrl.searchParams.set('limit', String(effectivePageSize));
    pageUrl.searchParams.set('offset', String(offset));

    const payload = await fetchJson$7(pageUrl.toString(), 'Failed to load occurrences');
    const records = getListData$2(payload).map(transformRecordForDisplay);
    const totalRows = getTotalCount(payload) || records.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / effectivePageSize));

    return {
      records,
      totalRows,
      totalPages
    };
  }

  // Replaces API fields with friendly Source, Taxon and Date columns.
  function transformRecordForDisplay(record) {
    if (!record || typeof record !== 'object') {
      return record;
    }

    const {
      unique_key,
      taxon_identifier,
      from_date,
      to_date,
      taxon__scientific_name,
      data_provider_name,
      data_resource_name,
      license,
      ...rest
    } = record;
    const transformed = {};

    transformed.Taxon = taxon__scientific_name ?? '';

    if (from_date !== undefined || to_date !== undefined) {
      transformed.Date = formatDateRange(from_date, to_date);
    }

    const occurrenceFields = Object.fromEntries(
      Object.entries(rest).filter(([field]) => EXPECTED_OCCURRENCE_FIELDS.has(field))
    );
    const datasetFields = {
      ...(unique_key !== undefined ? { Source: extractSourceFromUniqueKey(unique_key) } : {}),
      data_provider_name: data_provider_name ?? '',
      data_resource_name: data_resource_name ?? '',
      license: license ?? ''
    };
    const orderedOccurrenceFields = {};
    let datasetFieldsAdded = false;
    for (const [field, value] of Object.entries(occurrenceFields)) {
      orderedOccurrenceFields[field] = value;
      if (field === 'higher_geography_identifier') {
        Object.assign(orderedOccurrenceFields, datasetFields);
        datasetFieldsAdded = true;
      }
    }
    if (!datasetFieldsAdded) {
      Object.assign(orderedOccurrenceFields, datasetFields);
    }

    return { ...transformed, ...orderedOccurrenceFields };
  }

  function extractSourceFromUniqueKey(uniqueKey) {
    if (typeof uniqueKey !== 'string') {
      return '';
    }

    const separatorIndex = uniqueKey.indexOf(':');
    return separatorIndex === -1 ? uniqueKey : uniqueKey.slice(0, separatorIndex);
  }

  function formatDateRange(fromDate, toDate) {
    if (!fromDate) {
      return toDate || '';
    }

    if (!toDate || fromDate === toDate) {
      return fromDate;
    }

    return `${fromDate} to ${toDate}`;
  }

  function getTotalCount(payload) {
    if (Number.isFinite(payload?.meta?.total)) {
      return Number(payload.meta.total);
    }

    if (Number.isFinite(payload?.total)) {
      return Number(payload.total);
    }

    if (Number.isFinite(payload?.last_row)) {
      return Number(payload.last_row);
    }

    return getListData$2(payload).length;
  }

  function clearControlSubscription$4(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
  }

  function clearTaxonIdSourceSubscription$8(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
  }

  function subscribeToTaxonIdSource$8(taxonIdSourceId, onSpeciesSelected, onTetradClicked, onMapDataApplied) {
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

    const handleTetradClicked = (event) => {
      console.log('Tetrad clicked event received:', event);
      const taxonId = normalizeValue$5(event?.detail?.taxonId);
      const gridReference = normalizeValue$5(event?.detail?.gridReference);
      if (!taxonId || !gridReference) {
        return;
      }

      onTetradClicked?.({ taxonId, gridReference });
    };

    const handleMapDataApplied = () => {
      onMapDataApplied?.();
    };

    taxonIdSourceElement.addEventListener('taxon-identified', onTaxonIdentified);
    taxonIdSourceElement.addEventListener('tetrad-clicked', handleTetradClicked);
    taxonIdSourceElement.addEventListener(SPECIES_MAP_DATA_APPLIED_EVENT$1, handleMapDataApplied);
    return () => {
      taxonIdSourceElement.removeEventListener('taxon-identified', onTaxonIdentified);
      taxonIdSourceElement.removeEventListener('tetrad-clicked', handleTetradClicked);
      taxonIdSourceElement.removeEventListener(SPECIES_MAP_DATA_APPLIED_EVENT$1, handleMapDataApplied);
    };
  }

  function getEffectiveRegion$5(config) {
    if (!config.control || typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (
      controlElement
      && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')
      && normalizedControlRegionValue !== undefined
      && normalizedControlRegionValue !== null
      && normalizedControlRegionValue !== ''
    ) {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function getConfiguredPageSize(config) {
    const configuredPageSize = Number(config?.pageSize ?? DEFAULT_PAGE_SIZE);
    if (!Number.isFinite(configuredPageSize) || configuredPageSize <= 0) {
      return DEFAULT_PAGE_SIZE;
    }

    return configuredPageSize;
  }

  const recordsTableAdapter = createRecordsTableAdapter();

  function renderRecordsTable(element, config) {
    recordsTableAdapter.render(element, config);
  }

  // DEFLATE is a complex format; to read this code, you should probably check the RFC first:
  // https://tools.ietf.org/html/rfc1951
  // You may also wish to take a look at the guide I made about this program:
  // https://gist.github.com/101arrowz/253f31eb5abc3d9275ab943003ffecad
  // Some of the following code is similar to that of UZIP.js:
  // https://github.com/photopea/UZIP.js
  // However, the vast majority of the codebase has diverged from UZIP.js to increase performance and reduce bundle size.
  // Sometimes 0 will appear where -1 would be more appropriate. This is because using a uint
  // is better for memory in most engines (I *think*).

  // aliases for shorter compressed code (most minifers don't do this)
  var u8 = Uint8Array, u16 = Uint16Array, i32 = Int32Array;
  // fixed length extra bits
  var fleb = new u8([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0, /* unused */ 0, 0, /* impossible */ 0]);
  // fixed distance extra bits
  var fdeb = new u8([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, /* unused */ 0, 0]);
  // code length index map
  var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
  // get base, reverse index map from extra bits
  var freb = function (eb, start) {
      var b = new u16(31);
      for (var i = 0; i < 31; ++i) {
          b[i] = start += 1 << eb[i - 1];
      }
      // numbers here are at max 18 bits
      var r = new i32(b[30]);
      for (var i = 1; i < 30; ++i) {
          for (var j = b[i]; j < b[i + 1]; ++j) {
              r[j] = ((j - b[i]) << 5) | i;
          }
      }
      return { b: b, r: r };
  };
  var _a = freb(fleb, 2), fl = _a.b, revfl = _a.r;
  // we can ignore the fact that the other numbers are wrong; they never happen anyway
  fl[28] = 258, revfl[258] = 28;
  var _b = freb(fdeb, 0), revfd = _b.r;
  // map of value to reverse (assuming 16 bits)
  var rev = new u16(32768);
  for (var i = 0; i < 32768; ++i) {
      // reverse table algorithm from SO
      var x = ((i & 0xAAAA) >> 1) | ((i & 0x5555) << 1);
      x = ((x & 0xCCCC) >> 2) | ((x & 0x3333) << 2);
      x = ((x & 0xF0F0) >> 4) | ((x & 0x0F0F) << 4);
      rev[i] = (((x & 0xFF00) >> 8) | ((x & 0x00FF) << 8)) >> 1;
  }
  // create huffman tree from u8 "map": index -> code length for code index
  // mb (max bits) must be at most 15
  // TODO: optimize/split up?
  var hMap = (function (cd, mb, r) {
      var s = cd.length;
      // index
      var i = 0;
      // u16 "map": index -> # of codes with bit length = index
      var l = new u16(mb);
      // length of cd must be 288 (total # of codes)
      for (; i < s; ++i) {
          if (cd[i])
              ++l[cd[i] - 1];
      }
      // u16 "map": index -> minimum code for bit length = index
      var le = new u16(mb);
      for (i = 1; i < mb; ++i) {
          le[i] = (le[i - 1] + l[i - 1]) << 1;
      }
      var co;
      if (r) {
          // u16 "map": index -> number of actual bits, symbol for code
          co = new u16(1 << mb);
          // bits to remove for reverser
          var rvb = 15 - mb;
          for (i = 0; i < s; ++i) {
              // ignore 0 lengths
              if (cd[i]) {
                  // num encoding both symbol and bits read
                  var sv = (i << 4) | cd[i];
                  // free bits
                  var r_1 = mb - cd[i];
                  // start value
                  var v = le[cd[i] - 1]++ << r_1;
                  // m is end value
                  for (var m = v | ((1 << r_1) - 1); v <= m; ++v) {
                      // every 16 bit value starting with the code yields the same result
                      co[rev[v] >> rvb] = sv;
                  }
              }
          }
      }
      else {
          co = new u16(s);
          for (i = 0; i < s; ++i) {
              if (cd[i]) {
                  co[i] = rev[le[cd[i] - 1]++] >> (15 - cd[i]);
              }
          }
      }
      return co;
  });
  // fixed length tree
  var flt = new u8(288);
  for (var i = 0; i < 144; ++i)
      flt[i] = 8;
  for (var i = 144; i < 256; ++i)
      flt[i] = 9;
  for (var i = 256; i < 280; ++i)
      flt[i] = 7;
  for (var i = 280; i < 288; ++i)
      flt[i] = 8;
  // fixed distance tree
  var fdt = new u8(32);
  for (var i = 0; i < 32; ++i)
      fdt[i] = 5;
  // fixed length map
  var flm = /*#__PURE__*/ hMap(flt, 9, 0);
  // fixed distance map
  var fdm = /*#__PURE__*/ hMap(fdt, 5, 0);
  // get end of byte
  var shft = function (p) { return ((p + 7) / 8) | 0; };
  // typed array slice - allows garbage collector to free original reference,
  // while being more compatible than .slice
  var slc = function (v, s, e) {
      if (e == null || e > v.length)
          e = v.length;
      // can't use .constructor in case user-supplied
      return new u8(v.subarray(s, e));
  };
  // error codes
  var ec = [
      'unexpected EOF',
      'invalid block type',
      'invalid length/literal',
      'invalid distance',
      'stream finished',
      'no stream handler',
      , // determined by compression function
      'no callback',
      'invalid UTF-8 data',
      'extra field too long',
      'date not in range 1980-2099',
      'filename too long',
      'stream finishing',
      'invalid zip data'
      // determined by unknown compression method
  ];
  var err = function (ind, msg, nt) {
      var e = new Error(msg || ec[ind]);
      e.code = ind;
      if (Error.captureStackTrace)
          Error.captureStackTrace(e, err);
      if (!nt)
          throw e;
      return e;
  };
  // starting at p, write the minimum number of bits that can hold v to d
  var wbits = function (d, p, v) {
      v <<= p & 7;
      var o = (p / 8) | 0;
      d[o] |= v;
      d[o + 1] |= v >> 8;
  };
  // starting at p, write the minimum number of bits (>8) that can hold v to d
  var wbits16 = function (d, p, v) {
      v <<= p & 7;
      var o = (p / 8) | 0;
      d[o] |= v;
      d[o + 1] |= v >> 8;
      d[o + 2] |= v >> 16;
  };
  // creates code lengths from a frequency table
  var hTree = function (d, mb) {
      // Need extra info to make a tree
      var t = [];
      for (var i = 0; i < d.length; ++i) {
          if (d[i])
              t.push({ s: i, f: d[i] });
      }
      var s = t.length;
      var t2 = t.slice();
      if (!s)
          return { t: et, l: 0 };
      if (s == 1) {
          var v = new u8(t[0].s + 1);
          v[t[0].s] = 1;
          return { t: v, l: 1 };
      }
      t.sort(function (a, b) { return a.f - b.f; });
      // after i2 reaches last ind, will be stopped
      // freq must be greater than largest possible number of symbols
      t.push({ s: -1, f: 25001 });
      var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
      t[0] = { s: -1, f: l.f + r.f, l: l, r: r };
      // efficient algorithm from UZIP.js
      // i0 is lookbehind, i2 is lookahead - after processing two low-freq
      // symbols that combined have high freq, will start processing i2 (high-freq,
      // non-composite) symbols instead
      // see https://reddit.com/r/photopea/comments/ikekht/uzipjs_questions/
      while (i1 != s - 1) {
          l = t[t[i0].f < t[i2].f ? i0++ : i2++];
          r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
          t[i1++] = { s: -1, f: l.f + r.f, l: l, r: r };
      }
      var maxSym = t2[0].s;
      for (var i = 1; i < s; ++i) {
          if (t2[i].s > maxSym)
              maxSym = t2[i].s;
      }
      // code lengths
      var tr = new u16(maxSym + 1);
      // max bits in tree
      var mbt = ln(t[i1 - 1], tr, 0);
      if (mbt > mb) {
          // more algorithms from UZIP.js
          // TODO: find out how this code works (debt)
          //  ind    debt
          var i = 0, dt = 0;
          //    left            cost
          var lft = mbt - mb, cst = 1 << lft;
          t2.sort(function (a, b) { return tr[b.s] - tr[a.s] || a.f - b.f; });
          for (; i < s; ++i) {
              var i2_1 = t2[i].s;
              if (tr[i2_1] > mb) {
                  dt += cst - (1 << (mbt - tr[i2_1]));
                  tr[i2_1] = mb;
              }
              else
                  break;
          }
          dt >>= lft;
          while (dt > 0) {
              var i2_2 = t2[i].s;
              if (tr[i2_2] < mb)
                  dt -= 1 << (mb - tr[i2_2]++ - 1);
              else
                  ++i;
          }
          for (; i >= 0 && dt; --i) {
              var i2_3 = t2[i].s;
              if (tr[i2_3] == mb) {
                  --tr[i2_3];
                  ++dt;
              }
          }
          mbt = mb;
      }
      return { t: new u8(tr), l: mbt };
  };
  // get the max length and assign length codes
  var ln = function (n, l, d) {
      return n.s == -1
          ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1))
          : (l[n.s] = d);
  };
  // length codes generation
  var lc = function (c) {
      var s = c.length;
      // Note that the semicolon was intentional
      while (s && !c[--s])
          ;
      var cl = new u16(++s);
      //  ind      num         streak
      var cli = 0, cln = c[0], cls = 1;
      var w = function (v) { cl[cli++] = v; };
      for (var i = 1; i <= s; ++i) {
          if (c[i] == cln && i != s)
              ++cls;
          else {
              if (!cln && cls > 2) {
                  for (; cls > 138; cls -= 138)
                      w(32754);
                  if (cls > 2) {
                      w(cls > 10 ? ((cls - 11) << 5) | 28690 : ((cls - 3) << 5) | 12305);
                      cls = 0;
                  }
              }
              else if (cls > 3) {
                  w(cln), --cls;
                  for (; cls > 6; cls -= 6)
                      w(8304);
                  if (cls > 2)
                      w(((cls - 3) << 5) | 8208), cls = 0;
              }
              while (cls--)
                  w(cln);
              cls = 1;
              cln = c[i];
          }
      }
      return { c: cl.subarray(0, cli), n: s };
  };
  // calculate the length of output from tree, code lengths
  var clen = function (cf, cl) {
      var l = 0;
      for (var i = 0; i < cl.length; ++i)
          l += cf[i] * cl[i];
      return l;
  };
  // writes a fixed block
  // returns the new bit pos
  var wfblk = function (out, pos, dat) {
      // no need to write 00 as type: TypedArray defaults to 0
      var s = dat.length;
      var o = shft(pos + 2);
      out[o] = s & 255;
      out[o + 1] = s >> 8;
      out[o + 2] = out[o] ^ 255;
      out[o + 3] = out[o + 1] ^ 255;
      for (var i = 0; i < s; ++i)
          out[o + i + 4] = dat[i];
      return (o + 4 + s) * 8;
  };
  // writes a block
  var wblk = function (dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
      wbits(out, p++, final);
      ++lf[256];
      var _a = hTree(lf, 15), dlt = _a.t, mlb = _a.l;
      var _b = hTree(df, 15), ddt = _b.t, mdb = _b.l;
      var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
      var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
      var lcfreq = new u16(19);
      for (var i = 0; i < lclt.length; ++i)
          ++lcfreq[lclt[i] & 31];
      for (var i = 0; i < lcdt.length; ++i)
          ++lcfreq[lcdt[i] & 31];
      var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
      var nlcc = 19;
      for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
          ;
      var flen = (bl + 5) << 3;
      var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
      var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
      if (bs >= 0 && flen <= ftlen && flen <= dtlen)
          return wfblk(out, p, dat.subarray(bs, bs + bl));
      var lm, ll, dm, dl;
      wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
      if (dtlen < ftlen) {
          lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
          var llm = hMap(lct, mlcb, 0);
          wbits(out, p, nlc - 257);
          wbits(out, p + 5, ndc - 1);
          wbits(out, p + 10, nlcc - 4);
          p += 14;
          for (var i = 0; i < nlcc; ++i)
              wbits(out, p + 3 * i, lct[clim[i]]);
          p += 3 * nlcc;
          var lcts = [lclt, lcdt];
          for (var it = 0; it < 2; ++it) {
              var clct = lcts[it];
              for (var i = 0; i < clct.length; ++i) {
                  var len = clct[i] & 31;
                  wbits(out, p, llm[len]), p += lct[len];
                  if (len > 15)
                      wbits(out, p, (clct[i] >> 5) & 127), p += clct[i] >> 12;
              }
          }
      }
      else {
          lm = flm, ll = flt, dm = fdm, dl = fdt;
      }
      for (var i = 0; i < li; ++i) {
          var sym = syms[i];
          if (sym > 255) {
              var len = (sym >> 18) & 31;
              wbits16(out, p, lm[len + 257]), p += ll[len + 257];
              if (len > 7)
                  wbits(out, p, (sym >> 23) & 31), p += fleb[len];
              var dst = sym & 31;
              wbits16(out, p, dm[dst]), p += dl[dst];
              if (dst > 3)
                  wbits16(out, p, (sym >> 5) & 8191), p += fdeb[dst];
          }
          else {
              wbits16(out, p, lm[sym]), p += ll[sym];
          }
      }
      wbits16(out, p, lm[256]);
      return p + ll[256];
  };
  // deflate options (nice << 13) | chain
  var deo = /*#__PURE__*/ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
  // empty
  var et = /*#__PURE__*/ new u8(0);
  // compresses data into a raw DEFLATE buffer
  var dflt = function (dat, lvl, plvl, pre, post, st) {
      var s = st.z || dat.length;
      var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7000)) + post);
      // writing to this writes to the output buffer
      var w = o.subarray(pre, o.length - post);
      var lst = st.l;
      var pos = (st.r || 0) & 7;
      if (lvl) {
          if (pos)
              w[0] = st.r >> 3;
          var opt = deo[lvl - 1];
          var n = opt >> 13, c = opt & 8191;
          var msk_1 = (1 << plvl) - 1;
          //    prev 2-byte val map    curr 2-byte val map
          var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
          var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
          var hsh = function (i) { return (dat[i] ^ (dat[i + 1] << bs1_1) ^ (dat[i + 2] << bs2_1)) & msk_1; };
          // 24576 is an arbitrary number of maximum symbols per block
          // 424 buffer for last block
          var syms = new i32(25000);
          // length/literal freq   distance freq
          var lf = new u16(288), df = new u16(32);
          //  l/lcnt  exbits  index          l/lind  waitdx          blkpos
          var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
          for (; i + 2 < s; ++i) {
              // hash value
              var hv = hsh(i);
              // index mod 32768    previous index mod
              var imod = i & 32767, pimod = head[hv];
              prev[imod] = pimod;
              head[hv] = imod;
              // We always should modify head and prev, but only add symbols if
              // this data is not yet processed ("wait" for wait index)
              if (wi <= i) {
                  // bytes remaining
                  var rem = s - i;
                  if ((lc_1 > 7000 || li > 24576) && (rem > 423 || !lst)) {
                      pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
                      li = lc_1 = eb = 0, bs = i;
                      for (var j = 0; j < 286; ++j)
                          lf[j] = 0;
                      for (var j = 0; j < 30; ++j)
                          df[j] = 0;
                  }
                  //  len    dist   chain
                  var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
                  if (rem > 2 && hv == hsh(i - dif)) {
                      var maxn = Math.min(n, rem) - 1;
                      var maxd = Math.min(32767, i);
                      // max possible length
                      // not capped at dif because decompressors implement "rolling" index population
                      var ml = Math.min(258, rem);
                      while (dif <= maxd && --ch_1 && imod != pimod) {
                          if (dat[i + l] == dat[i + l - dif]) {
                              var nl = 0;
                              for (; nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl)
                                  ;
                              if (nl > l) {
                                  l = nl, d = dif;
                                  // break out early when we reach "nice" (we are satisfied enough)
                                  if (nl > maxn)
                                      break;
                                  // now, find the rarest 2-byte sequence within this
                                  // length of literals and search for that instead.
                                  // Much faster than just using the start
                                  var mmd = Math.min(dif, nl - 2);
                                  var md = 0;
                                  for (var j = 0; j < mmd; ++j) {
                                      var ti = i - dif + j & 32767;
                                      var pti = prev[ti];
                                      var cd = ti - pti & 32767;
                                      if (cd > md)
                                          md = cd, pimod = ti;
                                  }
                              }
                          }
                          // check the previous match
                          imod = pimod, pimod = prev[imod];
                          dif += imod - pimod & 32767;
                      }
                  }
                  // d will be nonzero only when a match was found
                  if (d) {
                      // store both dist and len data in one int32
                      // Make sure this is recognized as a len/dist with 28th bit (2^28)
                      syms[li++] = 268435456 | (revfl[l] << 18) | revfd[d];
                      var lin = revfl[l] & 31, din = revfd[d] & 31;
                      eb += fleb[lin] + fdeb[din];
                      ++lf[257 + lin];
                      ++df[din];
                      wi = i + l;
                      ++lc_1;
                  }
                  else {
                      syms[li++] = dat[i];
                      ++lf[dat[i]];
                  }
              }
          }
          for (i = Math.max(i, wi); i < s; ++i) {
              syms[li++] = dat[i];
              ++lf[dat[i]];
          }
          pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
          if (!lst) {
              st.r = (pos & 7) | w[(pos / 8) | 0] << 3;
              // shft(pos) now 1 less if pos & 7 != 0
              pos -= 7;
              st.h = head, st.p = prev, st.i = i, st.w = wi;
          }
      }
      else {
          for (var i = st.w || 0; i < s + lst; i += 65535) {
              // end
              var e = i + 65535;
              if (e >= s) {
                  // write final block
                  w[(pos / 8) | 0] = lst;
                  e = s;
              }
              pos = wfblk(w, pos + 1, dat.subarray(i, e));
          }
          st.i = s;
      }
      return slc(o, 0, pre + shft(pos) + post);
  };
  // CRC32 table
  var crct = /*#__PURE__*/ (function () {
      var t = new Int32Array(256);
      for (var i = 0; i < 256; ++i) {
          var c = i, k = 9;
          while (--k)
              c = ((c & 1) && -306674912) ^ (c >>> 1);
          t[i] = c;
      }
      return t;
  })();
  // CRC32
  var crc = function () {
      var c = -1;
      return {
          p: function (d) {
              // closures have awful performance
              var cr = c;
              for (var i = 0; i < d.length; ++i)
                  cr = crct[(cr & 255) ^ d[i]] ^ (cr >>> 8);
              c = cr;
          },
          d: function () { return ~c; }
      };
  };
  // deflate with opts
  var dopt = function (dat, opt, pre, post, st) {
      if (!st) {
          st = { l: 1 };
          if (opt.dictionary) {
              var dict = opt.dictionary.subarray(-32768);
              var newDat = new u8(dict.length + dat.length);
              newDat.set(dict);
              newDat.set(dat, dict.length);
              dat = newDat;
              st.w = dict.length;
          }
      }
      return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? (st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20) : (12 + opt.mem), pre, post, st);
  };
  // Walmart object spread
  var mrg = function (a, b) {
      var o = {};
      for (var k in a)
          o[k] = a[k];
      for (var k in b)
          o[k] = b[k];
      return o;
  };
  // write bytes
  var wbytes = function (d, b, v) {
      for (; v; ++b)
          d[b] = v, v >>>= 8;
  };
  /**
   * Compresses data with DEFLATE without any wrapper
   * @param data The data to compress
   * @param opts The compression options
   * @returns The deflated version of the data
   */
  function deflateSync(data, opts) {
      return dopt(data, opts || {}, 0, 0);
  }
  // flatten a directory structure
  var fltn = function (d, p, t, o) {
      for (var k in d) {
          var val = d[k], n = p + k, op = o;
          if (Array.isArray(val))
              op = mrg(o, val[1]), val = val[0];
          if (ArrayBuffer.isView(val))
              t[n] = [val, op];
          else {
              t[n += '/'] = [new u8(0), op];
              fltn(val, n, t, o);
          }
      }
  };
  // text encoder
  var te = typeof TextEncoder != 'undefined' && /*#__PURE__*/ new TextEncoder();
  // text decoder
  var td = typeof TextDecoder != 'undefined' && /*#__PURE__*/ new TextDecoder();
  // text decoder stream
  var tds = 0;
  try {
      td.decode(et, { stream: true });
      tds = 1;
  }
  catch (e) { }
  /**
   * Converts a string into a Uint8Array for use with compression/decompression methods
   * @param str The string to encode
   * @param latin1 Whether or not to interpret the data as Latin-1. This should
   *               not need to be true unless decoding a binary string.
   * @returns The string encoded in UTF-8/Latin-1 binary
   */
  function strToU8(str, latin1) {
      var i; 
      if (te)
          return te.encode(str);
      var l = str.length;
      var ar = new u8(str.length + (str.length >> 1));
      var ai = 0;
      var w = function (v) { ar[ai++] = v; };
      for (var i = 0; i < l; ++i) {
          if (ai + 5 > ar.length) {
              var n = new u8(ai + 8 + ((l - i) << 1));
              n.set(ar);
              ar = n;
          }
          var c = str.charCodeAt(i);
          if (c < 128 || latin1)
              w(c);
          else if (c < 2048)
              w(192 | (c >> 6)), w(128 | (c & 63));
          else if (c > 55295 && c < 57344)
              c = 65536 + (c & 1023 << 10) | (str.charCodeAt(++i) & 1023),
                  w(240 | (c >> 18)), w(128 | ((c >> 12) & 63)), w(128 | ((c >> 6) & 63)), w(128 | (c & 63));
          else
              w(224 | (c >> 12)), w(128 | ((c >> 6) & 63)), w(128 | (c & 63));
      }
      return slc(ar, 0, ai);
  }
  // extra field length
  var exfl = function (ex) {
      var le = 0;
      if (ex) {
          for (var k in ex) {
              var l = ex[k].length;
              if (l > 65535)
                  err(9);
              le += l + 4;
          }
      }
      return le;
  };
  // write zip header
  var wzh = function (d, b, f, fn, u, c, ce, co) {
      var fl = fn.length, ex = f.extra, col = co && co.length;
      var exl = exfl(ex);
      wbytes(d, b, ce != null ? 0x2014B50 : 0x4034B50), b += 4;
      if (ce != null)
          d[b++] = 20, d[b++] = f.os;
      d[b] = 20, b += 2; // spec compliance? what's that?
      d[b++] = (f.flag << 1) | (c < 0 && 8), d[b++] = u && 8;
      d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
      var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
      if (y < 0 || y > 119)
          err(10);
      wbytes(d, b, (y << 25) | ((dt.getMonth() + 1) << 21) | (dt.getDate() << 16) | (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1)), b += 4;
      if (c != -1) {
          wbytes(d, b, f.crc);
          wbytes(d, b + 4, c < 0 ? -c - 2 : c);
          wbytes(d, b + 8, f.size);
      }
      wbytes(d, b + 12, fl);
      wbytes(d, b + 14, exl), b += 16;
      if (ce != null) {
          wbytes(d, b, col);
          wbytes(d, b + 6, f.attrs);
          wbytes(d, b + 10, ce), b += 14;
      }
      d.set(fn, b);
      b += fl;
      if (exl) {
          for (var k in ex) {
              var exf = ex[k], l = exf.length;
              wbytes(d, b, +k);
              wbytes(d, b + 2, l);
              d.set(exf, b + 4), b += 4 + l;
          }
      }
      if (col)
          d.set(co, b), b += col;
      return b;
  };
  // write zip footer (end of central directory)
  var wzf = function (o, b, c, d, e) {
      wbytes(o, b, 0x6054B50); // skip disk
      wbytes(o, b + 8, c);
      wbytes(o, b + 10, c);
      wbytes(o, b + 12, d);
      wbytes(o, b + 16, e);
  };
  /**
   * Synchronously creates a ZIP file. Prefer using `zip` for better performance
   * with more than one file.
   * @param data The directory structure for the ZIP archive
   * @param opts The main options, merged with per-file options
   * @returns The generated ZIP archive
   */
  function zipSync(data, opts) {
      if (!opts)
          opts = {};
      var r = {};
      var files = [];
      fltn(data, '', r, opts);
      var o = 0;
      var tot = 0;
      for (var fn in r) {
          var _a = r[fn], file = _a[0], p = _a[1];
          var compression = p.level == 0 ? 0 : 8;
          var f = strToU8(fn), s = f.length;
          var com = p.comment, m = com && strToU8(com), ms = m && m.length;
          var exl = exfl(p.extra);
          if (s > 65535)
              err(11);
          var d = compression ? deflateSync(file, p) : file, l = d.length;
          var c = crc();
          c.p(file);
          files.push(mrg(p, {
              size: file.length,
              crc: c.d(),
              c: d,
              f: f,
              m: m,
              u: s != fn.length || (m && (com.length != ms)),
              o: o,
              compression: compression
          }));
          o += 30 + s + exl + l;
          tot += 76 + 2 * (s + exl) + (ms || 0) + l;
      }
      var out = new u8(tot + 22), oe = o, cdl = tot - o;
      for (var i = 0; i < files.length; ++i) {
          var f = files[i];
          wzh(out, f.o, f, f.f, f.u, f.c.length);
          var badd = 30 + f.f.length + exfl(f.extra);
          out.set(f.c, f.o + badd);
          wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
      }
      wzf(out, o, files.length, cdl, oe);
      return out;
  }

  function normalizeMapTypeMode(value) {
    const normalized = String(value || '').trim().toLowerCase();

    if (normalized === 'leaflet') {
      return 'leaflet';
    }

    if (normalized === 'switch') {
      return 'switch';
    }

    return 'static';
  }

  function normalizeBaseMapType(value) {
    return String(value || '').trim().toLowerCase() === 'leaflet' ? 'leaflet' : 'static';
  }

  function getStoredBaseMapType(value) {
    const normalized = String(value || '').trim().toLowerCase();

    if (normalized === 'leaflet') {
      return 'leaflet';
    }

    if (normalized === 'static') {
      return 'static';
    }

    return '';
  }

  function resolveActiveMapType(mapElement, mapTypeMode, datasetKey) {
    if (mapTypeMode !== 'switch') {
      return mapTypeMode;
    }

    const savedMapType = getStoredBaseMapType(getDatasetValue(mapElement, datasetKey));
    const fallbackMapType = getStoredBaseMapType(getDatasetValue(mapElement?.parentElement, datasetKey));
    const effectiveMapType = savedMapType || fallbackMapType || 'static';

    setDatasetValue(mapElement, datasetKey, effectiveMapType);
    if (!savedMapType && fallbackMapType && mapElement?.parentElement) {
      setDatasetValue(mapElement.parentElement, datasetKey, fallbackMapType);
    }

    return effectiveMapType;
  }

  function ensureMapControlsContainer(hostElement, className = 'tanvis-grid-stats-map-controls') {
    for (const child of hostElement.children) {
      if (child.classList?.contains(className)) {
        return child;
      }
    }

    const controls = document.createElement('div');
    controls.className = className;
    hostElement.appendChild(controls);
    return controls;
  }

  function createMapTypeSwitchControl({
    mapElement,
    activeMapType,
    onChange,
    fallbackId = 'tanvis-map',
    controlClassName = 'tanvis-grid-stats-map-type-switch'
  }) {
    const group = createRadioGroup({
      name: getMapTypeSwitchName(mapElement, fallbackId),
      selectedValue: activeMapType,
      items: [
        { value: 'static', label: 'Static' },
        { value: 'leaflet', label: 'Leaflet' }
      ],
      onChange: (value) => {
        const nextMapType = normalizeBaseMapType(value);
        if (nextMapType === activeMapType) {
          return;
        }

        onChange(nextMapType);
      }
    });

    group.classList.add(controlClassName);
    return group;
  }

  function getMapTypeSwitchName(mapElement, fallbackId) {
    const base = mapElement.id || fallbackId;
    return `${base}-map-type-switch`;
  }

  function createDownloadButton({
    map,
    getDataProviders,
    getDateRangeText,
    controlClassName = 'tanvis-map-download-button'
  } = {}) {
    const basePath = resolveAssetBase();

    const button = document.createElement('button');
    button.type = 'button';
    button.className = controlClassName;
    button.textContent = 'Download';
    button.addEventListener('click', async () => {
      console.log('download');

      if (typeof map?.saveMap !== 'function') {
        return;
      }

      try {
        const dateRangeText = typeof getDateRangeText === 'function'
          ? String(getDateRangeText() || '').trim()
          : '';
        const svgInfo = {
          text: [
            'Map produced by Tanyptera Project using data from iRecord and NBN Atlas.',
            dateRangeText
          ].filter(Boolean).join('\n'),
          margin: 10,
          img: `${basePath}data/images/logo2.png`
        };

        if (typeof getDataProviders === 'function') {
          const imageResult = await map.saveMap(false, svgInfo, false);
          const imageBytes = await getImageBytes(imageResult);
          const dataProviders = getDataProviders();
          const providerNames = Array.isArray(dataProviders)
            ? dataProviders.filter((provider) => typeof provider === 'string').map((provider) => provider.trim()).filter(Boolean)
            : [];
          const providerText = providerNames.length ? `${providerNames.join('\n')}\n` : '';
          const archive = zipSync({
            'tanvis-map.png': imageBytes,
            'data-providers.txt': strToU8(providerText)
          }, { level: 0 });
          const archiveUrl = URL.createObjectURL(new Blob([archive], { type: 'application/zip' }));
          const link = document.createElement('a');
          link.href = archiveUrl;
          link.download = 'tanvis-map.zip';
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => {
            if (typeof URL.revokeObjectURL === 'function') {
              URL.revokeObjectURL(archiveUrl);
            }
          }, 0);
          return;
        }

        await map.saveMap(false, svgInfo, 'tanvis-map');
      } catch (error) {
        console.error('[Tanvis] Failed to download map:', error);
      }
    });
    return button;
  }

  async function getImageBytes(imageResult) {
    if (typeof Blob !== 'undefined' && imageResult instanceof Blob) {
      return new Uint8Array(await imageResult.arrayBuffer());
    }

    if (typeof imageResult !== 'string') {
      throw new TypeError('Map export did not return an image Blob or data URL.');
    }

    const response = await fetch(imageResult);
    if (!response.ok) {
      throw new Error(`Failed to read exported map image (${response.status}).`);
    }

    return new Uint8Array(await response.arrayBuffer());
  }

  function createControlsRow(children, className = 'tanvis-map-controls-row') {
    const row = document.createElement('div');
    row.className = className;
    children.filter(Boolean).forEach((child) => row.appendChild(child));
    return row;
  }

  function getDatasetValue(element, datasetKey) {
    if (!element) {
      return '';
    }

    const attributeName = `data-${datasetKey.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
    const attributeValue = element.getAttribute?.(attributeName);
    if (attributeValue !== null && attributeValue !== undefined && attributeValue !== '') {
      return attributeValue;
    }

    return element.dataset?.[datasetKey] || '';
  }

  function setDatasetValue(element, datasetKey, value) {
    if (!element) {
      return;
    }

    const attributeName = `data-${datasetKey.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
    element.setAttribute?.(attributeName, value);
    if (element.dataset) {
      element.dataset[datasetKey] = value;
    }
  }

  const D3_DEPENDENCY_MESSAGE = 'D3 is not available. Include d3.v7.min.js to use Tanvis mapping.';

  const COLOUR_INTERPOLATORS = {
    cividis: 'interpolateCividis',
    viridis: 'interpolateViridis',
    CBblue: 'interpolateBlues',
    CBpurple: 'interpolatePurples',
    BuPu: 'interpolateBuPu',
    PuBuGn: 'interpolatePuBuGn',
    YlGn: 'interpolateYlGn',
    YlOrRd: 'interpolateYlOrRd'
  };

  function getD3() {
    // Expose D3 via the global object so unit tests can provide it without
    // bundling D3 into the library build used by Rollup.
    const globalD3 = globalThis.d3 ?? globalThis.window?.d3;

    if (!globalD3?.scaleSequential || !globalD3?.interpolateCividis || !globalD3?.interpolateViridis) {
      throw new Error(D3_DEPENDENCY_MESSAGE);
    }

    return globalD3;
  }

  function resolveColours(recs, transform, colourScale) {
    const d3 = getD3();

    let colouredRecs = recs.map(r => ({ ...r }));

    // Carry out any mathematical transformation requested
    switch (transform) {
      case "deciles":
        colouredRecs = transDeciles(colouredRecs, 'val');
        break;
      case "sqrt":
        colouredRecs = colouredRecs.map(r => ({ ...r, val: Math.sqrt(r.val) }));
        break;
      case "cbrt":
        colouredRecs = colouredRecs.map(r => ({ ...r, val: Math.cbrt(r.val) }));
        break;
      case "log":
        colouredRecs = colouredRecs.map(r => ({ ...r, val: Math.log(r.val) }));
        break;
      case "log10":
        colouredRecs = colouredRecs.map(r => ({ ...r, val: Math.log10(r.val) }));
        break;
    }

    const minVal = Math.min(...colouredRecs.map(r => r.val));
    const maxVal = Math.max(...colouredRecs.map(r => r.val));

    const colourTrans = d3.scaleSequential()
      .domain([minVal, maxVal]);

    const interpolatorName = COLOUR_INTERPOLATORS[colourScale];
    if (interpolatorName) {
      const interpolator = d3[interpolatorName];
      if (typeof interpolator !== 'function') {
        throw new Error(`D3 colour interpolator "${interpolatorName}" is not available.`);
      }

      colourTrans.interpolator(interpolator);
      colouredRecs = colouredRecs.map(r => ({ ...r, colour: colourTrans(r.val) }));
    } else {
      colouredRecs = colouredRecs.map(r => ({ ...r, colour: colourScale }));
    }

    //console.log('colouredRecs', colouredRecs);

    return colouredRecs;
  }


  function transDeciles(arr, key) {
    // 1. Create a shallow copy and sort by the target key ascending
    const sorted = [...arr].sort((a, b) => a[key] - b[key]);
    const total = sorted.length;
    
    // 2. Count frequencies of each unique value
    const counts = {};
    for (const item of sorted) {
      const val = item[key];
      counts[val] = (counts[val] || 0) + 1;
    }
    
    // 3. Map unique values to their respective deciles based on cumulative count
    const valueToDecile = {};
    let cumulativeCount = 0;
    
    for (const item of sorted) {
      const val = item[key];
      
      // Skip if we already assigned a decile to this unique value
      if (valueToDecile[val] !== undefined) continue;
      
      // Add the full weight of this value group to the cumulative total
      cumulativeCount += counts[val];
      
      // Calculate decile (1-10) using the midpoint/end of the current cluster
      let decile = Math.ceil((cumulativeCount / total) * 10);
      
      // Ensure boundaries stay within 1 and 10
      decile = Math.max(1, Math.min(10, decile));
      
      valueToDecile[val] = decile;
    }
    
    // 4. Replace the original values with their corresponding deciles in the array
    arr.forEach(item => {
      item[key] = valueToDecile[item[key]];
    });

    return arr;
  }

  const OCCURRENCES_RESOURCE$1 = 'occurrences';
  const OCCURRENCES_MAP_TYPE_KEY = 'occurrences';
  const SPECIES_MAP_DATA_APPLIED_EVENT = 'species-map-data-applied';
  const DEFAULT_PAGE_LIMIT$4 = 10000;

  function shouldLogSpeciesMapDebug() {
    if (typeof window === 'undefined') {
      return false;
    }

    if (window.__tanvisSpeciesMapDebug === true) {
      return true;
    }

    const searchParams = new URLSearchParams(window.location?.search || '');
    return searchParams.get('tanvisDebug') === 'species-map';
  }

  function logSpeciesMapDebug(message, details = {}) {
    if (!shouldLogSpeciesMapDebug()) {
      return;
    }

    console.log('[species-map]', message, details);
  }

  function createSpeciesMapAdapter() {
    return {
      name: 'species-map',
      render(element, config) {
        const effectiveRegion = getEffectiveRegion$4(config);
        const normalizedRegion = normalizeRegionContractValue(effectiveRegion);
        const renderConfig = {
          ...config,
          region: normalizedRegion
        };
        element.__tanvisSpeciesMapConfig = {
          ...renderConfig,
          reuseExistingMap: false,
          forceCreateMap: false,
          reuseOccurrenceData: false
        };
        const taxonIdSourceId = renderConfig.taxonIdSource || '';
        const shouldPreserveTaxonIdSourceSubscription = Boolean(
          element.__tanvisTaxonIdSourceCleanup &&
          element.__tanvisTaxonIdSourceId === taxonIdSourceId
        );
        const shouldPreserveControlSubscription = Boolean(
          element.__tanvisControlCleanup &&
          element.__tanvisControlId === renderConfig.control
        );
        if (!shouldPreserveTaxonIdSourceSubscription) {
          clearTaxonIdSourceSubscription$7(element);
        }
        if (!shouldPreserveControlSubscription) {
          clearControlSubscription$3(element);
        }

        const status = createVisStatusReporter(element);
        updateSpeciesMapDataProviders(element, []);
        const existingMap = element.__tanvisSpeciesMapInstance;
        const shouldReuseExistingMap = Boolean(
          config.reuseExistingMap && existingMap && !config.forceCreateMap
        );
        status.showInfo('Loading...');

        const currentSpeciesFromElement = element.dataset.visTaxonid || '';
        const speciesCode = currentSpeciesFromElement || renderConfig.species || renderConfig.taxonId || '';
        const apiBase = resolveApiBase();
        const regionValue = normalizeRegionContractValue(renderConfig.region ?? '');
        const cachedOccurrenceRows = element.__tanvisSpeciesMapOccurrenceRows;
        const cachedOccurrenceContext = element.__tanvisSpeciesMapOccurrenceContext;
        const canReuseOccurrenceData = Boolean(
          config.reuseOccurrenceData &&
          Array.isArray(cachedOccurrenceRows) &&
          cachedOccurrenceContext?.speciesCode === speciesCode &&
          cachedOccurrenceContext?.region === regionValue &&
          cachedOccurrenceContext?.startYear === renderConfig.startYear &&
          cachedOccurrenceContext?.endYear === renderConfig.endYear &&
          cachedOccurrenceContext?.apiBase === apiBase
        );

        logSpeciesMapDebug('render:start', {
          loadId: (element.__tanvisSpeciesMapLoadId || 0) + 1,
          region: regionValue,
          species: speciesCode,
          control: renderConfig.control || '',
          reuseExistingMap: shouldReuseExistingMap,
          forceCreateMap: Boolean(config.forceCreateMap)
        });

        if (!hasD3Dependency()) {
          status.showError(D3_DEPENDENCY_MESSAGE);
          return;
        }
        const taxonGroupExternalKey = getEffectiveTaxonGroup(renderConfig);
        const loadId = (element.__tanvisSpeciesMapLoadId || 0) + 1;
        element.__tanvisSpeciesMapLoadId = loadId;
        element.dataset.visRegion = renderConfig.region;
        element.dataset.visTaxonGroup = taxonGroupExternalKey;
        element.dataset.visTaxonid = speciesCode;

        if (renderConfig.control) {
          if (!shouldPreserveControlSubscription) {
            const controlBusCleanup = subscribeToControl(renderConfig.control, (event) => {
              if (!event) {
                return;
              }

              const currentConfig = element.__tanvisSpeciesMapConfig || renderConfig;
              if (event.type === 'year-range-change') {
                const startYear = normalizeSpeciesMapYear(event.startYear);
                const endYear = normalizeSpeciesMapYear(event.endYear);
                if (startYear === undefined || endYear === undefined) {
                  console.error('Ignoring invalid year-range-change event for species map', event);
                  return;
                }

                if (startYear === currentConfig.startYear && endYear === currentConfig.endYear) {
                  return;
                }

                createSpeciesMapAdapter().render(element, {
                  ...currentConfig,
                  startYear,
                  endYear,
                  taxonId: element.dataset.visTaxonid || currentConfig.taxonId
                });
                return;
              }

              if (event.type !== 'region-change') {
                return;
              }

              const nextRegion = getEffectiveRegion$4(currentConfig);
              const currentRegion = normalizeRegionContractValue(element.dataset.visRegion);
              if (nextRegion === currentRegion) {
                return;
              }

              element.dataset.visRegion = nextRegion;
              logSpeciesMapDebug('control:region-change', {
                region: nextRegion,
                control: renderConfig.control || ''
              });
              createSpeciesMapAdapter().render(element, {
                ...currentConfig,
                region: nextRegion
              });
            });

            element.__tanvisControlCleanup = () => {
              controlBusCleanup?.();
            };
            element.__tanvisControlId = renderConfig.control;
          }
        }

        if (renderConfig.taxonIdSource) {
          if (!shouldPreserveTaxonIdSourceSubscription) {
            element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$7(taxonIdSourceId, (speciesId) => {
              if (!speciesId || speciesId === element.dataset.visTaxonid) {
                return;
              }

              const currentConfig = element.__tanvisSpeciesMapConfig || renderConfig;
              element.dataset.visTaxonid = speciesId;
              createSpeciesMapAdapter().render(element, {
                ...currentConfig,
                species: speciesId,
                taxonId: speciesId,
                reuseExistingMap: true
              });
            });
            element.__tanvisTaxonIdSourceId = taxonIdSourceId;
          }
        }

        let map = existingMap;
        let mapContainer = element.__tanvisSpeciesMapContainer || null;

        if (!mapContainer || !mapContainer.isConnected) {
          mapContainer = document.createElement('div');
          mapContainer.dataset.tanvisSpeciesMap = 'map';
          element.appendChild(mapContainer);
        }

        if (!shouldReuseExistingMap) {
          clearElement(mapContainer);
          map = null;
        }

        element.__tanvisSpeciesMapContainer = mapContainer;
        status.clear();

        try {
          if (!map || !shouldReuseExistingMap) {
            map = renderMapBackend$1(mapContainer, renderConfig, element, element.__tanvisSpeciesMapOccurrenceRows || []);
            element.__tanvisSpeciesMapInstance = map;
          }

          logSpeciesMapDebug('render:map-ready', {
            loadId,
            region: renderConfig.region ?? '',
            species: speciesCode,
            reusedExistingMap: shouldReuseExistingMap,
            hasMapInstance: Boolean(map)
          });
        } catch (error) {
          if (element.__tanvisSpeciesMapLoadId !== loadId) {
            return;
          }

          clearElement(element);
          status.showError(normalizeErrorMessage(error, 'Failed to render species map'));
          return;
        }

        showMapDataBusyIndicator(mapContainer, loadId);

        logSpeciesMapDebug('fetch:start', {
          loadId,
          region: renderConfig.region ?? '',
          species: speciesCode
        });

        if (canReuseOccurrenceData) {
          element.__tanvisSpeciesRank = cachedOccurrenceContext.rank ?? null;
          updateSpeciesMapDataProviders(element, cachedOccurrenceRows);
          try {
            applyOccurrenceDataToMap(map, cachedOccurrenceRows, {
              loadId,
              region: renderConfig.region ?? '',
              species: speciesCode,
              mapInstanceId: map?.__tanvisMapInstanceId,
              mapRegion: map?.__tanvisMapRegion,
              elementId: element.id,
              eventTarget: element
            });
            updateSpeciesMapDateRangeLabel(element, renderConfig.startYear, renderConfig.endYear);
          } finally {
            hideMapDataBusyIndicator(mapContainer, loadId);
          }
          return;
        }

        const loadSpeciesMapData = async () => {
          let taxonInfo = null;
          try {
            console.log('Fetching taxon info for species code:', speciesCode);
            taxonInfo = await fetchTaxonInfo(apiBase, speciesCode);
          } catch (error) {
            logSpeciesMapDebug('taxon-rank:error', {
              species: speciesCode,
              error: normalizeErrorMessage(error, 'Failed to load taxon rank')
            });
          }

          console.log('Fetched taxon info 2:', taxonInfo);

          if (element.__tanvisSpeciesMapLoadId !== loadId) {
            hideMapDataBusyIndicator(mapContainer, loadId);
            return;
          }

          element.__tanvisSpeciesRank = taxonInfo?.rank ?? null;

          try {
            const rows = await fetchSpeciesOccurrences({
              apiBase,
              speciesCode,
              region: renderConfig.region,
              taxonInfo,
              startYear: renderConfig.startYear,
              endYear: renderConfig.endYear
            });

            if (element.__tanvisSpeciesMapLoadId !== loadId) {
              logSpeciesMapDebug('fetch:ignored-stale-response', {
                loadId,
                region: renderConfig.region ?? '',
                species: speciesCode
              });
              return;
            }

            const occurrenceRows = Array.isArray(rows) ? rows : [];
            element.__tanvisSpeciesMapOccurrenceRows = occurrenceRows;
            updateSpeciesMapDataProviders(element, occurrenceRows);
            element.__tanvisSpeciesMapOccurrenceContext = {
              apiBase,
              speciesCode,
              region: regionValue,
              startYear: renderConfig.startYear,
              endYear: renderConfig.endYear,
              rank: taxonInfo?.rank ?? null
            };

            logSpeciesMapDebug('fetch:resolved', {
              loadId,
              region: renderConfig.region ?? '',
              species: speciesCode,
              rowCount: occurrenceRows.length
            });

            logSpeciesMapDebug('adapter:apply-data', {
              loadId,
              region: renderConfig.region ?? '',
              species: speciesCode,
              mapInstanceId: map?.__tanvisMapInstanceId,
              mapRegion: map?.__tanvisMapRegion,
              elementId: element.id
            });

            applyOccurrenceDataToMap(map, occurrenceRows, {
              loadId,
              region: renderConfig.region ?? '',
              species: speciesCode,
              mapInstanceId: map?.__tanvisMapInstanceId,
              mapRegion: map?.__tanvisMapRegion,
              elementId: element.id,
              eventTarget: element
            });
            updateSpeciesMapDateRangeLabel(element, renderConfig.startYear, renderConfig.endYear);
          } catch (error) {
            if (element.__tanvisSpeciesMapLoadId !== loadId) {
              return;
            }

            logSpeciesMapDebug('fetch:error', {
              loadId,
              region: renderConfig.region ?? '',
              species: speciesCode,
              error: normalizeErrorMessage(error, 'Failed to render species map')
            });
            console.error('[species-map] failed to fetch occurrences:', error);
            status.showError(normalizeErrorMessage(error, 'Failed to render species map'));
          } finally {
            hideMapDataBusyIndicator(mapContainer, loadId);
          }
        };

        void loadSpeciesMapData();
      }
    };
  }

  function showMapDataBusyIndicator(mapContainer, loadId) {
    ensureSharedStyles();
    mapContainer.classList.add('tanvis-map-data-container');
    const mapSurface = mapContainer.querySelector('#leafletMap') || mapContainer.querySelector('svg') || mapContainer;

    let indicator = mapContainer.querySelector('[data-tanvis-map-loading]');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.className = 'tanvis-map-loading';
      indicator.dataset.tanvisMapLoading = '';
      indicator.setAttribute('role', 'status');
      indicator.setAttribute('aria-live', 'polite');

      const content = document.createElement('div');
      content.className = 'tanvis-map-loading-indicator';

      const spinner = document.createElement('span');
      spinner.className = 'tanvis-map-loading-spinner';
      spinner.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.textContent = 'Loading occurrence data...';

      content.append(spinner, label);
      indicator.appendChild(content);
      mapContainer.appendChild(indicator);
    }

    indicator.dataset.loadId = String(loadId);
    indicator.dataset.mapTarget = mapSurface.id || mapSurface.tagName.toLowerCase();

    if (indicator.__tanvisPositionIndicator) {
      window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
    }

    const positionIndicator = () => {
      if (!mapSurface.isConnected || !mapContainer.isConnected) {
        return;
      }

      const surfaceBounds = mapSurface.getBoundingClientRect();
      const containerBounds = mapContainer.getBoundingClientRect();
      indicator.style.left = `${surfaceBounds.left - containerBounds.left}px`;
      indicator.style.top = `${surfaceBounds.top - containerBounds.top}px`;
      indicator.style.width = `${surfaceBounds.width}px`;
      indicator.style.height = `${surfaceBounds.height}px`;
    };

    indicator.__tanvisPositionIndicator = positionIndicator;
    positionIndicator();
    window.addEventListener('resize', positionIndicator);
  }

  function hideMapDataBusyIndicator(mapContainer, loadId) {
    const indicator = mapContainer.querySelector('[data-tanvis-map-loading]');
    if (indicator?.dataset.loadId === String(loadId)) {
      if (indicator.__tanvisPositionIndicator) {
        window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
      }
      indicator.remove();
    }
  }

  function hasD3Dependency() {
    return typeof globalThis.d3 !== 'undefined' || typeof globalThis.window?.d3 !== 'undefined';
  }

  function renderMapBackend$1(element, config, hostElement, previousRows = []) {
    const mapTypeMode = normalizeMapTypeMode(config.mapType);
    const shouldShowMapTypeSwitch = mapTypeMode === 'switch'
      || hostElement?.dataset?.tanvisSpeciesMapControlMode === 'switch'
      || element?.dataset?.tanvisSpeciesMapControlMode === 'switch';
    const activeMapType = resolveActiveMapType(element, mapTypeMode, 'tanvisSpeciesMapActiveMapType');
    const pointOpacity = activeMapType === 'leaflet' ? 0.7 : 1;
    const dotStyleOptions = getDotStyleOptions$1(config, hostElement);
    // Rows for this specific map instance - kept off the module scope so
    // concurrent maps (and tests) never clobber each other's occurrence data.
    // Seeded with the host element's last-known rows so the map keeps showing
    // previous data while a new fetch (e.g. after an region/taxon change) is pending.
    const occurrenceState = { rows: previousRows };
    const mapTypesSel = {
      [OCCURRENCES_MAP_TYPE_KEY]: () => createOccurrenceData(occurrenceState.rows, pointOpacity, dotStyleOptions),
    };
    const onMapClick = (gridReference) => dispatchTetradClicked(hostElement, gridReference);

    let map;

    if (activeMapType === 'leaflet') {
      map = renderLeafletAtlasMap(element, config, {
        idPrefix: 'tanvis-species-map',
        errorMessage: 'Failed to render species map',
        mapTypesSel,
        mapTypesKey: OCCURRENCES_MAP_TYPE_KEY,
        onclick: onMapClick
      });
    } else {
      map = renderStaticAtlasMap(element, config, {
        idPrefix: 'tanvis-species-map',
        errorMessage: 'Failed to render species map',
        mapTypesSel,
        mapTypesKey: OCCURRENCES_MAP_TYPE_KEY,
        onclick: onMapClick,
        subscribeToRegionControl: false
      });
    }

    if (map) {
      map.__tanvisOccurrenceState = occurrenceState;
    }

    if (shouldShowMapTypeSwitch) {
      element.dataset.tanvisSpeciesMapControlMode = 'switch';
      if (hostElement) {
        hostElement.dataset.tanvisSpeciesMapControlMode = 'switch';
      }
    } else {
      delete element.dataset.tanvisSpeciesMapControlMode;
      if (hostElement) {
        delete hostElement.dataset.tanvisSpeciesMapControlMode;
      }
    }

    renderMapControlGroup$1(element, {
      map,
      activeMapType,
      showMapTypeSwitch: shouldShowMapTypeSwitch,
      showDownloadButton: config.downloadButton === true,
      onMapTypeChange: (nextMapType) => {
        element.dataset.tanvisSpeciesMapActiveMapType = nextMapType;
        if (hostElement) {
          hostElement.dataset.tanvisSpeciesMapActiveMapType = nextMapType;
        }

        createSpeciesMapAdapter().render(hostElement, {
          ...config,
          region: hostElement?.dataset?.visRegion || config.region,
          species: hostElement?.dataset?.visTaxonid || config.species || config.taxonId,
          mapType: 'switch',
          taxonIdSource: config.taxonIdSource,
          control: config.control,
          forceCreateMap: true,
          reuseOccurrenceData: true
        });
      }
    });

    return map;
  }

  function dispatchTetradClicked(element, gridReference) {
    if (!element || typeof element.dispatchEvent !== 'function') {
      return;
    }

    element.dispatchEvent(new CustomEvent('tetrad-clicked', {
      detail: {
        gridReference,
        taxonId: element.dataset.visTaxonid || ''
      },
      bubbles: true
    }));
  }

  function renderMapControlGroup$1(mapElement, options) {
    if (typeof document === 'undefined') {
      return;
    }

    ensureSharedStyles();
    const hostElement = mapElement.parentElement;
    if (!hostElement) {
      return;
    }

    const controls = ensureMapControlsContainer(hostElement);
    clearElement(controls);

    const showDownloadButton = options.showDownloadButton && options.activeMapType === 'static';

    if (!options.showMapTypeSwitch && !showDownloadButton) {
      controls.remove();
      return;
    }

    const rowChildren = [];
    if (options.showMapTypeSwitch) {
      rowChildren.push(createMapTypeSwitchControl({
        mapElement,
        activeMapType: options.activeMapType,
        onChange: options.onMapTypeChange,
        fallbackId: 'tanvis-species-map'
      }));
    }

    if (showDownloadButton) {
      rowChildren.push(createDownloadButton({
        map: options.map,
        getDataProviders: () => hostElement.__tanvisSpeciesMapDataProviders,
        getDateRangeText: () => hostElement.querySelector('[data-tanvis-species-map-date-range]')?.textContent
      }));
    }

    controls.appendChild(createControlsRow(rowChildren));
  }

  function clearControlSubscription$3(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
    delete element.__tanvisControlId;
  }

  function clearTaxonIdSourceSubscription$7(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
    delete element.__tanvisTaxonIdSourceId;
  }

  function subscribeToTaxonIdSource$7(taxonIdSourceId, onSpeciesSelected) {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const taxonIdSourceElement = document.getElementById(taxonIdSourceId);
    if (!taxonIdSourceElement) {
      return undefined;
    }

    const onRowSelected = (event) => {
      const speciesId = event?.detail?.speciesId;
      if (typeof speciesId !== 'string' || !speciesId.trim()) {
        return;
      }

      onSpeciesSelected(speciesId.trim());
    };

    taxonIdSourceElement.addEventListener('taxon-identified', onRowSelected);
    return () => {
      taxonIdSourceElement.removeEventListener('taxon-identified', onRowSelected);
    };
  }

  function getDotStyleOptions$1(config = {}, hostElement) {
    if (!hostElement || typeof hostElement.dataset !== 'object') {
      return {
        dotColour: config.dotColour || '',
        transformation: config.transformation || '',
        shape: config.dotShape || 'circle'
      };
    }

    return {
      dotColour: config.dotColour ?? hostElement.dataset.visDotColour ?? '',
      transformation: config.transformation ?? hostElement.dataset.visTransformation ?? '',
      shape: config.dotShape ?? hostElement.dataset.visDotShape ?? 'circle'
    };
  }

  function applyOccurrenceDataToMap(map, occurrenceRows = [], context = {}) {
    const rows = Array.isArray(occurrenceRows) ? occurrenceRows : [];

    if (map) {
      map.__tanvisOccurrenceState = map.__tanvisOccurrenceState || { rows: [] };
      map.__tanvisOccurrenceState.rows = rows;
    }

    logSpeciesMapDebug('map:apply-data', {
      ...context,
      rowCount: rows.length
    });

    if (!map || typeof map.setMapType !== 'function' || typeof map.redrawMap !== 'function') {
      logSpeciesMapDebug('map:skipped', { ...context, rowCount: rows.length });
      return;
    }

    logSpeciesMapDebug('map:redraw', {
      ...context,
      rowCount: rows.length,
      mapInstanceId: map?.__tanvisMapInstanceId,
      mapRegion: map?.__tanvisMapRegion,
      elementId: map?.__tanvisMapElementId
    });
    map.setMapType(OCCURRENCES_MAP_TYPE_KEY);

    map.redrawMap();

    if (typeof context.eventTarget?.dispatchEvent === 'function') {
      context.eventTarget.dispatchEvent(new CustomEvent(SPECIES_MAP_DATA_APPLIED_EVENT, {
        detail: {
          taxonId: context.species || '',
          region: context.region || ''
        },
        bubbles: true
      }));
    }

    return map;
  }

  function getEffectiveRegion$4(config) {
    if (!config.control) {
      return normalizeRegionContractValue(config.region);
    }

    if (typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function getEffectiveTaxonGroup(config) {
    if (!config.control || typeof document === 'undefined') {
      return '';
    }

    const controlElement = document.getElementById(config.control);
    return controlElement?.dataset?.visTaxonGroup || '';
  }

  async function fetchSpeciesOccurrences({ apiBase, speciesCode, region, taxonInfo, startYear, endYear }) {
    if (!speciesCode) {
      return [];
    }

    const resourceUrl = resolveResourceUrl$3(apiBase, OCCURRENCES_RESOURCE$1);
    const rows = [];
    let offset = 0;

    while (true) {
      const pageUrl = new URL(resourceUrl.toString());
      applyTaxonOccurrenceFilter(pageUrl, speciesCode, taxonInfo);

      if (region) {
        pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
      }

      const startDate = formatSpeciesMapDateBoundary(startYear, '01-01');
      const endDate = formatSpeciesMapDateBoundary(endYear, '12-31');
      if (startDate) {
        pageUrl.searchParams.set('from_date[gte]', startDate);
      }
      if (endDate) {
        pageUrl.searchParams.set('to_date[lte]', endDate);
      }

      pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT$4));
      pageUrl.searchParams.set('offset', String(offset));

      const payload = await fetchJson$7(pageUrl.toString(), 'Failed to load occurrences');
      const pageRows = getListData$2(payload);
      rows.push(...pageRows);

      if (pageRows.length < DEFAULT_PAGE_LIMIT$4) {
        break;
      }

      offset += DEFAULT_PAGE_LIMIT$4;
    }

    return rows;
  }

  function formatSpeciesMapDateBoundary(value, monthAndDay) {
    const year = normalizeSpeciesMapYear(value);
    return year === undefined ? undefined : `${year}-${monthAndDay}`;
  }

  function normalizeSpeciesMapYear(value) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const year = Number(value);
    return Number.isInteger(year) && year >= 1000 && year <= 3000
      ? year
      : undefined;
  }

  function updateSpeciesMapDateRangeLabel(element, startYear, endYear) {
    let label = element.querySelector('[data-tanvis-species-map-date-range]');
    if (!label) {
      label = document.createElement('small');
      label.dataset.tanvisSpeciesMapDateRange = '';
      label.className = 'tanvis-species-map-date-range';
    }

    const mapContainer = element.__tanvisSpeciesMapContainer;
    if (mapContainer?.parentNode === element) {
      element.insertBefore(label, mapContainer.nextSibling);
    } else {
      element.appendChild(label);
    }

    const startDate = formatSpeciesMapDateBoundary(startYear, '01-01');
    const endDate = formatSpeciesMapDateBoundary(endYear, '12-31');
    if (startDate && endDate) {
      label.textContent = `Records shown: ${startDate} to ${endDate}`;
    } else if (startDate) {
      label.textContent = `Records shown from ${startDate} onwards`;
    } else if (endDate) {
      label.textContent = `Records shown through ${endDate}`;
    } else {
      label.textContent = 'Records shown for all dates';
    }
  }

  function updateSpeciesMapDataProviders(element, rows) {
    const dataProviders = [...new Set(
      rows
        .map((row) => typeof row?.data_provider_name === 'string' ? row.data_provider_name.trim() : '')
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));

    element.__tanvisSpeciesMapDataProviders = dataProviders;
    element.dispatchEvent(new CustomEvent('data-providers-updated', {
      detail: { dataProviders }
    }));
  }

  function createOccurrenceData(rows = [], opacity = 1, options = {}) {
    return new Promise(function (resolve) {
      const { dotColour = '', transformation = '', shape = 'circle' } = options || {};

      if (!hasD3Dependency()) {
        throw new Error(D3_DEPENDENCY_MESSAGE);
      }

      // rows contains occurrence data which obviously can include many
      // records for a single grid reference. So we need to convert this to
      // have one record per grid reference, with the number of occurrences 
      // for each grid reference. This is done by grouping the data by grid 
      // reference and counting the occurrences.
      let recs = [];
      (Array.isArray(rows) ? rows : []).forEach(r => {
        // Filter out records with no grid reference
        if (!r.grid_ref_2km) {
          return;
        } 

        // Filter out records with invalid tetrad grid reference
        if (!/^[A-HJ-Z]{2}\d{2}[A-NP-Z]$/.test(r.grid_ref_2km)) {
          return;
        }

        const existing = recs.find(item => item.gr === r.grid_ref_2km);
        if (existing) {
          existing.val += 1;
        } else {
          recs.push({ 
            gr: r.grid_ref_2km, 
            val: 1
          });
        }
      });

      // Enrich with colour and caption
      recs.forEach(r => {
        r.caption = `${r.gr}: ${r.val} records`;
      });

      const resolvedTransform = transformation || '';
      const resolvedColourScale = dotColour || 'black';
      recs = resolveColours(recs, resolvedTransform, resolvedColourScale);

      resolve({ records: recs, size: 1, precision: 2000, shape, opacity });
    });
  }

  const speciesMapAdapter = createSpeciesMapAdapter();

  function renderSpeciesMap(element, config) {
    speciesMapAdapter.render(element, config);
  }

  const GRID_SQUARE_STATS_RESOURCE = 'grid-square-stats';
  const DEFAULT_PAGE_LIMIT$3 = 10000;
  const GRID_STATS_RECORDS_KEY = 'grid-stats-records';
  const GRID_STATS_SPECIES_KEY = 'grid-stats-species';
  const GRID_STATS_RARITY_KEY = 'grid-stats-rarity';

  let mapData = [];

  function createGridStatsMapAdapter() {
    return {
      name: 'grid-stats-map',
      render(element, config) {
        clearControlSubscription$2(element);
        const status = createVisStatusReporter(element);
        clearElement(element);
        status.showInfo('Loading...');

        const effectiveRegion = getEffectiveRegion$3(config);
        const renderConfig = effectiveRegion === config.region
          ? config
          : {
              ...config,
              region: effectiveRegion
            };

        const apiBase = resolveApiBase();
        const geographicRegionIdentifier = regionToGeographicRegionIdentifier(renderConfig.region);
        const loadId = (element.__tanvisGridStatsMapLoadId || 0) + 1;
        element.__tanvisGridStatsMapLoadId = loadId;
        element.dataset.visRegion = renderConfig.region;

        if (renderConfig.control) {
          element.__tanvisControlCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event || event.type !== 'region-change') {
              return;
            }

            const nextRegion = getEffectiveRegion$3(renderConfig);

            if (nextRegion === element.dataset.visRegion) {
              return;
            }

            element.dataset.visRegion = nextRegion;
            createGridStatsMapAdapter().render(element, {
              ...renderConfig,
              region: nextRegion
            });
          });
        }

        buildGridStatsMapRecords({ apiBase, geographicRegionIdentifier })
          .then((records) => {
            if (element.__tanvisGridStatsMapLoadId !== loadId) {
              return;
            }

            clearElement(element);
            //const summary = createSummary(records.length, renderConfig.region);
            const mapContainer = document.createElement('div');

            //element.appendChild(summary);
            element.appendChild(mapContainer);
            status.clear();

            mapData = records;
            // Convert string to number objects for important properties
            mapData = mapData.map(r => ({
              ...r,
              occurrences_count: Number(r.occurrences_count),
              species_count: Number(r.species_count)
            }));

            //console.log('[grid-stats-map] retrieved records:', mapData);

            renderMapBackend(mapContainer, renderConfig, element);
          })
          .catch((error) => {
            if (element.__tanvisGridStatsMapLoadId !== loadId) {
              return;
            }

            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to render grid stats map'));
          });
      }
    };
  }

  function renderMapBackend(mapElement, config, hostElement) {
    const mapTypeMode = normalizeMapTypeMode(config.mapType);
    const activeMapType = resolveActiveMapType(mapElement, mapTypeMode, 'tanvisGridStatsActiveMapType');
    const pointOpacity = activeMapType === 'leaflet' ? 0.7 : 1;
    const gridStatsType = normalizeGridStatsType(config.gridStatsType);
    const showGridStatsSwitch = gridStatsType === 'switch';
    const showMapTypeSwitch = mapTypeMode === 'switch';
    const selectedMapTypeKey = resolveSelectedMapTypeKey(mapElement, gridStatsType);
    const dotStyleOptions = getDotStyleOptions(config, hostElement);
    const mapTypesSel = {
      [GRID_STATS_RECORDS_KEY]: () => createRecordNumberData(pointOpacity, dotStyleOptions),
      [GRID_STATS_SPECIES_KEY]: () => createSpeciesNumberData(pointOpacity, dotStyleOptions),
      [GRID_STATS_RARITY_KEY]: () => createRarityNumberData(pointOpacity, dotStyleOptions),
    };

    let map;

    if (activeMapType === 'leaflet') {
      map = renderLeafletAtlasMap(mapElement, config, {
        idPrefix: 'tanvis-grid-stats-map',
        errorMessage: 'Failed to render grid stats map',
        mapTypesSel,
        mapTypesKey: selectedMapTypeKey
      });
    } else {
      //console.log('Rendering static grid stats map with records:', mapData);

      map = renderStaticAtlasMap(mapElement, config, {
        idPrefix: 'tanvis-grid-stats-map',
        errorMessage: 'Failed to render grid stats map',
        mapTypesSel,
        mapTypesKey: selectedMapTypeKey
      });
    }

    renderMapControlGroup(mapElement, {
      map,
      activeMapType,
      selectedMapTypeKey,
      showMapTypeSwitch,
      showGridStatsSwitch,
      showDownloadButton: config.downloadButton === true,
      onMapTypeChange: (nextMapType) => {
        mapElement.dataset.tanvisGridStatsActiveMapType = nextMapType;
        if (mapElement.parentElement) {
          mapElement.parentElement.dataset.tanvisGridStatsActiveMapType = nextMapType;
        }
        renderMapBackend(mapElement, config, mapElement.parentElement);
      },
      onGridStatsTypeChange: (nextMapTypeKey) => {
        mapElement.dataset.tanvisGridStatsSelectedMapTypeKey = nextMapTypeKey;
        applyMapTypeSelection(map, nextMapTypeKey);
      }
    });

    return map;
  }

  function renderMapControlGroup(mapElement, options) {
    if (typeof document === 'undefined') {
      return;
    }

    ensureSharedStyles();
    const hostElement = mapElement.parentElement;
    if (!hostElement) {
      return;
    }

    const controls = ensureMapControlsContainer(hostElement);
    clearElement(controls);

    const showDownloadButton = options.showDownloadButton && options.activeMapType === 'static';

    if (!options.showMapTypeSwitch && !options.showGridStatsSwitch && !showDownloadButton) {
      controls.remove();
      return;
    }

    const rowChildren = [];
    if (options.showMapTypeSwitch) {
      rowChildren.push(createMapTypeSwitchControl({
        mapElement,
        activeMapType: options.activeMapType,
        onChange: options.onMapTypeChange,
        fallbackId: 'tanvis-grid-stats-map'
      }));
    }

    if (showDownloadButton) {
      rowChildren.push(createDownloadButton({ map: options.map }));
    }

    if (rowChildren.length > 0) {
      controls.appendChild(createControlsRow(rowChildren));
    }

    if (options.showGridStatsSwitch) {
      controls.appendChild(createGridStatsTypeSwitchControl(mapElement, options.selectedMapTypeKey, options.onGridStatsTypeChange));
    }
  }

  function createGridStatsTypeSwitchControl(mapElement, selectedMapTypeKey, onChange) {
    const group = createRadioGroup({
      name: getGridStatsSwitchName(mapElement),
      selectedValue: selectedMapTypeKey === GRID_STATS_SPECIES_KEY ? 'species' : selectedMapTypeKey === GRID_STATS_RARITY_KEY ? 'rarity' : 'records',
      items: [
        { value: 'records', label: 'Records' },
        { value: 'species', label: 'Species' },
        { value: 'rarity', label: 'Rarity' }
      ],
      onChange: (value) => {
        const mapTypeKey = value === 'species'
          ? GRID_STATS_SPECIES_KEY
          : value === 'rarity'
            ? GRID_STATS_RARITY_KEY
            : GRID_STATS_RECORDS_KEY;
        onChange(mapTypeKey);
      }
    });

    group.classList.add('tanvis-grid-stats-switch');
    return group;
  }

  function applyMapTypeSelection(map, mapTypeKey) {
    if (!map || typeof map.setMapType !== 'function' || typeof map.redrawMap !== 'function') {
      return;
    }

    map.setMapType(mapTypeKey);
    map.redrawMap();
  }

  function getGridStatsSwitchName(mapElement) {
    const base = mapElement.id || 'tanvis-grid-stats-map';
    return `${base}-switch`;
  }

  function normalizeGridStatsType(value) {
    const normalized = String(value || '').trim().toLowerCase();

    if (normalized === 'species') {
      return 'species';
    }

    if (normalized === 'records') {
      return 'records';
    }

    if (normalized === 'rarity') {
      return 'rarity';
    }

    return 'switch';
  }

  function resolveSelectedMapTypeKey(mapElement, gridStatsType) {
    if (gridStatsType === 'species') {
      mapElement.dataset.tanvisGridStatsSelectedMapTypeKey = GRID_STATS_SPECIES_KEY;
      return GRID_STATS_SPECIES_KEY;
    }

    if (gridStatsType === 'records') {
      mapElement.dataset.tanvisGridStatsSelectedMapTypeKey = GRID_STATS_RECORDS_KEY;
      return GRID_STATS_RECORDS_KEY;
    }

    if (gridStatsType === 'rarity') {
      mapElement.dataset.tanvisGridStatsSelectedMapTypeKey = GRID_STATS_RARITY_KEY;
      return GRID_STATS_RARITY_KEY;
    }

    const saved = mapElement?.dataset?.tanvisGridStatsSelectedMapTypeKey;
    if (saved === GRID_STATS_SPECIES_KEY || saved === GRID_STATS_RECORDS_KEY || saved === GRID_STATS_RARITY_KEY) {
      return saved;
    }

    mapElement.dataset.tanvisGridStatsSelectedMapTypeKey = GRID_STATS_RECORDS_KEY;
    return GRID_STATS_RECORDS_KEY;
  }

  async function buildGridStatsMapRecords({ apiBase, geographicRegionIdentifier }) {
    const gridSquareStatsRows = await fetchGridSquareStats({
      apiBase,
      geographicRegionIdentifier,
    });

    return gridSquareStatsRows;
  }

  async function fetchGridSquareStats({ apiBase, geographicRegionIdentifier }) {
    const resourceUrl = resolveResourceUrl$2(apiBase, GRID_SQUARE_STATS_RESOURCE);
    const rows = [];
    let offset = 0;

    while (true) {
      const pageUrl = new URL(resourceUrl.toString());
      pageUrl.searchParams.set('include', 'geographic-region');
      if (geographicRegionIdentifier !== undefined) {
        pageUrl.searchParams.set('higher_geography_identifier[in]', String(geographicRegionIdentifier));
      }
      pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT$3));
      pageUrl.searchParams.set('offset', String(offset));

      const payload = await fetchJson$6(pageUrl.toString(), 'Failed to load grid-square-stats');
      const pageRows = getListData$1(payload);
      rows.push(...pageRows);

      if (pageRows.length < DEFAULT_PAGE_LIMIT$3) {
        break;
      }

      offset += DEFAULT_PAGE_LIMIT$3;
    }

    return rows;
  }

  function resolveResourceUrl$2(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$6(url, defaultErrorMessage) {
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

  function getListData$1(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  function regionToGeographicRegionIdentifier(region) {
    return getRegionApiIdentifier(region);
  }

  function getEffectiveRegion$3(config) {
    if (!config.control) {
      return normalizeRegionContractValue(config.region);
    }

    if (typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion') && normalizedControlRegionValue !== undefined && normalizedControlRegionValue !== null && normalizedControlRegionValue !== '') {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  function clearControlSubscription$2(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
  }

  function getDotStyleOptions(config = {}, hostElement) {
    if (!hostElement || typeof hostElement.dataset !== 'object') {
      return {
        dotColour: config.dotColour || '',
        transformation: config.transformation || '',
        shape: config.dotShape || 'circle'
      };
    }

    return {
      dotColour: config.dotColour ?? hostElement.dataset.visDotColour ?? '',
      transformation: config.transformation ?? hostElement.dataset.visTransformation ?? '',
      shape: config.dotShape ?? hostElement.dataset.visDotShape ?? 'circle'
    };
  }

  function createRecordNumberData(opacity = 1, options = {}) {
    return new Promise(function (resolve) {
      
      let recs = mapData.filter(r => r.occurrences_count !== 0).map(function (r) {
        return {
          gr: r.square,
          id: r.square,
          val: r.occurrences_count,
          caption: `${r.square}: ${r.occurrences_count || 0} records`
        };
      });
      const { dotColour = '', transformation = '', shape = 'circle' } = options || {};
      const resolvedTransform = transformation || '';
      const resolvedColourScale = dotColour || 'black';
      recs = resolveColours(recs, resolvedTransform, resolvedColourScale);
      resolve({ records: recs, size: 1, precision: 2000, shape, opacity });
    });
  }

  function createSpeciesNumberData(opacity = 1, options = {}) {
    return new Promise(function (resolve) {

      let recs = mapData.filter(r => r.species_count !== 0).map(function (r) {
        return {
          gr: r.square,
          id: r.square,
          val: r.species_count,
          caption: `${r.square}: ${r.species_count || 0} species`
        };
      });
      const { dotColour = '', transformation = '', shape = 'circle' } = options || {};
      const resolvedTransform = transformation || '';
      const resolvedColourScale = dotColour || 'black';
      recs = resolveColours(recs, resolvedTransform, resolvedColourScale);
      resolve({ records: recs, size: 1, precision: 2000, shape, opacity });
    });
  }

  function createRarityNumberData(opacity = 1, options = {}) {
    return new Promise(function (resolve) {

      let recs = mapData.filter(r => r.rarity_score != 0).map(function (r) {
        return {
          gr: r.square,
          id: r.square,
          val: r.rarity_score,
          caption: `${r.square}: ${r.rarity_score || 0} rarity score`
        };
      });
      const { dotColour = '', transformation = '', shape = 'circle' } = options || {};
      const resolvedTransform = transformation || '';
      const resolvedColourScale = dotColour || 'black';
      recs = resolveColours(recs, resolvedTransform, resolvedColourScale);
      resolve({ records: recs, size: 1, precision: 2000, shape, opacity });
    });
  }

  const gridStatsMapAdapter = createGridStatsMapAdapter();

  function renderGridStatsMap(element, config) {
    gridStatsMapAdapter.render(element, config);
  }

  // Adapter for Tanvis temporal year charts backed by BRC Charts.
  // Keeps all dependency checks and data-loading in one place.

  const TAXON_YEAR_STATS_RESOURCE$1 = 'taxon-year-stats';
  const DEFAULT_PAGE_LIMIT$2 = 10000;

  let temporalYearChartIdCounter = 0;

  function createTemporalYearChartAdapter() {
    return {
      name: 'temporal-year-chart',
      render(element, config) {
        clearTaxonIdSourceSubscription$6(element);
        clearControlSubscriptions(element);
        const renderConfig = {
          ...config,
          region: getEffectiveRegion$2(config)
        };

        element.__tanvisTemporalYearActiveYearRange = {
          startYear: renderConfig.startYear,
          endYear: renderConfig.endYear
        };

        // Remember the currently selected region across taxon changes and
        // stats-type toggles, since renderConfig itself is captured once
        // at render time and would otherwise go stale.
        element.__tanvisTemporalYearActiveRegion = renderConfig.region;

        if (renderConfig.control) {
          const controlBusCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event) {
              return;
            }

            if (event.type === 'year-range-change') {
              const startYear = normalizeYearValue(event.startYear);
              const endYear = normalizeYearValue(event.endYear);
              if (!Number.isInteger(startYear) || !Number.isInteger(endYear)) {
                console.error('Ignoring invalid year-range-change event for temporal year chart', event);
                return;
              }

              const nextYearRange = { startYear, endYear };
              element.__tanvisTemporalYearActiveYearRange = nextYearRange;
              updateTemporalYearChartForSpecies(element, {
                ...renderConfig,
                ...nextYearRange,
                region: element.__tanvisTemporalYearActiveRegion ?? renderConfig.region,
                taxonId: element.dataset.visTaxonid || renderConfig.taxonId
              });
              return;
            }

            if (event.type !== 'region-change') {
              return;
            }

            const currentRegion = normalizeRegionContractValue(
              element.__tanvisTemporalYearActiveRegion ?? renderConfig.region
            );
            const nextRegion = event.region === undefined || event.region === null
              ? currentRegion
              : normalizeRegionContractValue(event.region);

            if (nextRegion === currentRegion) {
              return;
            }

            element.dataset.visRegion = nextRegion === '' ? '' : String(nextRegion ?? '');
            updateTemporalYearChartForSpecies(element, {
              ...renderConfig,
              ...getActiveYearRange(element, renderConfig),
              region: nextRegion,
              taxonId: element.dataset.visTaxonid || renderConfig.taxonId
            });
          });

          element.__tanvisControlCleanup = () => {
            controlBusCleanup?.();
          };
          element.__tanvisControlId = renderConfig.control;
        }

        if (renderConfig.taxonIdSource) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$6(renderConfig.taxonIdSource, (speciesId) => {
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            updateTemporalYearChartForSpecies(element, {
              ...renderConfig,
              ...getActiveYearRange(element, renderConfig),
              region: element.__tanvisTemporalYearActiveRegion ?? renderConfig.region,
              taxonId: speciesId
            });
          });
        }

        const loadId = (element.__tanvisTemporalYearLoadId || 0) + 1;
        element.__tanvisTemporalYearLoadId = loadId;
        element.dataset.visTaxonid = renderConfig.taxonId || '';
        const status = createVisStatusReporter(element);
        clearElement(element);
        status.showInfo('Loading...');

        loadTemporalYearChart(element, renderConfig, status)
          .then(() => {
            if (element.__tanvisTemporalYearLoadId !== loadId) {
              return;
            }

            if (element.__tanvisTemporalYearChartHasStylesheet !== false) {
              status.clear();
            }
          })
          .catch((error) => {
            if (element.__tanvisTemporalYearLoadId !== loadId) {
              return;
            }

            clearElement(element);
            status.showError(normalizeErrorMessage(error, 'Failed to render temporal year chart'));
          });
      }
    };
  }

  function getEffectiveRegion$2(config) {
    const configuredRegion = normalizeRegionContractValue(config.region);
    if (!config.control || typeof document === 'undefined') {
      return configuredRegion;
    }

    const controlElement = document.getElementById(config.control);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')) {
      return normalizeRegionContractValue(controlElement.dataset.visRegion);
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return configuredRegion;
  }

  function subscribeToTaxonIdSource$6(taxonIdSourceId, onSpeciesSelected) {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const taxonIdSourceElement = document.getElementById(taxonIdSourceId);
    if (!taxonIdSourceElement) {
      return undefined;
    }

    const onRowSelected = (event) => {
      const speciesId = event?.detail?.speciesId;
      if (typeof speciesId !== 'string' || !speciesId.trim()) {
        return;
      }

      onSpeciesSelected(speciesId.trim());
    };

    taxonIdSourceElement.addEventListener('taxon-identified', onRowSelected);
    return () => {
      taxonIdSourceElement.removeEventListener('taxon-identified', onRowSelected);
    };
  }

  function clearTaxonIdSourceSubscription$6(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
  }

  function clearControlSubscriptions(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
    delete element.__tanvisControlId;
  }

  function getActiveYearRange(element, config) {
    return element.__tanvisTemporalYearActiveYearRange || {
      startYear: config.startYear,
      endYear: config.endYear
    };
  }

  async function updateTemporalYearChartForSpecies(element, config) {
    const chartInstance = element.__tanvisTemporalYearChartInstance;

    element.__tanvisTemporalYearActiveRegion = config.region;
    element.__tanvisTemporalYearActiveYearRange = {
      startYear: config.startYear,
      endYear: config.endYear
    };

    if (!chartInstance || typeof chartInstance.setChartOpts !== 'function') {
      return createTemporalYearChartAdapter().render(element, config);
    }

    const normalizedStartYear = normalizeYearValue(config.startYear);
    const normalizedEndYear = normalizeYearValue(config.endYear);
    const chartRecords = await fetchTaxonYearStats({
      apiBase: resolveApiBase(),
      taxonIdentifier: config.taxonId,
      startYear: normalizedStartYear,
      endYear: normalizedEndYear,
      region: config.region
    });

    const temporalStatsType = resolveActiveTemporalStatsType(element, config);
    const metric = resolveTemporalMetric(temporalStatsType, config);
    const chartContainer = element.querySelector('[data-tanvis-temporal-year-chart="chart"]');
    const chartOptions = createTemporalYearChartOptions({
      config,
      chartContainer,
      chartRecords,
      temporalStatsType,
      startYear: normalizedStartYear,
      endYear: normalizedEndYear
    });

    element.dataset.visTaxonid = config.taxonId || '';
    setTemporalStatsTypeState(element, temporalStatsType);
    element.__tanvisTemporalYearLoadId = (element.__tanvisTemporalYearLoadId || 0) + 1;
    element.__tanvisTemporalYearLatest = { config, chartRecords };

    const transformedData = transformTemporalYearChartData(chartRecords);

    console.log('Switch taxon', metric, transformedData);

    chartInstance.setChartOpts({
      ...chartOptions,
      metrics: [metric],
      data: transformedData
    });
  }

  async function loadTemporalYearChart(element, config, status) {

    console.log('Loading temporal year chart');

    const brcCharts = getBrcChartsGlobal$1();

    if (!brcCharts) {
      throw new Error('BRC Charts is not available. Include brccharts.min.umd.js before Tanvis.');
    }

    if (!getD3Global$1()) {
      throw new Error('D3 is not available. Include d3.v7.min.js and brccharts.min.umd.js before using the Tanvis temporal year chart.');
    }

    const hasStylesheet = ensureStylesheetDependency(status, {
      libraryName: 'BRC Charts',
      stylesheetHints: ['brccharts.umd.css'],
      message: 'BRC Charts stylesheet is missing. Include brccharts.umd.css to ensure the chart is styled correctly.'
    });

    element.__tanvisTemporalYearChartHasStylesheet = hasStylesheet;

    if (typeof brcCharts.temporal !== 'function') {
      throw new Error('BRC Charts temporal chart is not available. Include a compatible brccharts.min.umd.js bundle.');
    }

    ensureSharedStyles();

    const normalizedStartYear = normalizeYearValue(config.startYear);
    const normalizedEndYear = normalizeYearValue(config.endYear);
    const chartRecords = await fetchTaxonYearStats({
      apiBase: resolveApiBase(),
      taxonIdentifier: config.taxonId,
      startYear: normalizedStartYear,
      endYear: normalizedEndYear,
      region: config.region
    });

    const chartContainer = createTemporalYearChartContainer(element);
    const initialStatsType = resolveTemporalStatsType(config.temporalStatsType);
    setTemporalStatsTypeState(element, initialStatsType);
    const chartOptions = createTemporalYearChartOptions({
      config,
      chartContainer,
      chartRecords,
      temporalStatsType: initialStatsType,
      startYear: normalizedStartYear,
      endYear: normalizedEndYear
    });

    const statusElement = element.__tanvisVisStatusElement;
    clearElement(element);

    if (statusElement && statusElement.parentNode !== element) {
      element.appendChild(statusElement);
    }

    element.appendChild(chartContainer);

    const chartInstance = brcCharts.temporal(chartOptions);
    element.__tanvisTemporalYearChartInstance = chartInstance;
    element.__tanvisTemporalYearLatest = { config, chartRecords };

    if (config.temporalStatsType === 'switch') {
      element.appendChild(createTemporalStatsTypeSwitchControl({
        chartElement: element,
        selectedValue: initialStatsType,
        chartInstance,
        config,
        chartRecords
      }));
    }

    if (config.temporalStatsType === 'records' || config.temporalStatsType === 'squares') {
      element.dataset.tanvisTemporalStatsType = initialStatsType;
    }
  }

  async function fetchTaxonYearStats({ apiBase, taxonIdentifier, startYear, endYear, region }) {
    const resourceUrl = resolveResourceUrl$1(apiBase, TAXON_YEAR_STATS_RESOURCE$1);
    const rows = [];
    let offset = 0;

    if (!taxonIdentifier) {
      return rows;
    }

    while (true) {
      const pageUrl = new URL(resourceUrl.toString());
      pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);
      pageUrl.searchParams.set('year[gte]', String(startYear));
      pageUrl.searchParams.set('year[lte]', String(endYear));
      pageUrl.searchParams.set('higher_geography_identifier[eq]', region ? region : 'null');
      pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT$2));
      pageUrl.searchParams.set('offset', String(offset));
   
      const payload = await fetchJson$5(pageUrl.toString(), 'Failed to load taxon-year-stats');

      console.log('Fetched taxon-year-stats page', offset, payload);

      const pageRows = getListData(payload);
      rows.push(...pageRows);

      if (pageRows.length < DEFAULT_PAGE_LIMIT$2) {
        break;
      }

      offset += DEFAULT_PAGE_LIMIT$2;
    }

    return rows;
  }

  function createTemporalYearChartContainer(element) {
    const container = document.createElement('div');
    container.dataset.tanvisTemporalYearChart = 'chart';

    if (!element.id) {
      temporalYearChartIdCounter += 1;
      element.id = `tanvis-temporal-year-chart-${temporalYearChartIdCounter}`;
    }

    container.id = `${element.id}__chart`;
    return container;
  }

  function createTemporalStatsTypeSwitchControl({ chartElement, selectedValue = 'records', chartInstance, config, chartRecords }) {
    const group = createRadioGroup({
      name: `${chartElement.id || 'tanvis-temporal-year-chart'}-temporal-stats-switch`,
      selectedValue,
      items: [
        { value: 'records', label: 'Records' },
        { value: 'squares', label: 'Squares' }
      ],
      onChange: (value) => {
        if (!chartInstance || typeof chartInstance.setChartOpts !== 'function') {
          return;
        }

        // Pull the latest config/data instead of the values captured when the
        // control was created, since the selected region or taxon may have
        // changed since then.
        const latest = chartElement.__tanvisTemporalYearLatest || { config, chartRecords };
        const temporalStatsType = resolveTemporalStatsType(value);
        const metric = resolveTemporalMetric(temporalStatsType, latest.config);

        console.log('Switch control', metric);

        chartInstance.setChartOpts({
          metrics: [metric],
          data: transformTemporalYearChartData(latest.chartRecords, temporalStatsType)
        });

        setTemporalStatsTypeState(chartElement, temporalStatsType);
      }
    });

    group.classList.add('tanvis-temporal-year-chart-switch', 'tanvis-grid-stats-switch');
    return group;
  }

  function createTemporalYearChartOptions({ config, chartContainer, chartRecords, temporalStatsType, startYear, endYear }) {
    const metric = resolveTemporalMetric(temporalStatsType, config);

    return {
      selector: `#${chartContainer.id}`,
      data: transformTemporalYearChartData(chartRecords, temporalStatsType),
      // BRC Charts derives taxa from data when omitted, which yields an empty
      // array (and then errors) when there is no data yet, so it must be set explicitly.
      taxa: [''],
      metrics: [metric],
      periodType: 'year',
      chartStyle: config.chartType,
      lineInterpolator: 'curveMonotoneX',
      showLegend: true,
      interactivity: 'none',
      margin: { left: 40, right: 20, bottom: 20 },
      minY: 0,
      perRow: 1,
      ...(Number.isFinite(startYear) ? { minPeriod: startYear } : {}),
      ...(Number.isFinite(endYear) ? { maxPeriod: endYear } : {}),
      ...(config.expand !== undefined ? { expand: config.expand } : {}),
      ...(config.width !== undefined ? { width: config.width } : {}),
      ...(config.height !== undefined ? { height: config.height } : {})
    };
  }

  function normalizeYearValue(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }

    return undefined;
  }

  function resolveTemporalStatsType(value) {
    const normalized = String(value || '').trim().toLowerCase();

    if (normalized === 'squares') {
      return 'squares';
    }

    if (normalized === 'records') {
      return 'records';
    }

    return 'records';
  }

  function resolveActiveTemporalStatsType(element, config) {
    const selectedControlValue = getSelectedTemporalStatsTypeFromControl(element);
    if (selectedControlValue === 'records' || selectedControlValue === 'squares') {
      return selectedControlValue;
    }

    const hostValue = resolveTemporalStatsType(element?.__tanvisTemporalYearActiveStatsType);
    if (hostValue === 'records' || hostValue === 'squares') {
      return hostValue;
    }

    const datasetValue = resolveTemporalStatsType(element?.dataset?.tanvisTemporalStatsType);
    if (datasetValue === 'records' || datasetValue === 'squares') {
      return datasetValue;
    }

    return resolveTemporalStatsType(config.temporalStatsType);
  }

  function getSelectedTemporalStatsTypeFromControl(element) {
    if (!element) {
      return null;
    }

    const checkedInput = element.querySelector('.tanvis-temporal-year-chart-switch input[type="radio"]:checked');
    if (!checkedInput) {
      return null;
    }

    return resolveTemporalStatsType(checkedInput.value);
  }

  function setTemporalStatsTypeState(element, temporalStatsType) {
    const normalized = resolveTemporalStatsType(temporalStatsType);

    if (element) {
      element.dataset.tanvisTemporalStatsType = normalized;
      element.__tanvisTemporalYearActiveStatsType = normalized;
    }

    return normalized;
  }

  function resolveTemporalMetric(temporalStatsType, config) {
    const regionLabel = formatTemporalRegionLabel(config?.region);
    if (temporalStatsType === 'squares') {
      return { prop: 'count', label: `Grid squares (${regionLabel})`, colour: config.squaresColour };
    }

    return { prop: 'count', label: `Records (${regionLabel})`, colour: config.recordsColour };
  }

  function formatTemporalRegionLabel(region) {
    return formatRegionLabel(region);
  }

  function transformTemporalYearChartData(chartRecords, temporalStatsType = 'records') {
    const normalizedStatsType = resolveTemporalStatsType(temporalStatsType);

    return chartRecords.map((row) => ({
      period: Number(row.year),
      count: Number(normalizedStatsType === 'squares'
        ? (row.grid_square_count || 0)
        : (row.occurrences_count || 0))
    }));
  }

  function resolveResourceUrl$1(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$5(url, defaultErrorMessage) {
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

  function getListData(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.records)) {
      return payload.records;
    }

    return [];
  }

  function getBrcChartsGlobal$1() {
    if (typeof window === 'undefined') {
      return null;
    }

    return window.brccharts || null;
  }

  function getD3Global$1() {
    // Resolve D3 from the same global context used in tests so the adapter
    // behaves consistently in both the browser and Vitest.
    if (typeof window === 'undefined' && typeof globalThis === 'undefined') {
      return null;
    }

    return globalThis.d3 || window?.d3 || null;
  }

  const temporalYearChartAdapter = createTemporalYearChartAdapter();

  function renderTemporalYearChart(element, config) {
    temporalYearChartAdapter.render(element, config);
  }

  const OCCURRENCES_RESOURCE = 'occurrences';
  const DEFAULT_PAGE_LIMIT$1 = 10000;
  const WEEKS_PER_YEAR = 52;
  const RECORDS_COLOUR = '#1d4ed8';

  let chartIdCounter = 0;

  function createTemporalPhenologyChartAdapter() {
    return {
      name: 'temporal-phenology-chart',
      render(element, config) {
        clearTaxonIdSourceSubscription$5(element);
        clearControlSubscription$1(element);

        const renderConfig = {
          ...config,
          region: getEffectiveRegion$1(config)
        };
        const status = createVisStatusReporter(element);

        clearElement(element);
        element.__tanvisTemporalPhenologyChartInstance = null;
        element.__tanvisTemporalPhenologyChartContainer = null;
        element.__tanvisTemporalPhenologyConfig = renderConfig;
        element.dataset.visTaxonid = renderConfig.taxonId || '';
        element.dataset.visRegion = String(renderConfig.region ?? '');

        const refresh = (nextConfig) => {
          const currentConfig = {
            ...nextConfig,
            region: normalizeRegionContractValue(nextConfig.region)
          };
          element.__tanvisTemporalPhenologyConfig = currentConfig;
          element.dataset.visTaxonid = currentConfig.taxonId || '';
          element.dataset.visRegion = String(currentConfig.region ?? '');

          const loadId = (element.__tanvisTemporalPhenologyLoadId || 0) + 1;
          element.__tanvisTemporalPhenologyLoadId = loadId;
          const hasChart = element.__tanvisTemporalPhenologyChartContainer?.parentNode === element;
          if (hasChart) {
            showTemporalPhenologyLoadingIndicator(element, loadId);
          } else {
            status.showInfo('Loading...');
          }

          loadTemporalPhenologyChart(element, currentConfig, status, loadId)
            .then(() => {
              if (element.__tanvisTemporalPhenologyLoadId === loadId) {
                hideTemporalPhenologyLoadingIndicator(element, loadId);
              }
            })
            .catch((error) => {
              if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
                return;
              }

              hideTemporalPhenologyLoadingIndicator(element, loadId);
              status.showError(normalizeErrorMessage(error, 'Failed to render temporal phenology chart'));
            });
        };

        if (renderConfig.control) {
          const controlCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event) {
              return;
            }

            const currentConfig = element.__tanvisTemporalPhenologyConfig || renderConfig;
            if (event.type === 'year-range-change') {
              const startYear = normalizePhenologyYear(event.startYear);
              const endYear = normalizePhenologyYear(event.endYear);
              if (startYear === undefined || endYear === undefined) {
                console.error('Ignoring invalid year-range-change event for temporal phenology chart', event);
                return;
              }

              refresh({
                ...currentConfig,
                startYear,
                endYear,
                taxonId: element.dataset.visTaxonid || currentConfig.taxonId
              });
              return;
            }

            if (event.type !== 'region-change') {
              return;
            }

            const nextRegion = event.region === undefined || event.region === null
              ? currentConfig.region
              : normalizeRegionContractValue(event.region);

            if (nextRegion === normalizeRegionContractValue(currentConfig.region)) {
              return;
            }

            refresh({
              ...currentConfig,
              region: nextRegion,
              taxonId: element.dataset.visTaxonid || currentConfig.taxonId
            });
          });

          element.__tanvisTemporalPhenologyControlCleanup = controlCleanup;
        }

        if (renderConfig.taxonIdSource) {
          element.__tanvisTemporalPhenologyTaxonIdSourceCleanup = subscribeToTaxonIdSource$5(
            renderConfig.taxonIdSource,
            (speciesId) => {
              const currentConfig = element.__tanvisTemporalPhenologyConfig || renderConfig;
              if (!speciesId || speciesId === element.dataset.visTaxonid) {
                return;
              }

              refresh({
                ...currentConfig,
                taxonId: speciesId
              });
            }
          );
        }

        refresh(renderConfig);
      }
    };
  }

  function showTemporalPhenologyLoadingIndicator(element, loadId) {
    ensureSharedStyles();
    element.classList.add('tanvis-map-data-container');

    let indicator = element.querySelector('[data-tanvis-phenology-loading]');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.className = 'tanvis-map-loading';
      indicator.dataset.tanvisPhenologyLoading = '';
      indicator.setAttribute('role', 'status');
      indicator.setAttribute('aria-live', 'polite');

      const content = document.createElement('div');
      content.className = 'tanvis-map-loading-indicator';

      const spinner = document.createElement('span');
      spinner.className = 'tanvis-map-loading-spinner';
      spinner.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.textContent = 'Loading occurrence data...';

      content.append(spinner, label);
      indicator.appendChild(content);
      element.appendChild(indicator);
    }

    indicator.dataset.loadId = String(loadId);
    const chartContainer = element.querySelector('[data-tanvis-temporal-phenology-chart="chart"]');
    const chartSurface = chartContainer?.querySelector('svg') || chartContainer || element;

    if (indicator.__tanvisPositionIndicator) {
      window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
    }

    const positionIndicator = () => {
      if (!chartSurface.isConnected || !element.isConnected) {
        return;
      }

      const surfaceBounds = chartSurface.getBoundingClientRect();
      const containerBounds = element.getBoundingClientRect();
      indicator.style.left = `${surfaceBounds.left - containerBounds.left}px`;
      indicator.style.top = `${surfaceBounds.top - containerBounds.top}px`;
      indicator.style.width = `${surfaceBounds.width}px`;
      indicator.style.height = `${surfaceBounds.height}px`;
    };

    indicator.__tanvisPositionIndicator = positionIndicator;
    positionIndicator();
    window.addEventListener('resize', positionIndicator);
  }

  function hideTemporalPhenologyLoadingIndicator(element, loadId) {
    const indicator = element.querySelector('[data-tanvis-phenology-loading]');
    if (indicator?.dataset.loadId === String(loadId)) {
      if (indicator.__tanvisPositionIndicator) {
        window.removeEventListener('resize', indicator.__tanvisPositionIndicator);
      }
      indicator.remove();
    }
  }

  async function loadTemporalPhenologyChart(element, config, status, loadId) {
    const brcCharts = getBrcChartsGlobal();
    if (!brcCharts) {
      throw new Error('BRC Charts is not available. Include brccharts.min.umd.js before Tanvis.');
    }

    if (!getD3Global()) {
      throw new Error('D3 is not available. Include d3.v7.min.js and brccharts.min.umd.js before using the Tanvis temporal phenology chart.');
    }

    if (typeof brcCharts.temporal !== 'function') {
      throw new Error('BRC Charts temporal chart is not available. Include a compatible brccharts.min.umd.js bundle.');
    }

    const hasStylesheet = ensureStylesheetDependency(status, {
      libraryName: 'BRC Charts',
      stylesheetHints: ['brccharts.umd.css'],
      message: 'BRC Charts stylesheet is missing. Include brccharts.umd.css to ensure the chart is styled correctly.'
    });
    ensureSharedStyles();

    const occurrences = await fetchPhenologyOccurrences({
      apiBase: resolveApiBase(),
      taxonIdentifier: config.taxonId,
      region: config.region,
      startYear: config.startYear,
      endYear: config.endYear
    });

    if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
      return;
    }

    const data = aggregateOccurrencesByWeek(occurrences);
    let chartContainer = element.__tanvisTemporalPhenologyChartContainer;
    let chartInstance = element.__tanvisTemporalPhenologyChartInstance;

    if (chartInstance && typeof chartInstance.setChartOpts === 'function' && chartContainer?.parentNode === element) {
      const chartOptions = createTemporalPhenologyChartOptions(config, chartContainer, data);
      const updateResult = chartInstance.setChartOpts(chartOptions);
      if (updateResult && typeof updateResult.then === 'function') {
        await updateResult;
      }
    } else {
      if (chartContainer?.parentNode === element) {
        chartContainer.remove();
      }

      chartContainer = createTemporalPhenologyChartContainer(element);
      element.appendChild(chartContainer);
      chartInstance = brcCharts.temporal(createTemporalPhenologyChartOptions(config, chartContainer, data));
    }

    if (element.__tanvisTemporalPhenologyLoadId !== loadId) {
      return;
    }

    element.__tanvisTemporalPhenologyChartContainer = chartContainer;
    element.__tanvisTemporalPhenologyChartInstance = chartInstance;
    element.__tanvisTemporalPhenologyLatestData = data;

    if (hasStylesheet) {
      status.clear();
    }
  }

  async function fetchPhenologyOccurrences({ apiBase, taxonIdentifier, region, startYear, endYear }) {
    const normalizedTaxonIdentifier = typeof taxonIdentifier === 'string' ? taxonIdentifier.trim() : '';
    if (!normalizedTaxonIdentifier) {
      return [];
    }

    const resourceUrl = resolveResourceUrl$3(apiBase, OCCURRENCES_RESOURCE);
    const rows = [];
    let offset = 0;

    while (true) {
      const pageUrl = new URL(resourceUrl.toString());
      pageUrl.searchParams.set('taxon_identifier[eq]', normalizedTaxonIdentifier);
      if (region) {
        pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
      }
      const startDate = formatCalendarYearBoundary(startYear, '01-01');
      const endDate = formatCalendarYearBoundary(endYear, '12-31');
      if (startDate) {
        pageUrl.searchParams.set('from_date[gte]', startDate);
      }
      if (endDate) {
        pageUrl.searchParams.set('to_date[lte]', endDate);
      }
      pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT$1));
      pageUrl.searchParams.set('offset', String(offset));

      const payload = await fetchJson$7(pageUrl.toString(), 'Failed to load occurrences');
      const pageRows = getListData$2(payload);
      rows.push(...pageRows);

      if (pageRows.length < DEFAULT_PAGE_LIMIT$1) {
        break;
      }

      offset += DEFAULT_PAGE_LIMIT$1;
    }

    return rows;
  }

  function formatCalendarYearBoundary(value, monthAndDay) {
    const year = normalizePhenologyYear(value);
    return year === undefined ? undefined : `${year}-${monthAndDay}`;
  }

  function normalizePhenologyYear(value) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const year = Number(value);
    return Number.isInteger(year) && year >= 1000 && year <= 3000
      ? year
      : undefined;
  }

  function aggregateOccurrencesByWeek(occurrences) {
    const counts = Array(WEEKS_PER_YEAR).fill(0);

    for (const occurrence of occurrences) {
      const fromDate = normalizeOccurrenceDate(occurrence?.from_date);
      const toDate = normalizeOccurrenceDate(occurrence?.to_date);
      if (!fromDate || fromDate !== toDate) {
        continue;
      }

      const week = getIsoWeekNumber(fromDate);
      if (!week) {
        continue;
      }

      // if (week === 1 || week >= WEEKS_PER_YEAR) {
      //   console.log('[temporal-phenology-chart] exact-date occurrence in edge week', 
      //     {
      //     date: fromDate,
      //     week
      //   });
      // }

      if (week > WEEKS_PER_YEAR) {
        continue;
      }

      counts[week - 1] += 1;
    }

    return counts.map((count, index) => ({
      period: index + 1,
      count
    }));
  }

  function normalizeOccurrenceDate(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function getIsoWeekNumber(dateValue) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue);
    if (!match) {
      return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year
      || date.getUTCMonth() !== month - 1
      || date.getUTCDate() !== day
    ) {
      return null;
    }

    const weekday = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - weekday);
    const firstDayOfWeekYear = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    return Math.ceil(((date - firstDayOfWeekYear) / 86400000 + 1) / 7);
  }

  function createTemporalPhenologyChartOptions(config, chartContainer, data) {
    return {
      selector: `#${chartContainer.id}`,
      data,
      taxa: [''],
      metrics: [{
        prop: 'count',
        label: `Records (${formatRegionLabel(config.region)})`,
        colour: config.recordsColour || RECORDS_COLOUR
      }],
      periodType: 'week',
      // minPeriodTrans: 1,
      // maxPeriodTrans: WEEKS_PER_YEAR,
      footer: formatPhenologyDateRange(config.startYear, config.endYear),
      missingValues: 0,
      lineInterpolator: 'curveMonotoneX',
      chartStyle: config.chartType || 'line',
      showLegend: true,
      interactivity: 'none',
      axisLabelFontSize: 12,
      minY: 0,
      perRow: 1,
      margin: { left: 40, right: 0, top: 20, bottom: 15 },
      ...(config.expand !== undefined ? { expand: config.expand } : {}),
      ...(config.width !== undefined ? { width: config.width } : {}),
      ...(config.height !== undefined ? { height: config.height } : {})
    };
  }

  function formatPhenologyDateRange(startYear, endYear) {
    const startDate = formatCalendarYearBoundary(startYear, '01-01');
    const endDate = formatCalendarYearBoundary(endYear, '12-31');

    if (startDate && endDate) {
      return `Records from ${startDate} to ${endDate}`;
    }
    if (startDate) {
      return `Records from ${startDate} onwards`;
    }
    if (endDate) {
      return `Records through ${endDate}`;
    }
    return 'Records from all dates';
  }

  function createTemporalPhenologyChartContainer(element) {
    const container = document.createElement('div');
    container.dataset.tanvisTemporalPhenologyChart = 'chart';

    if (!element.id) {
      chartIdCounter += 1;
      element.id = `tanvis-temporal-phenology-chart-${chartIdCounter}`;
    }

    container.id = `${element.id}__chart`;
    return container;
  }

  function getEffectiveRegion$1(config) {
    const configuredRegion = normalizeRegionContractValue(config.region);
    if (!config.control || typeof document === 'undefined') {
      return configuredRegion;
    }

    const controlElement = document.getElementById(config.control);
    if (controlElement && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')) {
      return normalizeRegionContractValue(controlElement.dataset.visRegion);
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return configuredRegion;
  }

  function subscribeToTaxonIdSource$5(taxonIdSourceId, onSpeciesSelected) {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const sourceElement = document.getElementById(taxonIdSourceId);
    if (!sourceElement) {
      return undefined;
    }

    const onTaxonIdentified = (event) => {
      const speciesId = event?.detail?.speciesId;
      if (typeof speciesId === 'string' && speciesId.trim()) {
        onSpeciesSelected(speciesId.trim());
      }
    };

    sourceElement.addEventListener('taxon-identified', onTaxonIdentified);
    return () => sourceElement.removeEventListener('taxon-identified', onTaxonIdentified);
  }

  function clearTaxonIdSourceSubscription$5(element) {
    const cleanup = element?.__tanvisTemporalPhenologyTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }
    delete element.__tanvisTemporalPhenologyTaxonIdSourceCleanup;
  }

  function clearControlSubscription$1(element) {
    const cleanup = element?.__tanvisTemporalPhenologyControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }
    delete element.__tanvisTemporalPhenologyControlCleanup;
  }

  function getBrcChartsGlobal() {
    return typeof window === 'undefined' ? null : window.brccharts || null;
  }

  function getD3Global() {
    if (typeof globalThis !== 'undefined' && globalThis.d3) {
      return globalThis.d3;
    }
    return typeof window === 'undefined' ? null : window.d3 || null;
  }

  const temporalPhenologyChartAdapter = createTemporalPhenologyChartAdapter();

  function renderTemporalPhenologyChart(element, config) {
    temporalPhenologyChartAdapter.render(element, config);
  }

  const TAXA_RESOURCE$3 = 'taxa';
  const DEFAULT_PLACEHOLDER_TEXT$3 = 'No taxon selected';

  function createSpeciesNameBlockAdapter() {
    return {
      name: 'species-name-block',
      render(element, config) {
        const taxonIdSourceId = config.taxonIdSource || '';
        const shouldPreserveTaxonIdSourceSubscription = Boolean(
          element.__tanvisTaxonIdSourceCleanup
          && element.__tanvisTaxonIdSourceId === taxonIdSourceId
        );

        if (!shouldPreserveTaxonIdSourceSubscription) {
          clearTaxonIdSourceSubscription$4(element);
        }

        if (config.taxonIdSource && !shouldPreserveTaxonIdSourceSubscription) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$4(taxonIdSourceId, (speciesId) => {
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            element.dataset.visTaxonid = speciesId;
            createSpeciesNameBlockAdapter().render(element, {
              ...config,
              taxonId: speciesId
            });
          });
          element.__tanvisTaxonIdSourceId = taxonIdSourceId;
        }

        const status = createVisStatusReporter(element);
        const taxonIdentifier = resolveTaxonIdentifier$4(element, config);
        const content = ensureContentStructure$4(element);

        if (!taxonIdentifier) {
          status.clear();
          renderPlaceholder$2(content);
          return;
        }

        const loadId = (element.__tanvisSpeciesNameBlockLoadId || 0) + 1;
        element.__tanvisSpeciesNameBlockLoadId = loadId;
        element.dataset.visTaxonid = taxonIdentifier;

        fetchTaxon$2({
          apiBase: resolveApiBase(),
          taxonIdentifier
        })
          .then((taxon) => {
            if (element.__tanvisSpeciesNameBlockLoadId !== loadId) {
              return;
            }

            renderSpeciesNameBlockContent(content, taxon, config);
            status.clear();
          })
          .catch((error) => {
            if (element.__tanvisSpeciesNameBlockLoadId !== loadId) {
              return;
            }

            status.showError(normalizeErrorMessage(error, 'Failed to load taxon details'));
          });
      }
    };
  }

  function resolveTaxonIdentifier$4(element, config) {
    const fromDataset = normalizeValue$4(element?.dataset?.visTaxonid);
    if (fromDataset) {
      return fromDataset;
    }

    return normalizeValue$4(config?.taxonId);
  }

  function normalizeValue$4(value) {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  function subscribeToTaxonIdSource$4(taxonIdSourceId, onSpeciesSelected) {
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

  function clearTaxonIdSourceSubscription$4(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
    delete element.__tanvisTaxonIdSourceId;
  }

  async function fetchTaxon$2({ apiBase, taxonIdentifier }) {
    const taxonUrl = resolveTaxonUrl$2(apiBase, taxonIdentifier);
    const payload = await fetchJson$4(taxonUrl.toString(), 'Failed to load taxon details');
    return getTaxonRecord$3(payload);
  }

  function resolveTaxonUrl$2(apiBase, taxonIdentifier) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${TAXA_RESOURCE$3}/${encodeURIComponent(taxonIdentifier)}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$4(url, defaultErrorMessage) {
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

  function getTaxonRecord$3(payload) {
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

  function ensureContentStructure$4(element) {
    if (element.__tanvisSpeciesNameBlockContent?.isConnected) {
      return element.__tanvisSpeciesNameBlockContent;
    }

    clearElement(element);

    const doc = element?.ownerDocument || document;
    const content = doc.createElement('span');
    content.dataset.tanvisSpeciesNameBlock = 'content';

    const placeholder = doc.createElement('span');
    placeholder.dataset.tanvisSpeciesNameBlock = 'placeholder';

    const primary = doc.createElement('span');
    primary.dataset.tanvisSpeciesNameBlock = 'primary';
    const primaryText = doc.createElement('span');
    const primaryScientific = doc.createElement('em');
    const primaryAuthority = doc.createTextNode('');
    primary.append(primaryText, primaryScientific, primaryAuthority);

    const secondaryWrapper = doc.createElement('span');
    secondaryWrapper.dataset.tanvisSpeciesNameBlock = 'secondary';
    const secondaryText = doc.createElement('span');
    const secondaryScientific = doc.createElement('em');
    const secondaryAuthority = doc.createTextNode('');
    const secondaryOpen = doc.createTextNode(' (');
    const secondaryClose = doc.createTextNode(')');
    secondaryWrapper.append(secondaryOpen, secondaryText, secondaryScientific, secondaryAuthority, secondaryClose);

    content.append(placeholder, primary, secondaryWrapper);
    element.appendChild(content);

    content.__tanvisSpeciesNameBlockNodes = {
      placeholder,
      primary,
      primaryText,
      primaryScientific,
      primaryAuthority,
      secondaryWrapper,
      secondaryOpen,
      secondaryText,
      secondaryScientific,
      secondaryAuthority,
      secondaryClose
    };

    element.__tanvisSpeciesNameBlockContent = content;
    return content;
  }

  function renderPlaceholder$2(content) {
    const nodes = content.__tanvisSpeciesNameBlockNodes;
    resetNameContent(nodes);
    nodes.placeholder.textContent = DEFAULT_PLACEHOLDER_TEXT$3;
    // Keep the placeholder text in the DOM (visibility hidden) so the block retains its layout space.
    nodes.placeholder.hidden = false;
    //nodes.placeholder.style.visibility = 'hidden';
    nodes.placeholder.style.opacity = '0.3';
    nodes.primary.hidden = true;
    nodes.secondaryWrapper.hidden = true;
  }

  function renderSpeciesNameBlockContent(content, taxon, config) {
    const nodes = content.__tanvisSpeciesNameBlockNodes;
    resetNameContent(nodes);

    const hasPrimaryName = setNameContent(nodes.primaryText, nodes.primaryScientific, nodes.primaryAuthority, taxon, config?.primaryName, config?.authority === true);
    const secondaryNameType = normalizeValue$4(config?.secondaryName);

    nodes.placeholder.hidden = true;
    nodes.primary.hidden = !hasPrimaryName;

    let hasSecondaryName = false;
    if (secondaryNameType && secondaryNameType !== 'none') {
      hasSecondaryName = setNameContent(nodes.secondaryText, nodes.secondaryScientific, nodes.secondaryAuthority, taxon, secondaryNameType, config?.authority === true);

      if (hasSecondaryName && !hasPrimaryName) {
        nodes.secondaryOpen.textContent = '(';
      } else {
        nodes.secondaryOpen.textContent = ' (';
      }

      if (hasSecondaryName) {
        nodes.secondaryClose.textContent = ')';
      }
    }

    nodes.secondaryWrapper.hidden = !hasSecondaryName;

    if (!hasPrimaryName && !hasSecondaryName) {
      renderPlaceholder$2(content);
    }
  }

  function resetNameContent(nodes) {
    nodes.placeholder.textContent = '';
    nodes.primaryText.textContent = '';
    nodes.primaryScientific.textContent = '';
    nodes.primaryAuthority.textContent = '';
    nodes.secondaryText.textContent = '';
    nodes.secondaryScientific.textContent = '';
    nodes.secondaryAuthority.textContent = '';
    nodes.placeholder.hidden = true;
    //nodes.placeholder.style.visibility = '';
    nodes.placeholder.style.opacity = '';
    nodes.secondaryOpen.textContent = '';
    nodes.secondaryClose.textContent = '';
  }

  function setNameContent(textElement, scientificElement, authorityTextNode, taxon, nameType, includeAuthority) {
    if (nameType === 'scientific') {
      const scientificName = normalizeValue$4(taxon?.scientific_name);
      if (!scientificName) {
        return false;
      }

      textElement.hidden = true;
      scientificElement.hidden = false;
      scientificElement.textContent = scientificName;

      if (includeAuthority) {
        const authorship = normalizeValue$4(taxon?.scientific_name_authorship);
        if (authorship) {
          authorityTextNode.textContent = ` ${authorship}`;
        }
      }

      return true;
    }

    if (nameType === 'vernacular') {
      const vernacularName = normalizeValue$4(taxon?.vernacular_name);
      if (!vernacularName) {
        return false;
      }

      scientificElement.hidden = true;
      textElement.hidden = false;
      textElement.textContent = vernacularName;
      return true;
    }

    return false;
  }

  const speciesNameBlockAdapter = createSpeciesNameBlockAdapter();

  function renderSpeciesNameBlock(element, config) {
    speciesNameBlockAdapter.render(element, config);
  }

  const TAXA_RESOURCE$2 = 'taxa';
  const DEFAULT_PLACEHOLDER_TEXT$2 = 'No species remarks available.';

  function createSpeciesRemarksBlockAdapter() {
    return {
      name: 'species-remarks-block',
      render(element, config) {
        const taxonIdSourceId = config.taxonIdSource || '';
        const shouldPreserveTaxonIdSourceSubscription = Boolean(
          element.__tanvisTaxonIdSourceCleanup
          && element.__tanvisTaxonIdSourceId === taxonIdSourceId
        );

        if (!shouldPreserveTaxonIdSourceSubscription) {
          clearTaxonIdSourceSubscription$3(element);
        }

        if (config.taxonIdSource && !shouldPreserveTaxonIdSourceSubscription) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$3(taxonIdSourceId, (speciesId) => {
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            element.dataset.visTaxonid = speciesId;
            createSpeciesRemarksBlockAdapter().render(element, {
              ...config,
              taxonId: speciesId
            });
          });
          element.__tanvisTaxonIdSourceId = taxonIdSourceId;
        }

        const status = createVisStatusReporter(element);
        const taxonIdentifier = resolveTaxonIdentifier$3(element, config);
        const content = ensureContentStructure$3(element);

        if (!taxonIdentifier) {
          status.clear();
          renderPlaceholder$1(content);
          return;
        }

        const loadId = (element.__tanvisSpeciesRemarksBlockLoadId || 0) + 1;
        element.__tanvisSpeciesRemarksBlockLoadId = loadId;
        element.dataset.visTaxonid = taxonIdentifier;

        fetchTaxon$1({
          apiBase: resolveApiBase(),
          taxonIdentifier
        })
          .then((taxon) => {
            if (element.__tanvisSpeciesRemarksBlockLoadId !== loadId) {
              return;
            }

            renderSpeciesRemarksBlockContent(content, taxon);
            status.clear();
          })
          .catch((error) => {
            if (element.__tanvisSpeciesRemarksBlockLoadId !== loadId) {
              return;
            }

            status.showError(normalizeErrorMessage(error, 'Failed to load taxon details'));
          });
      }
    };
  }

  function resolveTaxonIdentifier$3(element, config) {
    const fromDataset = normalizeValue$3(element?.dataset?.visTaxonid);
    if (fromDataset) {
      return fromDataset;
    }

    return normalizeValue$3(config?.taxonId);
  }

  function normalizeValue$3(value) {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  function subscribeToTaxonIdSource$3(taxonIdSourceId, onSpeciesSelected) {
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

  function clearTaxonIdSourceSubscription$3(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
    delete element.__tanvisTaxonIdSourceId;
  }

  async function fetchTaxon$1({ apiBase, taxonIdentifier }) {
    const taxonUrl = resolveTaxonUrl$1(apiBase, taxonIdentifier);
    const payload = await fetchJson$3(taxonUrl.toString(), 'Failed to load taxon details');
    return getTaxonRecord$2(payload);
  }

  function resolveTaxonUrl$1(apiBase, taxonIdentifier) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${TAXA_RESOURCE$2}/${encodeURIComponent(taxonIdentifier)}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$3(url, defaultErrorMessage) {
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

  function getTaxonRecord$2(payload) {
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

  function ensureContentStructure$3(element) {
    if (element.__tanvisSpeciesRemarksBlockContent?.isConnected) {
      return element.__tanvisSpeciesRemarksBlockContent;
    }

    clearElement(element);

    const doc = element?.ownerDocument || document;
    const content = doc.createElement('span');
    content.dataset.tanvisSpeciesRemarksBlock = 'content';
    element.appendChild(content);

    element.__tanvisSpeciesRemarksBlockContent = content;
    return content;
  }

  function renderPlaceholder$1(content) {
    content.textContent = DEFAULT_PLACEHOLDER_TEXT$2;
  }

  function renderSpeciesRemarksBlockContent(content, taxon) {
    const remarks = normalizeValue$3(taxon?.taxon_remarks);

    if (!remarks) {
      renderPlaceholder$1(content);
      return;
    }

    content.textContent = remarks;
  }

  const speciesRemarksBlockAdapter = createSpeciesRemarksBlockAdapter();

  function renderSpeciesRemarksBlock(element, config) {
    speciesRemarksBlockAdapter.render(element, config);
  }

  const TAXON_STATS_RESOURCE = 'taxon-stats';
  const TAXON_YEAR_STATS_RESOURCE = 'taxon-year-stats';
  const DEFAULT_PAGE_LIMIT = 10000;
  const AVE_RECS_YEAR_SPAN = 10;

  // Adjust these to change the spacing between info rows and between each label and its value.
  const ROW_SPACING_PX = 6;
  const LABEL_VALUE_GAP_PX = 8;

  function createSpeciesInfoBlockAdapter() {
    return {
      name: 'species-info-block',
      render(element, config) {
        const effectiveRegion = getEffectiveRegion(config);
        const renderConfig = {
          ...config,
          region: normalizeRegionContractValue(effectiveRegion)
        };

        const taxonIdSourceId = renderConfig.taxonIdSource || '';
        const shouldPreserveTaxonIdSourceSubscription = Boolean(
          element.__tanvisTaxonIdSourceCleanup
          && element.__tanvisTaxonIdSourceId === taxonIdSourceId
        );
        const shouldPreserveControlSubscription = Boolean(
          element.__tanvisControlCleanup
          && element.__tanvisControlId === renderConfig.control
        );

        if (!shouldPreserveTaxonIdSourceSubscription) {
          clearTaxonIdSourceSubscription$2(element);
        }
        if (!shouldPreserveControlSubscription) {
          clearControlSubscription(element);
        }

        if (renderConfig.control && !shouldPreserveControlSubscription) {
          const controlBusCleanup = subscribeToControl(renderConfig.control, (event) => {
            if (!event || event.type !== 'region-change') {
              return;
            }

            const nextRegion = normalizeRegionContractValue(
              event.region === undefined || event.region === null ? renderConfig.region : event.region
            );
            const currentRegion = normalizeRegionContractValue(element.dataset.visRegion);
            if (nextRegion === currentRegion) {
              return;
            }

            element.dataset.visRegion = normalizeRegionDatasetValue(nextRegion);
            createSpeciesInfoBlockAdapter().render(element, {
              ...renderConfig,
              region: nextRegion,
              taxonId: element.dataset.visTaxonid || renderConfig.taxonId
            });
          });

          element.__tanvisControlCleanup = () => {
            controlBusCleanup?.();
          };
          element.__tanvisControlId = renderConfig.control;
        }

        if (renderConfig.taxonIdSource && !shouldPreserveTaxonIdSourceSubscription) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$2(taxonIdSourceId, (speciesId) => {
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            element.dataset.visTaxonid = speciesId;
            createSpeciesInfoBlockAdapter().render(element, {
              ...renderConfig,
              taxonId: speciesId
            });
          });
          element.__tanvisTaxonIdSourceId = taxonIdSourceId;
        }

        const status = createVisStatusReporter(element);
        const taxonIdentifier = resolveTaxonIdentifier$2(element, renderConfig);
        const content = ensureContentStructure$2(element);

        element.dataset.visRegion = normalizeRegionDatasetValue(renderConfig.region);

        if (!taxonIdentifier) {
          status.clear();
          renderSpeciesInfoText(content, [], renderConfig.region, []);
          return;
        }

        const loadId = (element.__tanvisSpeciesInfoBlockLoadId || 0) + 1;
        element.__tanvisSpeciesInfoBlockLoadId = loadId;
        element.dataset.visTaxonid = taxonIdentifier;

        Promise.all([
          fetchTaxonStats({
            apiBase: resolveApiBase(),
            taxonIdentifier,
            region: renderConfig.region
          }),
          fetchAveRecsRows({
            apiBase: resolveApiBase(),
            taxonIdentifier,
            region: renderConfig.region
          })
        ])
          .then(([stats, aveRecsRows]) => {
            if (element.__tanvisSpeciesInfoBlockLoadId !== loadId) {
              return;
            }

            renderSpeciesInfoText(content, stats, renderConfig.region, aveRecsRows);
            status.clear();
          })
          .catch((error) => {
            if (element.__tanvisSpeciesInfoBlockLoadId !== loadId) {
              return;
            }

            status.showError(normalizeErrorMessage(error, 'Failed to load taxon stats'));
          });
      }
    };
  }

  function resolveTaxonIdentifier$2(element, config) {
    const fromDataset = normalizeValue$2(element?.dataset?.visTaxonid);
    if (fromDataset) {
      return fromDataset;
    }

    return normalizeValue$2(config?.taxonId);
  }

  function normalizeValue$2(value) {
    if (typeof value !== 'string') {
      return '';
    }

    return value.trim();
  }

  function normalizeRegionDatasetValue(region) {
    if (region === undefined || region === null) {
      return '';
    }

    return String(region);
  }

  function subscribeToTaxonIdSource$2(taxonIdSourceId, onSpeciesSelected) {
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

  function clearTaxonIdSourceSubscription$2(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
    delete element.__tanvisTaxonIdSourceId;
  }

  function clearControlSubscription(element) {
    const cleanup = element?.__tanvisControlCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisControlCleanup;
    delete element.__tanvisControlId;
  }

  function getEffectiveRegion(config) {
    if (!config.control || typeof document === 'undefined') {
      return normalizeRegionContractValue(config.region);
    }

    const controlElement = document.getElementById(config.control);
    const controlRegionValue = controlElement?.dataset?.visRegion;
    const normalizedControlRegionValue = normalizeRegionContractValue(controlRegionValue);
    if (
      controlElement
      && Object.prototype.hasOwnProperty.call(controlElement.dataset, 'visRegion')
      && normalizedControlRegionValue !== undefined
      && normalizedControlRegionValue !== null
      && normalizedControlRegionValue !== ''
    ) {
      return normalizedControlRegionValue;
    }

    const latestEvent = getLatestControlEvent(config.control);
    if (latestEvent?.type === 'region-change' && latestEvent.region !== undefined && latestEvent.region !== null) {
      return normalizeRegionContractValue(latestEvent.region);
    }

    return normalizeRegionContractValue(config.region);
  }

  async function fetchTaxonStats({ apiBase, taxonIdentifier, region }) {
    const resourceUrl = resolveResourceUrl(apiBase, TAXON_STATS_RESOURCE);
    const pageUrl = new URL(resourceUrl.toString());
    pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);

    if (region) {
      pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
    }

    pageUrl.searchParams.set('include', 'taxon');
    pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT));

    const payload = await fetchJson$2(pageUrl.toString(), 'Failed to load taxon-stats');
    return getRecords(payload);
  }

  async function fetchAveRecsRows({ apiBase, taxonIdentifier, region }) {
    const currentYear = new Date().getFullYear();
    const endYear = currentYear - 1;
    const startYear = currentYear - AVE_RECS_YEAR_SPAN;

    const resourceUrl = resolveResourceUrl(apiBase, TAXON_YEAR_STATS_RESOURCE);
    const pageUrl = new URL(resourceUrl.toString());
    pageUrl.searchParams.set('taxon_identifier[eq]', taxonIdentifier);
    pageUrl.searchParams.set('year[gte]', String(startYear));
    pageUrl.searchParams.set('year[lte]', String(endYear));

    if (region) {
      pageUrl.searchParams.set('higher_geography_identifier[eq]', String(region));
    }

    pageUrl.searchParams.set('limit', String(DEFAULT_PAGE_LIMIT));

    const payload = await fetchJson$2(pageUrl.toString(), 'Failed to load taxon-year-stats');
    const yearRows = getRecords(payload);
    return summariseAveRecsByRegion(yearRows);
  }

  function summariseAveRecsByRegion(yearRows) {
    const totalsByRegion = new Map();

    (Array.isArray(yearRows) ? yearRows : []).forEach((row) => {
      const key = getRowSortKey(row);
      const totals = totalsByRegion.get(key) || { sampleRow: row, sum: 0 };
      totals.sum += Number(row?.occurrences_count) || 0;
      totalsByRegion.set(key, totals);
    });

    return Array.from(totalsByRegion.values()).map(({ sampleRow, sum }) => ({
      ...sampleRow,
      average_records_per_year: sum / AVE_RECS_YEAR_SPAN
    }));
  }

  function resolveResourceUrl(apiBase, resourceName) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${resourceName}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$2(url, defaultErrorMessage) {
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

  function getRecords(payload) {
    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
      return [payload.data];
    }

    if (payload && typeof payload === 'object') {
      return [payload];
    }

    return [];
  }

  function ensureContentStructure$2(element) {
    if (element.__tanvisSpeciesInfoBlockContent?.isConnected) {
      return element.__tanvisSpeciesInfoBlockContent;
    }

    clearElement(element);
    const doc = element?.ownerDocument || document;
    const content = doc.createElement('table');
    content.dataset.tanvisSpeciesInfoBlock = 'content';
    const body = doc.createElement('tbody');

    const gbThreatStatusValueCell = appendInfoRow(doc, body, 'GB threat status');
    const gbRarityStatusValueCell = appendInfoRow(doc, body, 'GB rarity status');
    const rarityCategoryValueCell = appendInfoRow(doc, body, 'Regional frequency');
    const occurrencesValueCell = appendInfoRow(doc, body, 'Occurrences');
    const gridSquaresValueCell = appendInfoRow(doc, body, 'Tetrads');
    const occupiedSquarePercentageValueCell = appendInfoRow(doc, body, 'Occupied square\npercentage');
    const frequencyTrendValueCell = appendInfoRow(doc, body, 'Frequency trend');
    const firstRecordValueCell = appendInfoRow(doc, body, 'First record');
    const lastRecordValueCell = appendInfoRow(doc, body, 'Last record');
    const aveRecsValueCell = appendInfoRow(doc, body, 'Recs per year\n(10 year average)');

    content.appendChild(body);
    element.appendChild(content);

    content.__tanvisSpeciesInfoBlockNodes = {
      gbThreatStatusValueCell,
      gbRarityStatusValueCell,
      rarityCategoryValueCell,
      occurrencesValueCell,
      gridSquaresValueCell,
      occupiedSquarePercentageValueCell,
      frequencyTrendValueCell,
      firstRecordValueCell,
      lastRecordValueCell,
      aveRecsValueCell
    };

    element.__tanvisSpeciesInfoBlockContent = content;
    return content;
  }

  function renderSpeciesInfoText(content, statsRows, region, aveRecsRows) {
    const nodes = content.__tanvisSpeciesInfoBlockNodes;
    const rows = Array.isArray(statsRows) ? statsRows : [];
    const sortedRows = sortStatsRowsForDisplay(rows, region);
    const firstRow = sortedRows[0] || {};

    renderCountCell(content, nodes.occurrencesValueCell, sortedRows, 'occurrences_count', region, toDisplayNumber);
    renderCountCell(content, nodes.gridSquaresValueCell, sortedRows, 'grid_square_count', region, toDisplayNumber);
    renderCountCell(
      content,
      nodes.occupiedSquarePercentageValueCell,
      sortedRows,
      'occupied_square_percentage',
      region,
      formatPercentage
    );
    renderCountCell(content, nodes.frequencyTrendValueCell, sortedRows, 'frequency_trend_state', region, formatFrequencyTrend);
    renderCountCell(content, nodes.firstRecordValueCell, sortedRows, 'first_record_date', region, toDisplayValue);
    renderCountCell(content, nodes.lastRecordValueCell, sortedRows, 'last_record_date', region, toDisplayValue);
    renderCountCell(content, nodes.aveRecsValueCell, aveRecsRows, 'average_records_per_year', region, toDisplayAverage);
    const gbThreatStatus = formatGbThreatStatus(firstRow?.taxon__gb_red_list);
    const gbRarityStatus = formatGbRarityStatus(firstRow?.taxon__gb_status);
    const rarityCategory = formatRarityCategory(firstRow?.taxon__rarity_category);

    renderItalicCell(nodes.gbThreatStatusValueCell, content, gbThreatStatus);
    renderItalicCell(nodes.gbRarityStatusValueCell, content, gbRarityStatus);
    renderItalicCell(nodes.rarityCategoryValueCell, content, rarityCategory);
  }

  function toDisplayAverage(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return '0';
    }
    return parsed.toFixed(0);
  }

  function toDisplayValue(value) {
    if (value === undefined || value === null || value === '') {
      return 'None specified';
    }
    return String(value);
  }

  function appendInfoRow(doc, body, labelText) {
    const row = doc.createElement('tr');
    const labelCell = doc.createElement('td');
    const valueCell = doc.createElement('td');

    labelCell.textContent = `${labelText}:`;
    labelCell.style.textAlign = 'right';
    labelCell.style.whiteSpace = labelText.includes('\n') ? 'pre-line' : 'nowrap';
    labelCell.style.paddingBottom = `${ROW_SPACING_PX}px`;
    labelCell.style.paddingRight = `${LABEL_VALUE_GAP_PX}px`;
    valueCell.style.paddingBottom = `${ROW_SPACING_PX}px`;

    row.appendChild(labelCell);
    row.appendChild(valueCell);
    body.appendChild(row);

    return valueCell;
  }

  function toDisplayNumber(value) {
    if (value === undefined || value === null || value === '') {
      return '0';
    }
    return String(value);
  }

  function renderCountCell(content, cell, rows, key, region, formatValue = toDisplayNumber) {
    clearElement(cell);
    const doc = content?.ownerDocument || document;

    const orderedRows = sortStatsRowsForDisplay(rows, region);
    if (orderedRows.length === 0) {
      appendCountEntry(cell, doc,     formatValue(undefined), region ? formatVcLabel(region) : formatVcLabel(undefined));
      return;
    }

    orderedRows.forEach((row, index) => {
      if (index > 0) {
        cell.appendChild(doc.createTextNode(', '));
      }

      const count = formatValue(row?.[key]);
      const vcLabel = formatVcLabel(resolveRowVcValue(row));
      appendCountEntry(cell, doc, count, region ? formatVcLabel(region) : vcLabel);
    });
  }

  function appendCountEntry(cell, doc, count, label) {
    const entry = doc.createElement('span');
    entry.style.whiteSpace = 'nowrap';

    const strong = doc.createElement('strong');
    strong.textContent = String(count);
    entry.appendChild(strong);
    entry.appendChild(doc.createTextNode(` (${label})`));
    cell.appendChild(entry);
  }

  function renderItalicCell(cell, content, value) {
    clearElement(cell);
    const doc = content?.ownerDocument || document;
    const strong = doc.createElement('strong');
    const emphasis = doc.createElement('em');
    emphasis.textContent = value;
    strong.appendChild(emphasis);
    cell.appendChild(strong);
  }

  function sortStatsRowsForDisplay(rows, region) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return [];
    }

    if (region) {
      return rows;
    }

    const preferredOrder = new Map([
      ['all', 0],
      ['vc58', 1],
      ['vc59', 2],
      ['vc60', 3]
    ]);

    return [...rows].sort((left, right) => {
      const leftKey = getRowSortKey(left);
      const rightKey = getRowSortKey(right);
      const leftOrder = preferredOrder.has(leftKey) ? preferredOrder.get(leftKey) : Number.POSITIVE_INFINITY;
      const rightOrder = preferredOrder.has(rightKey) ? preferredOrder.get(rightKey) : Number.POSITIVE_INFINITY;

      if (leftOrder !== rightOrder) {
        return leftOrder - rightOrder;
      }

      return 0;
    });
  }

  function getRowSortKey(row) {
    const vcValue = resolveRowVcValue(row);
    if (vcValue === undefined || vcValue === null || vcValue === '' || vcValue === 'null') {
      return 'all';
    }

    return `vc${String(vcValue).trim()}`.toLowerCase();
  }

  function formatVcLabel(vcValue) {
    return formatRegionLabel(vcValue === 'null' ? '' : vcValue);
  }

  function resolveRowVcValue(row) {
    if (!row || typeof row !== 'object') {
      return undefined;
    }

    if (row.geographic_region__higher_geography !== undefined) {
      return row.geographic_region__higher_geography;
    }

    if (row.geographic_region_identifier !== undefined) {
      return row.geographic_region_identifier;
    }

    if (row.higher_geography_identifier !== undefined) {
      return row.higher_geography_identifier;
    }

    return undefined;
  }

  const speciesInfoBlockAdapter = createSpeciesInfoBlockAdapter();

  function renderSpeciesInfoBlock(element, config) {
    speciesInfoBlockAdapter.render(element, config);
  }

  const TAXA_RESOURCE$1 = 'taxa';
  const DEFAULT_PLACEHOLDER_TEXT$1 = 'No taxon selected';

  function createSpeciesTaxonomyBlockAdapter() {
    return {
      name: 'species-taxonomy-block',
      render(element, config) {
        const taxonIdSourceId = config.taxonIdSource || '';
        const shouldPreserveTaxonIdSourceSubscription = Boolean(
          element.__tanvisTaxonIdSourceCleanup
          && element.__tanvisTaxonIdSourceId === taxonIdSourceId
        );

        if (!shouldPreserveTaxonIdSourceSubscription) {
          clearTaxonIdSourceSubscription$1(element);
        }

        if (config.taxonIdSource && !shouldPreserveTaxonIdSourceSubscription) {
          element.__tanvisTaxonIdSourceCleanup = subscribeToTaxonIdSource$1(taxonIdSourceId, (speciesId) => {
            if (!speciesId || speciesId === element.dataset.visTaxonid) {
              return;
            }

            element.dataset.visTaxonid = speciesId;
            createSpeciesTaxonomyBlockAdapter().render(element, {
              ...config,
              taxonId: speciesId
            });
          });
          element.__tanvisTaxonIdSourceId = taxonIdSourceId;
        }

        const status = createVisStatusReporter(element);
        const taxonIdentifier = resolveTaxonIdentifier$1(element, config);
        const content = ensureContentStructure$1(element);
        const loadId = (element.__tanvisSpeciesTaxonomyBlockLoadId || 0) + 1;
        element.__tanvisSpeciesTaxonomyBlockLoadId = loadId;

        if (!taxonIdentifier) {
          status.clear();
          content.textContent = DEFAULT_PLACEHOLDER_TEXT$1;
          return;
        }

        element.dataset.visTaxonid = taxonIdentifier;

        fetchTaxonomy({
          apiBase: resolveApiBase(),
          taxonIdentifier,
          preferCommon: config.preferCommon === true,
          includeRank: config.includeRank === true
        })
          .then((taxonomy) => {
            if (element.__tanvisSpeciesTaxonomyBlockLoadId !== loadId) {
              return;
            }

            content.textContent = taxonomy || 'No taxonomy available.';
            status.clear();
          })
          .catch((error) => {
            if (element.__tanvisSpeciesTaxonomyBlockLoadId !== loadId) {
              return;
            }

            status.showError(normalizeErrorMessage(error, 'Failed to load taxon taxonomy'));
          });
      }
    };
  }

  function resolveTaxonIdentifier$1(element, config) {
    const fromDataset = normalizeValue$1(element?.dataset?.visTaxonid);
    if (fromDataset) {
      return fromDataset;
    }

    return normalizeValue$1(config?.taxonId);
  }

  function normalizeValue$1(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function subscribeToTaxonIdSource$1(taxonIdSourceId, onSpeciesSelected) {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const taxonIdSourceElement = document.getElementById(taxonIdSourceId);
    if (!taxonIdSourceElement) {
      return undefined;
    }

    const onTaxonIdentified = (event) => {
      const speciesId = event?.detail?.speciesId;
      if (typeof speciesId === 'string' && speciesId.trim()) {
        onSpeciesSelected(speciesId.trim());
      }
    };

    taxonIdSourceElement.addEventListener('taxon-identified', onTaxonIdentified);
    return () => {
      taxonIdSourceElement.removeEventListener('taxon-identified', onTaxonIdentified);
    };
  }

  function clearTaxonIdSourceSubscription$1(element) {
    const cleanup = element?.__tanvisTaxonIdSourceCleanup;
    if (typeof cleanup === 'function') {
      cleanup();
    }

    delete element.__tanvisTaxonIdSourceCleanup;
    delete element.__tanvisTaxonIdSourceId;
  }

  async function fetchTaxonomy({ apiBase, taxonIdentifier, preferCommon, includeRank }) {
    const visited = new Set();
    const names = [];
    let currentIdentifier = taxonIdentifier;

    while (currentIdentifier && !visited.has(currentIdentifier)) {
      visited.add(currentIdentifier);
      const taxon = await fetchTaxon({ apiBase, taxonIdentifier: currentIdentifier, includeRank });
      const scientificName = normalizeValue$1(taxon?.scientific_name);
      const vernacularName = normalizeValue$1(taxon?.vernacular_name);
      const rank = normalizeValue$1(taxon?.taxon_rank__rank);
      if (scientificName === 'Animalia' || vernacularName === 'Animalia') {
        break;
      }

      const name = preferCommon
        ? vernacularName || scientificName
        : scientificName || vernacularName;
      if (name) {
        names.push(includeRank && rank ? `${name} (${rank})` : name);
      }
      currentIdentifier = normalizeValue$1(taxon?.parent_taxon__taxon_identifier);
    }

    return names.reverse().join('>');
  }

  async function fetchTaxon({ apiBase, taxonIdentifier, includeRank }) {
    const taxonUrl = resolveTaxonUrl(apiBase, taxonIdentifier);
    taxonUrl.searchParams.set(
      'include',
      includeRank ? 'parent-taxon,taxon-rank' : 'parent-taxon'
    );
    const payload = await fetchJson$1(taxonUrl.toString(), 'Failed to load taxon taxonomy');
    return getTaxonRecord$1(payload);
  }

  function resolveTaxonUrl(apiBase, taxonIdentifier) {
    const baseUrl = new URL(apiBase, window.location.origin);
    const pathname = baseUrl.pathname.endsWith('/') ? baseUrl.pathname : `${baseUrl.pathname}/`;
    baseUrl.pathname = `${pathname}${TAXA_RESOURCE$1}/${encodeURIComponent(taxonIdentifier)}`;
    baseUrl.search = '';
    baseUrl.hash = '';
    return baseUrl;
  }

  async function fetchJson$1(url, defaultErrorMessage) {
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

  function getTaxonRecord$1(payload) {
    if (payload && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data[0] || {};
    }

    if (Array.isArray(payload)) {
      return payload[0] || {};
    }

    return payload && typeof payload === 'object' ? payload : {};
  }

  function ensureContentStructure$1(element) {
    if (element.__tanvisSpeciesTaxonomyBlockContent?.isConnected) {
      return element.__tanvisSpeciesTaxonomyBlockContent;
    }

    clearElement(element);

    const doc = element?.ownerDocument || document;
    const content = doc.createElement('span');
    content.dataset.tanvisSpeciesTaxonomyBlock = 'content';
    element.appendChild(content);

    element.__tanvisSpeciesTaxonomyBlockContent = content;
    return content;
  }

  const speciesTaxonomyBlockAdapter = createSpeciesTaxonomyBlockAdapter();

  function renderSpeciesTaxonomyBlock(element, config) {
    speciesTaxonomyBlockAdapter.render(element, config);
  }

  const TAXA_RESOURCE = 'taxa';
  const DEFAULT_PLACEHOLDER_TEXT = 'No species image available.';
  const SLIDESHOW_CROSSFADE_DURATION = 350;

  function createSpeciesImageAdapter() {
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

  const speciesImageAdapter = createSpeciesImageAdapter();

  function renderSpeciesImage(element, config) {
    speciesImageAdapter.render(element, config);
  }

  // Adapter for the help-block visualisation, which documents the data
  // attributes supported by every known Tanvis visualisation type.

  function createHelpBlockAdapter() {
    return {
      name: 'help-block',
      render(element, config) {
        ensureSharedStyles();
        clearElement(element);

        getKnownVisTypes().forEach((visType) => {
          element.appendChild(createVisTypeSection(visType));
        });
      }
    };
  }

  function createVisTypeSection(visType) {
    const { panel, body } = createControlsPanel({
      symbol: 'ℹ',
      label: visType,
      ariaLabel: `Toggle help for ${visType}`,
      expanded: false
    });

    panel.classList.add('tanvis-help-block-section');

    const { rules } = getVisAttributeSchema(visType);

    let exampleHtml = `<div class="tanvis" data-vis-type="${visType}"`;
    rules
      .filter((rule) => rule.key !== 'type')
      .forEach((rule) => {
          exampleHtml = `${exampleHtml} ${getDataAttributeName(rule)}="${rule.defaultValue ?? rule.exampleValue ?? ''}"`;
        });
    exampleHtml = `${exampleHtml}></div>`;

    const exampleButton = document.createElement('button');
    exampleButton.type = 'button';
    exampleButton.className = 'tanvis-help-block-example-button';
    exampleButton.textContent = 'Example';
      exampleButton.addEventListener('click', () => {
          // Raise a custom even with the example HTML as the detail
          console.log('Dispatching tanvis-example event');
          const event = new CustomEvent('tanvis-example', { detail: exampleHtml });
          document.dispatchEvent(event);
      });
    body.appendChild(exampleButton);

    let exampleShortcode = `[tanvis type="${visType}"`;
    rules
      .filter((rule) => rule.key !== 'type')
      .forEach((rule) => {
        const name = getDataAttributeName(rule).replace(/^data-vis-/, '');
        exampleShortcode = `${exampleShortcode} ${name}="${rule.defaultValue ?? rule.exampleValue ?? ''}"`;
      });
    exampleShortcode = `${exampleShortcode}]`;

    const shortcodeButton = document.createElement('button');
    shortcodeButton.type = 'button';
    shortcodeButton.className = 'tanvis-help-block-example-button';
    shortcodeButton.textContent = 'WP shortcode';
    shortcodeButton.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('tanvis-shortcode-example', { detail: exampleShortcode }));
    });
    body.appendChild(shortcodeButton);


    const description = getVisTypeDescription(visType);
    if (description) {
      const descriptionElement = document.createElement('div');
      descriptionElement.className = 'tanvis-help-block-description';
      descriptionElement.textContent = description;
      body.appendChild(descriptionElement);
    }

    rules
      .filter((rule) => rule.key !== 'type')
      .forEach((rule) => {
        body.appendChild(createRuleEntry(rule));
      });

    return panel;
  }

  function createRuleEntry(rule) {
    const entry = document.createElement('div');
    entry.className = 'tanvis-help-block-attribute';

    const name = document.createElement('div');
    name.className = 'tanvis-help-block-attribute-name';
    name.textContent = getDataAttributeName(rule);
    entry.appendChild(name);

    const info = document.createElement('div');
    info.className = 'tanvis-help-block-attribute-info';
    info.textContent = rule.info;
    entry.appendChild(info);

    if (rule.allowedValues) {
      const allowedValues = document.createElement('div');
      allowedValues.className = 'tanvis-help-block-attribute-allowed-values';
      allowedValues.textContent = `Allowed values: ${rule.allowedValues.join(', ')}`;
      entry.appendChild(allowedValues);
    }

    if (rule.defaultValue !== undefined && rule.defaultValue !== '') {
      const defaultValue = document.createElement('div');
      defaultValue.className = 'tanvis-help-block-attribute-default-value';
      defaultValue.textContent = `Default value: ${rule.defaultValue}`;
      entry.appendChild(defaultValue);
    }

    return entry;
  }

  const helpBlockAdapter = createHelpBlockAdapter();

  function renderHelpBlock(element, config) {
    helpBlockAdapter.render(element, config);
  }

  // Update this constant to change the fixed text shown by the general-info-block visualisation.
  const GENERAL_INFO_TEXT = `These visualisations use live publicly available 
    data obtained from BRC's iRecord and NBN Trust's NBN Atlas. 
    Collation and pre-processed of the data is achieved by TanHub 
    (designed by John Van Breda). TanVis tools use the data to generate 
    the visualisations (designed by Rich Burkmar). The coding for both 
    TanHub and TanVis are opensource and available from GitHub. `;

  function createGeneralInfoBlockAdapter() {
    return {
      name: 'general-info-block',
      render(element) {
        clearElement(element);

        const content = element.ownerDocument.createElement('div');
        content.dataset.tanvisGeneralInfoBlock = 'content';
        content.textContent = GENERAL_INFO_TEXT;
        element.appendChild(content);
      }
    };
  }

  const generalInfoBlockAdapter = createGeneralInfoBlockAdapter();

  function renderGeneralInfoBlock(element, config) {
    generalInfoBlockAdapter.render(element, config);
  }

  // Makes initialization idempotent so calling init() repeatedly 
  // does not keep re-registering the same renderers.


  let defaultsRegistered = false;

  function registerDefaults() {
    if (defaultsRegistered) {
      return;
    }

    registerRenderer('control-block', renderControlBlock);
    registerRenderer('species-identifier', renderSpeciesIdentifier);
    registerRenderer('data-providers', renderDataProviders);
    registerRenderer('new-species-table', renderNewSpeciesTable);
    registerRenderer('increasing-species-table', renderIncreasingSpeciesTable);
    registerRenderer('species-absent-table', renderSpeciesAbsentTable);
    registerRenderer('taxonomy-checklist-table', renderTaxonomyChecklistTable);
    registerRenderer('records-table', renderRecordsTable);
    registerRenderer('species-map', renderSpeciesMap);
    registerRenderer('grid-stats-map', renderGridStatsMap);
    registerRenderer('temporal-year-chart', renderTemporalYearChart);
    registerRenderer('temporal-phenology-chart', renderTemporalPhenologyChart);
    registerRenderer('species-name-block', renderSpeciesNameBlock);
    registerRenderer('species-remarks-block', renderSpeciesRemarksBlock);
    registerRenderer('species-info-block', renderSpeciesInfoBlock);
    registerRenderer('species-taxonomy-block', renderSpeciesTaxonomyBlock);
    registerRenderer('species-image', renderSpeciesImage);
    registerRenderer('help-block', renderHelpBlock);
    registerRenderer('general-info-block', renderGeneralInfoBlock);
    defaultsRegistered = true;
  }

  function init() {
    registerDefaults();

    const elements = scan(document, '.tanvis');

    return elements.map((element) => render(element));
  }

  const version = '1.4.1';

  if (typeof window !== 'undefined') {
    window.Tanvis = window.Tanvis || {};
    window.Tanvis.config = window.Tanvis.config || {};
    window.Tanvis.init = init;
    window.Tanvis.version = version;
  }

  exports.init = init;
  exports.version = version;

})(this.Tanvis = this.Tanvis || {});
//# sourceMappingURL=tanvis.iife.js.map
