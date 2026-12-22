(() => {
  'use strict';

  // Only the main number is swapped for a Google forwarding number; Helpline 2 stays direct.
  // Match only this business number, not digits embedded in other numbers or IDs.
  const businessNumber = /(^|[^\w+])(?:\+?91[\s.-]*)?93074[\s.-]*05362(?![\w])/g;
  const excluded = 'script, style, noscript, template, textarea, input, select, option, [contenteditable]:not([contenteditable="false"])';
  const textReplacements = new WeakMap();
  const linkReplacements = new WeakMap();
  let forwardingNumber;
  let ready = false;
  let restores = 0;

  // Helpline 2 must always show and dial its own number. Undo any other tag's
  // replacement (capped, so two scripts can never fight forever).
  function restoreDirectNumbers() {
    document.querySelectorAll('a[data-direct-number]').forEach((link) => {
      const number = link.dataset.directNumber;
      const href = 'tel:+' + number.replace(/\D/g, '');
      const label = link.querySelector(':scope > span:first-child');
      const text = (label ? label.textContent + ' ' : '') + number;
      if (link.getAttribute('href') === href && link.textContent === text) return;
      if (restores >= 50) return;
      restores += 1;
      link.setAttribute('href', href);
      link.replaceChildren(...(label ? [label, ' ' + number] : [number]));
    });
  }

  // Indian toll-free numbers are dialled as 1800...; "+1800" would call the US.
  function fixTollFree(number) {
    return number.replace(/^\+(?=1[\s.-]*800)/, '');
  }

  function updateText(node) {
    if (!node.parentElement || node.parentElement.closest(excluded)) return;
    const previous = textReplacements.get(node);
    const original = previous && node.data === previous.replacement ? previous.original : node.data;
    const replacement = original.replace(businessNumber, (_, prefix) => prefix + forwardingNumber.formatted);
    if (replacement !== node.data) {
      textReplacements.set(node, { original, replacement });
      node.data = replacement;
    }
  }

  function updateLink(link) {
    if (link.closest(excluded)) return;
    const href = link.getAttribute('href') || '';
    if (!/^tel:/i.test(href)) return;
    const number = href.slice(4).replace(/[\s().-]/g, '');
    const isBusinessNumber = /^(?:\+?91)?9307405362$/.test(number);
    // Also update links we previously replaced if Google supplies a newer number.
    if (isBusinessNumber || linkReplacements.get(link) === href) {
      const replacement = 'tel:' + forwardingNumber.mobile;
      linkReplacements.set(link, replacement);
      if (href !== replacement) link.setAttribute('href', replacement);
    }
  }

  function updateSubtree(root) {
    if (!document.body.contains(root)) return;
    if (root.nodeType === Node.TEXT_NODE) {
      updateText(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded)) return;
    if (root.matches('a[href]')) updateLink(root);
    root.querySelectorAll('a[href]').forEach(updateLink);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) updateText(walker.currentNode);
  }

  const observer = new MutationObserver((records) => {
    // Disconnect during our own writes to avoid observer feedback loops.
    observer.disconnect();
    try {
      restoreDirectNumbers();
      if (!forwardingNumber) return;
      for (const record of records) {
        if (record.type === 'childList') {
          record.addedNodes.forEach(updateSubtree);
        } else {
          updateSubtree(record.target);
        }
      }
    } finally {
      observe();
    }
  });

  function observe() {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href', 'contenteditable']
    });
  }

  function applyForwardingNumber() {
    if (!ready || !forwardingNumber) return;
    observer.disconnect();
    try {
      restoreDirectNumbers();
      updateSubtree(document.body);
    } finally {
      observe();
    }
  }

  function onReady() {
    ready = true;
    restoreDirectNumbers();
    observe();
    applyForwardingNumber();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady, { once: true });
  } else {
    onReady();
  }

  window.gtag('config', 'AW-17620893677/5EnVCMz28ascEO3_pdJB', {
    phone_conversion_number: '+91 93074 05362',
    phone_conversion_callback(formattedNumber, mobileNumber) {
      // Ignore incomplete/invalid responses and keep the working business number.
      if (typeof formattedNumber !== 'string' || typeof mobileNumber !== 'string') return;
      const formatted = fixTollFree(formattedNumber.trim());
      const mobile = fixTollFree(mobileNumber.trim());
      if (!/^\+?[\d\s().-]+$/.test(formatted) || !/^\+?\d{6,15}$/.test(mobile)) return;
      if (!/^\d{6,15}$/.test(formatted.replace(/\D/g, ''))) return;
      forwardingNumber = { formatted, mobile };
      applyForwardingNumber();
    }
  });
})();
