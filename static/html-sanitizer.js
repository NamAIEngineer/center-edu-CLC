(() => {
  const ALLOWED_TAGS = new Set(['B','STRONG','I','EM','U','S','STRIKE','SUB','SUP','UL','OL','LI','BR','HR','P','DIV','SPAN','A','H1','H2','H3','H4','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD']);
  const ALLOWED_ATTRS = { A: new Set(['href']) };
  const isSafeUrl = value => {
    const stripped = String(value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
    return !schemeMatch || ['http', 'https'].includes(schemeMatch[1].toLowerCase());
  };
  const sanitize = html => {
    const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const walk = node => {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (!ALLOWED_TAGS.has(child.tagName)) {
            const dropContents = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'SVG', 'MATH', 'TEMPLATE'].includes(child.tagName);
            if (dropContents) { child.remove(); return; }
            walk(child);
            while (child.firstChild) child.parentNode.insertBefore(child.firstChild, child);
            child.remove();
            return;
          }
          [...child.attributes].forEach(attr => {
            const allowed = ALLOWED_ATTRS[child.tagName];
            if (!allowed || !allowed.has(attr.name)) { child.removeAttribute(attr.name); return; }
            if (attr.name === 'href' && !isSafeUrl(attr.value)) child.removeAttribute(attr.name);
          });
          if (child.tagName === 'A') child.setAttribute('rel', 'noopener noreferrer');
          walk(child);
        } else if (child.nodeType !== Node.TEXT_NODE) child.remove();
      });
    };
    walk(parsed.body);
    return parsed.body.innerHTML;
  };
  const toText = html => {
    const parsed = new DOMParser().parseFromString(sanitize(html), 'text/html');
    return parsed.body.textContent || '';
  };
  globalThis.CenterEduHtml = Object.freeze({ sanitize, toText });
})();
