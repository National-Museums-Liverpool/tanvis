export function formatGbThreatStatus(value) {
  if (value === undefined || value === null || value === '') {
    return 'None specified';
  }
  return translateStatusCode(String(value));
}

export function formatGbRarityStatus(value) {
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

export function formatRarityCategory(value) {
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

export function formatPercentage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return '0.0%';
  }
  return `${parsed.toFixed(1)}%`;
}

export function formatFrequencyTrend(value) {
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
