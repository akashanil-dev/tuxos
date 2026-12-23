const KEEP = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'H1', 'H2', 'UL', 'OL', 'LI']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'TEMPLATE', 'SVG', 'MATH']);

/** Rebuild a document from plain formatting tags only: no attributes, scripts, links or images survive. */
export function cleanHtml(html: string): string {
  const source = new DOMParser().parseFromString(html, 'text/html').body;
  const copy = (from: Node, to: Node) => {
    for (const node of from.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) to.appendChild(document.createTextNode(node.textContent ?? ''));
      else if (node instanceof Element || node.nodeType === Node.ELEMENT_NODE) {
        const tag = (node as Element).tagName.toUpperCase();
        if (DROP.has(tag)) continue;
        if (!KEEP.has(tag)) { copy(node, to); continue; }
        copy(node, to.appendChild(document.createElement(tag)));
      }
    }
  };
  const result = document.createElement('div');
  copy(source, result);
  return result.innerHTML;
}
