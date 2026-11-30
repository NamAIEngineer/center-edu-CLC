(() => {
  const ALLOWED_TAGS = new Set(['B','STRONG','I','EM','U','UL','OL','LI','BR','P','DIV','SPAN','A','H1','H2','H3','H4']);
  const ALLOWED_ATTRS = { A: new Set(['href', 'target', 'rel']) };
  const isSafeUrl = (value) => {
    const stripped = String(value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(stripped);
    if (!schemeMatch) return true;
    const scheme = schemeMatch[1].toLowerCase();
    return scheme === 'http' || scheme === 'https';
  };
  const sanitizeHtml = (html) => {
    const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const walk = (node) => {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (!ALLOWED_TAGS.has(child.tagName)) {
            // Sanitize the disallowed element's subtree before unwrapping it,
            // so a nested unsafe element (e.g. <foo><img onerror=...></foo>)
            // is filtered instead of being exposed unchecked once promoted.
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
        } else if (child.nodeType !== Node.TEXT_NODE) {
          child.remove();
        }
      });
    };
    walk(parsed.body);
    return parsed.body.innerHTML;
  };
  const id = location.pathname.split('/').filter(Boolean).at(-1);
  const form = document.getElementById('registration-form');
  const state = document.getElementById('form-state');
  const message = document.getElementById('form-message');
  const title = document.getElementById('form-title');
  const description = document.getElementById('form-description');
  const content = document.getElementById('form-content');
  const endpoint = `/api/public/registration-forms/${encodeURIComponent(id)}`;
  const request = async (url, options) => {
    const response = await fetch(url, options);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload?.error?.message || payload?.message || 'Không thể xử lý yêu cầu');
    return payload.data;
  };
  request(endpoint).then(data => {
    title.textContent = data.title;
    document.title = data.title;
    description.textContent = data.description;
    content.innerHTML = sanitizeHtml(data.content);
    if (data.center_name) {
      const center = document.getElementById('center-name');
      center.textContent = `Trung tâm: ${data.center_name}`;
      center.hidden = false;
    }
    if (data.image) {
      const image = document.getElementById('form-image');
      image.src = data.image;
      image.hidden = false;
    }
    const select = form.elements.course_id;
    data.courses.forEach(course => {
      const option = document.createElement('option');
      option.value = course.id;
      option.textContent = course.name;
      select.append(option);
    });
    state.textContent = !data.active ? 'Form đăng ký đã đóng.' : data.full ? 'Form đăng ký đã đủ số lượng.' : data.closed_reason || (!data.courses.length ? 'Hiện chưa có khóa học để đăng ký.' : '');
    if (data.active && !data.full && !data.closed_reason && data.courses.length) form.hidden = false;
  }).catch(error => { state.textContent = error.message; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    const fields = new FormData(form);
    button.disabled = true;
    button.textContent = 'Đang gửi…';
    message.textContent = '';
    try {
      await request(`${endpoint}/submissions`, {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      form.reset();
      form.hidden = true;
      message.className = 'success';
      state.textContent = 'Đăng ký thành công. Trung tâm sẽ liên hệ với bạn.';
    } catch (error) { message.className = ''; message.textContent = error.message; }
    finally { button.disabled = false; button.textContent = 'Gửi'; }
  });
})();
