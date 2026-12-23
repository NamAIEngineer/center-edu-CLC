export function setActionPending(container, button, label = 'Đang lưu…') {
  const previousHtml = button.innerHTML;
  const previousBusy = button.getAttribute('aria-busy');
  const containerBusy = container.getAttribute('aria-busy');
  const previousLocalFeedback = container.getAttribute('data-local-request-feedback');
  const hadLoadingClass = button.classList.contains('is-loading');
  const controls = [...new Set([
    ...container.querySelectorAll('button, input, select, textarea'),
    button,
  ])].map(control => ({ control, disabled: control.disabled }));
  let restored = false;

  controls.forEach(({ control }) => { control.disabled = true; });
  button.classList.add('is-loading');
  button.setAttribute('aria-busy', 'true');
  container.setAttribute('aria-busy', 'true');
  container.setAttribute('data-local-request-feedback', 'true');
  const spinner = document.createElement('span');
  spinner.className = 'button-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  button.replaceChildren(spinner, document.createTextNode(label));

  return () => {
    if (restored) return;
    restored = true;
    controls.forEach(({ control, disabled }) => { control.disabled = disabled; });
    if (!hadLoadingClass) button.classList.remove('is-loading');
    if (previousBusy === null) button.removeAttribute('aria-busy');
    else button.setAttribute('aria-busy', previousBusy);
    if (containerBusy === null) container.removeAttribute('aria-busy');
    else container.setAttribute('aria-busy', containerBusy);
    if (previousLocalFeedback === null) container.removeAttribute('data-local-request-feedback');
    else container.setAttribute('data-local-request-feedback', previousLocalFeedback);
    button.innerHTML = previousHtml;
  };
}
