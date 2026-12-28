(() => {
  const sanitizeHtml = html => globalThis.CenterEduHtml.sanitize(html);
  const id = location.pathname.split('/').filter(Boolean).at(-1);
  const form = document.getElementById('registration-form');
  const state = document.getElementById('form-state');
  const message = document.getElementById('form-message');
  const title = document.getElementById('form-title');
  const description = document.getElementById('form-description');
  const content = document.getElementById('form-content');
  const centerBrandName = document.getElementById('center-brand-name');
  const centerBrandLogo = document.getElementById('center-brand-logo');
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
    const centerBrand = data.center_brand || {};
    centerBrandName.textContent = centerBrand.name || data.center_name || 'Center EDU';
    const logoData = typeof centerBrand.logo_data === 'string' &&
      /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(centerBrand.logo_data)
      ? centerBrand.logo_data
      : '';
    if (logoData) {
      centerBrandLogo.src = logoData;
      centerBrandLogo.hidden = false;
    } else {
      centerBrandLogo.removeAttribute('src');
      centerBrandLogo.hidden = true;
    }
    if (data.center_name) {
      const center = document.getElementById('center-name');
      center.textContent = `Chi nhánh: ${data.center_name}`;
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
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = '<span class="registration-submit-spinner" aria-hidden="true"></span><span>Đang gửi…</span>';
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
    finally { button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = 'Gửi'; }
  });
})();
