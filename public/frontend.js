// Connect the reference sidebar to the existing Hassan GIS functions.
(() => {
  const byId = id => document.getElementById(id);
  const nav = byId('ID_Menu_Toggle_Nav');
  const toggle = byId('ID_Menu_Toggle_span');
  const panel = byId('mapPanel');
  const logo = byId('ID_site-logo');
  const menu = byId('Zone_Combo_Div');
  const link = byId('zone');
  const select = byId('zoneSelect');
  const status = byId('map-status');
  let busy = false;
  function positionMenu() {
    menu.style.left = nav.offsetWidth + 'px';
    menu.style.top = Math.max(8, link.getBoundingClientRect().top - panel.getBoundingClientRect().top) + 'px';
  }
  function closeMenu() {
    menu.classList.remove('open'); menu.style.left = '-240px';
    link.setAttribute('aria-expanded','false');
  }
  toggle.addEventListener('click', () => {
    const expanded = nav.classList.toggle('close') === false;
    panel.classList.toggle('menu-expanded', expanded);
    logo.classList.toggle('move', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    closeMenu();
  });
  link.setAttribute('aria-expanded','false');
  link.addEventListener('click', e => {
    e.preventDefault();
    if (menu.classList.contains('open')) closeMenu();
    else { menu.classList.add('open'); positionMenu(); link.setAttribute('aria-expanded','true'); select.focus(); }
  });
  document.addEventListener('click', e => { if (!menu.contains(e.target) && !link.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape') closeMenu(); });
  async function run(action) {
    if (busy || byId('send-button').disabled) return;
    busy = true; byId('send-button').disabled = true; select.disabled = true;
    status.hidden = true;
    try { await action(); }
    catch (err) { status.textContent = err.message || 'Map operation failed'; status.hidden = false; }
    finally { busy = false; byId('send-button').disabled = false; select.disabled = false; }
  }
  select.addEventListener('change', () => {
    const id = Number(select.value); if (!id) return;
    closeMenu(); run(async () => { await window.showLayer(id); select.value = ''; });
  });
  byId('Clear_Map_Div_Button').addEventListener('click', e => { e.preventDefault(); closeMenu(); run(() => window.clearMapSelection()); });
  byId('Refresh_Div_Button').addEventListener('click', e => { e.preventDefault(); closeMenu(); run(() => window.resetMap()); });
  mapReady.catch(() => { status.textContent = 'Map could not initialize. Check your internet connection and ArcGIS service.'; status.hidden = false; });
})();
