export function clearElement(element) {
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

export function setTextWithEmphasis(element, segments) {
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
