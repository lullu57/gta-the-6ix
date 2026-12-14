export function setupCities(syncMedia, destinations = new Map()) {
  const dialog = document.querySelector('#city-waitlist');
  const postcard = dialog.querySelector('.city-postcard');
  const form = dialog.querySelector('form');
  const { destination, city, email, consent, website } = form.elements;
  const error = form.querySelector('.city-error');
  const button = form.querySelector('.btn');
  const success = dialog.querySelector('.city-success');
  let pending;

  function showCity() {
    const custom = destination.value === 'other';
    city.disabled = !custom;
    city.parentElement.hidden = !custom;
    postcard.dataset.city = destination.value;
    postcard.querySelector('span').textContent = custom ? 'Your city' : destination.value;
  }

  form.querySelector('fieldset').addEventListener('change', () => {
    showCity();
    if (!city.disabled) city.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      postcard.querySelector('.city-art').animate(
        [{ opacity: .6, transform: 'scale(1.04)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 360, easing: 'ease-out' },
      );
    }
  });

  function clearError() {
    error.textContent = '';
    const invalid = form.querySelector('[aria-invalid]');
    invalid?.removeAttribute('aria-invalid');
    invalid?.removeAttribute('aria-describedby');
  }

  function fail(message, field) {
    error.textContent = message;
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', error.id);
      field.focus();
    }
    const target = field ? error : button;
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  function busy(request) {
    pending = request;
    for (const control of form.elements) control.disabled = Boolean(request);
    city.disabled = Boolean(request) || destination.value !== 'other';
    button.querySelector('span').textContent = request ? 'Joining…' : 'Join the waitlist';
  }

  form.addEventListener('input', clearError);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending) return;
    clearError();
    const custom = destination.value === 'other';
    const name = custom ? city.value.trim() : destination.value;
    const invalidCity = () => fail('Enter a city name, like Lisbon, Portugal.', city);
    const invalidEmail = () => fail('Enter a valid email address, like you@example.com.', email);
    const invalidConsent = () => fail('Check the box to get launch updates for this city.', consent);
    if (!name) return invalidCity();
    if (!email.validity.valid) return invalidEmail();
    if (!consent.checked) return invalidConsent();

    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 12000);
    const retry = 'We couldn’t confirm your signup. Please try again.';
    busy(request);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city: name, email: email.value.trim(), consent: consent.checked, website: website.value }),
        signal: request.signal,
        redirect: 'error',
        credentials: 'omit',
      });
      const field = response.status === 400 ? (await response.json()).field : null;
      if (pending !== request) return;
      busy(null);
      if (field === 'city' && custom) return invalidCity();
      if (field === 'email') return invalidEmail();
      if (field === 'consent') return invalidConsent();
      if (response.status === 429) return fail('Too many requests. Wait a minute and try again.');
      if (response.status !== 204) return fail(retry);

      form.hidden = true;
      success.hidden = false;
      success.querySelector('p').textContent = custom
        ? 'We’ve saved your request for ' + name + '. We’ll email you if it launches.'
        : 'We’ll email you when ' + name + ' is ready to play.';
      dialog.scrollTop = 0;
      success.querySelector('h2').focus({ preventScroll: true });
    } catch {
      if (pending !== request) return;
      busy(null);
      fail(retry);
    } finally {
      clearTimeout(timer);
    }
  });

  function reset() {
    pending?.abort();
    form.reset();
    busy(null);
    clearError();
    showCity();
    success.hidden = true;
    success.querySelector('p').textContent = '';
    form.hidden = false;
  }

  success.querySelector('.btn').addEventListener('click', () => dialog.close());
  success.querySelector('.city-again').addEventListener('click', () => {
    const address = email.value;
    reset();
    email.value = address;
    form.querySelector(':checked').focus();
  });

  dialog.addEventListener('close', () => {
    reset();
    if (location.hash === '#cities' || destinations.has(location.hash)) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  });
  function followLink() {
    const selected = destinations.get(location.hash);
    if (location.hash !== '#cities' && !selected) {
      if (dialog.open) dialog.close();
      return;
    }
    if (!dialog.open) {
      if (selected) destination.value = selected;
      showCity();
      dialog.showModal();
      dialog.scrollTop = 0;
      syncMedia();
    }
  }
  window.addEventListener('hashchange', followLink);
  followLink();
}
