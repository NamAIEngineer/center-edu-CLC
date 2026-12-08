(() => {
  const ALLOWED_TAGS = new Set(['B','STRONG','I','EM','U','S','STRIKE','SUB','SUP','UL','OL','LI','BR','HR','P','DIV','SPAN','A','H1','H2','H3','H4','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD','IMG']);
  const ALLOWED_ATTRS = { A: new Set(['href']) };
  const MAX_INLINE_IMAGE_BYTES = 256 * 1024;
  const isSafeUrl = value => {
    const stripped = String(value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
    return !schemeMatch || ['http', 'https'].includes(schemeMatch[1].toLowerCase());
  };
  const safeInlineImage = value => {
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(String(value || ''));
    if (!match || match[2].length > 4 * Math.ceil(MAX_INLINE_IMAGE_BYTES / 3)) return null;
    let binary;
    try { binary = atob(match[2]); } catch { return null; }
    if (!binary.length || binary.length > MAX_INLINE_IMAGE_BYTES) return null;
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const imageType = match[1].toLowerCase();
    const valid = imageType === 'png'
      ? bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((value, index) => bytes[index] === value)
      : imageType === 'jpeg'
        ? bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    return valid ? `data:image/${imageType};base64,${match[2]}` : null;
  };
  const sanitize = (html, options = {}) => {
    const allowInlineImages = options?.allowInlineImages === true;
    const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const walk = node => {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.tagName === 'IMG') {
            const src = allowInlineImages ? safeInlineImage(child.getAttribute('src')) : null;
            if (!src) { child.remove(); return; }
            const image = document.createElement('img');
            image.src = src;
            image.alt = String(child.getAttribute('alt') || '').replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 200);
            image.loading = 'lazy';
            image.referrerPolicy = 'no-referrer';
            child.replaceWith(image);
            return;
          }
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
  const toText = (html, options = {}) => {
    const parsed = new DOMParser().parseFromString(sanitize(html, options), 'text/html');
    if (options?.allowInlineImages === true) {
      parsed.body.querySelectorAll('img').forEach(image => image.replaceWith(document.createTextNode(image.alt || '')));
    }
    return parsed.body.textContent || '';
  };
  globalThis.CenterEduHtml = Object.freeze({ sanitize, toText });
})();
