const workspace = document.querySelector('[data-run][data-screen]');
if (workspace) {
  const key = 'ai899-scroll-' + workspace.dataset.run;
  try {
    const positions = JSON.parse(sessionStorage.getItem(key) ?? '{}');
    const previous = positions[workspace.dataset.screen];
    if (Number.isFinite(previous)) window.scrollTo(0, previous);
    document.addEventListener('submit', () => {
      positions[workspace.dataset.screen] = window.scrollY;
      try { sessionStorage.setItem(key, JSON.stringify(positions)); } catch {}
    });
  } catch {}
}


document.addEventListener('change', event => {
  if (event.target.matches('select[name="recipient"], input[name="permission"]')) {
    document.querySelector('[data-work-feedback]')?.remove();
  }
});
