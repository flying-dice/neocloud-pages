import { observeWorkspaceBreakpointFocus } from './uikit.js';

const byId = id => document.getElementById(id);
const test = name => document.querySelector(`[data-testid="${name}"]`);
const root = byId('pages');
const editor = byId('editor');
const confirmation = byId('confirmation');
const search = byId('site-search');
const fields = Object.fromEntries(['name', 'folder', 'port'].map(name => [name, byId(`field-${name}`)]));
const wide = matchMedia('(min-width: 900px)');
const sideBySide = matchMedia('(min-width: 700px)');
const apiURL = new URL('./api/', location.href);
const onNode = location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.hostname === '[::1]';

const state = {
  provider: '', sites: [], selected: null, query: '', loaded: false,
  busy: false, problem: '', loadFailure: false, action: null,
};
let editorInvoker;
let confirmationInvoker;

const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const glyph = (image, className = '') =>
  `<ui-image-view image="${image}" class="${className}" aria-hidden="true"></ui-image-view>`;

function addresses(site) {
  const hosts = site.hostnames?.map(hostname => String(hostname)) ?? [];
  return [...hosts.filter(host => /^(?:[a-z\d-]+\.)*[a-z\d-]+$/i.test(host)),
    ...(site.port ? [`127.0.0.1:${site.port}`] : [])];
}

function siteStatus(site) {
  if (site.enabled === false) return 'Not served';
  if (site.problem) return site.problem;
  if (state.problem) return 'Last known status';
  return site.served ? addresses(site)[0] ?? 'Serving' : 'Not served yet';
}

function siteState(site) {
  return site.enabled === false ? 'Off' : 'On';
}

function visibleSites() {
  const query = state.query.trim().toLocaleLowerCase();
  return state.sites.filter(site => [site.name, site.folder, ...addresses(site)]
    .some(value => value.toLocaleLowerCase().includes(query)));
}

function showRows() {
  const sites = visibleSites();
  byId('site-count').textContent = `${sites.length} ${sites.length === 1 ? 'site' : 'sites'}`;
  byId('site-list').innerHTML = sites.map(site => {
    const stateId = `site-state-${site.id}`;
    return `
    <li class="site-row ${site.id === state.selected ? 'selected' : ''}" data-testid="site-row">
      <button type="button" tabindex="0" class="site-link" data-action="select" data-id="${escapeHTML(site.id)}" aria-describedby="${stateId}"
        ${site.id === state.selected ? 'aria-current="true"' : ''} data-testid="open-site">
        <span class="site-glyph ${site.enabled === false ? 'off' : ''}">${glyph('globe')}</span>
        <span class="site-copy"><strong>${escapeHTML(site.name)}</strong><code>${escapeHTML(site.folder)}</code>
        <span class="${site.served && !state.problem ? 'address' : 'muted'}">${escapeHTML(siteStatus(site))}</span></span>
      </button>
      <span class="site-state ui-list-secondary" id="${stateId}" data-testid="${stateId}"><span class="visually-hidden">Site is </span>${siteState(site)}</span>
    </li>`;
  }).join('');
  byId('list-state-limits').hidden = !sites.length;
  const empty = byId('list-empty');
  empty.hidden = Boolean(sites.length) || state.busy;
  empty.textContent = state.query.trim() ? `No site matches “${state.query.trim()}”` :
    state.loadFailure ? 'Pages Didn’t Load' :
    'No sites yet. An operator-approved folder can be published as a site.';
}

function showDetail() {
  const site = state.sites.find(item => item.id === state.selected);
  const detail = byId('detail');
  if (!site) {
    detail.innerHTML = '<header class="section-bar"><h2>Site</h2></header><p class="detail-empty muted">Choose a site to see its details.</p>';
    return;
  }
  const options = addresses(site);
  const links = options.map(address => {
    const text = escapeHTML(address);
    return address.startsWith('127.0.0.1:') && !onNode
      ? `<li><span data-testid="site-address">${text}</span></li>`
      : `<li><a href="http://${text}/" target="_blank" rel="noopener noreferrer"
        data-testid="site-address">${text}${glyph('arrow-up-right')}</a></li>`;
  }).join('');
  const served = site.served && !state.problem;
  const label = served ? 'Serving' : site.enabled === false ? 'Off' : siteStatus(site);
  detail.innerHTML = `
    <header class="section-bar"><h2>Site</h2>
      <ui-button configuration="plain" image="dots-three-circle" aria-label="Site actions" aria-expanded="false"
        data-action="site-actions" data-testid="site-actions" ${state.problem || state.busy ? 'disabled' : ''}></ui-button>
      <div class="action-menu group" id="site-actions" hidden><ui-button class="danger" configuration="plain"
        title="Remove Site" data-action="remove" data-testid="remove-site"></ui-button></div>
    </header>
    <div class="detail-body">
      <div class="detail-heading"><span class="site-glyph">${glyph('globe')}</span><div>
        <h2 tabindex="-1" id="detail-title">${escapeHTML(site.name)}</h2>
        <span class="badge ${served ? 'serving' : ''}">${glyph(served ? 'check-circle' : 'warning-circle')}${escapeHTML(label)}</span>
      </div></div>
      <h3>Addresses</h3><ul class="group addresses">${links}</ul>
      ${!onNode ? '<p class="address-note muted">Loopback addresses open on the NeoCloud node.</p>' : ''}
      ${site.enabled === false ? '<p class="muted">Addresses work once the site is on.</p>' : ''}
      <h3>Folder</h3><div class="group detail-row">${glyph('folder')}<code>${escapeHTML(site.folder)}</code></div>
      <div class="group detail-row state-row"><span>Site state</span>
        <span class="site-state ui-list-secondary" data-testid="detail-site-state">${siteState(site)}</span></div>
      <ui-button class="tinted" configuration="plain" image="pencil-simple" title="Edit Site" disabled data-testid="edit-site"></ui-button>
      <p class="site-limits ui-list-secondary" data-testid="detail-state-limits">This provider can add or remove sites. Editing and switching sites on or off are unavailable.</p>
    </div>`;
}

function render() {
  const available = state.loaded && !state.problem && !state.busy;
  for (const control of document.querySelectorAll('[data-action="add"]')) {
    control.disabled = !available || state.sites.length >= 100;
  }
  test('search-toggle').disabled = !state.sites.length;
  test('retry-load').disabled = state.busy;
  test('refresh-sites').hidden = !state.loaded || Boolean(state.problem);
  test('refresh-sites').disabled = state.busy;
  byId('notice').hidden = !state.problem;
  byId('notice-heading').textContent = state.loadFailure ? 'Pages Didn’t Load' : 'Hosting unavailable';
  byId('notice-copy').textContent = state.problem;
  const count = state.sites.filter(site => site.served).length;
  const status = state.problem ? (state.loadFailure ? 'Pages Didn’t Load' : 'Hosting unavailable') :
    !state.provider ? 'Loading Pages' :
    state.busy ? 'Working…' : count ? `Serving ${count} ${count === 1 ? 'site' : 'sites'}` :
    state.sites.length ? 'Nothing to serve' : 'No sites yet';
  const serverCard = byId('server-card');
  serverCard.classList.toggle('serving', !state.problem && Boolean(count));
  serverCard.querySelector('ui-image-view').setAttribute('image', count && !state.problem ? 'check-circle' : 'warning-circle');
  byId('server-label').textContent = status;
  showRows();
  showDetail();
}

async function request(path, options = {}) {
  const headers = new Headers();
  if (path !== 'health') path = `workspace/${path}`;
  if (options.method) headers.set('X-Workspace-Request', '1');
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(new URL(path, apiURL), { ...options, headers, cache: 'no-store' });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new Error(payload?.error ?? 'Pages could not complete the request.');
  }
  return payload;
}

const providerProblems = {
  'not-configured': 'Ask your node operator to connect a Pages publication provider.',
  'not-loopback': 'The Pages publication provider must run on this node.',
  denied: 'Ask your node operator to grant the Hyper capability to Pages.',
  unreachable: 'The publication provider is not reachable.',
  refused: 'The publication provider refused this app’s credential.',
  error: 'The publication provider could not report its status.',
};

async function reload({ checkHealth = true } = {}) {
  state.busy = true;
  render();
  try {
    if (checkHealth) {
      const health = await request('health');
      state.provider = health.provider ?? 'not-configured';
    }
    state.loadFailure = false;
    if (state.provider !== 'reachable') {
      state.problem = providerProblems[state.provider] ?? providerProblems.error;
    } else {
      const result = await request('sites');
      if (!Array.isArray(result.sites) || !result.server) throw new Error('Pages received an unreadable site list.');
      state.problem = result.server.problem ?? '';
      if (!result.sites.every(site => Number.isSafeInteger(site.id) && typeof site.name === 'string' &&
          typeof site.folder === 'string' && Number.isInteger(site.port) && site.port >= 0 && site.port <= 65535 &&
          Array.isArray(site.hostnames))) throw new Error('Pages received an unreadable site.');
      if (result.sites.length || !state.problem) {
        state.sites = result.sites.toSorted((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
        const selected = state.sites.find(item => item.id === state.selected);
        if (!selected && root.dataset.screen === 'detail') root.dataset.screen = 'list';
        state.selected = selected?.id ?? state.sites[0]?.id ?? null;
      }
      state.loaded = true;
    }
  } catch (error) {
    state.loadFailure = true;
    state.problem = error.message || 'The node did not answer.';
  } finally {
    state.busy = false;
    placeStatus();
    render();
  }
}

function inputOf(control) {
  return control.inputElement;
}

function providerField(message) {
  if (/^(?:The folder |That folder |That is a file|Choose a folder|Use the full path of a folder|Give the full path of the folder)/.test(message)) return 'folder';
  if (/^(?:The port |Port )/.test(message)) return 'port';
  if (/^(?:The name |Give the site a name)/.test(message)) return 'name';
  return null;
}

function fieldIssue(values) {
  if ([...values.name].length > 80) return ['name', 'The name can have at most 80 characters.'];
  if ([...values.folder].length > 1024) return ['folder', 'The folder can have at most 1024 characters.'];
  if (values.port && (!/^\d+$/.test(values.port) || +values.port < 1 || +values.port > 65535)) {
    return ['port', 'The port is a number from 1 to 65535, like 8081.'];
  }
  return null;
}

function valuesOfEditor() {
  return Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.text.trim()]));
}

function editorIssue(issue) {
  const error = byId('form-error');
  error.hidden = !issue;
  error.textContent = issue?.[1] ?? '';
  for (const [name, control] of Object.entries(fields)) {
    const invalid = issue?.[0] === name;
    control.toggleAttribute('data-invalid', invalid);
    const input = inputOf(control);
    input.setAttribute('aria-invalid', String(invalid));
    input.setAttribute('aria-label', name[0].toUpperCase() + name.slice(1));
    if (invalid) input.setAttribute('aria-description', issue[1]);
    else input.removeAttribute('aria-description');
  }
}

function updateEditor() {
  const values = valuesOfEditor();
  const issue = fieldIssue(values);
  editorIssue(issue);
  test('save-site').disabled = state.busy || Boolean(issue) || !Object.values(values).every(Boolean);
}

function setBusy(busy) {
  state.busy = busy;
  for (const control of [...Object.values(fields), test('cancel-site'), test('confirm-action')]) {
    control.disabled = busy;
  }
  if (editor.open) test('save-site').disabled = busy;
  render();
}

function closeEditor() {
  editor.close();
  editorInvoker?.focus();
}

async function saveSite() {
  if (state.busy || test('save-site').disabled) return;
  const { name, folder, port } = valuesOfEditor();
  setBusy(true);
  try {
    const result = await request('sites', { method: 'POST', body: JSON.stringify({ name, folder, port: Number(port) }) });
    state.selected = result.id;
    search.text = state.query = '';
    closeEditor();
    await reload({ checkHealth: false });
    if (state.sites.some(site => site.id === result.id)) {
      root.dataset.screen = 'detail';
      placeStatus();
      byId('detail-title')?.focus();
    }
    byId('announcement').textContent = `${name} was added.`;
  } catch (error) {
    setBusy(false);
    editorIssue([providerField(error.message), error.message]);
    return;
  }
  setBusy(false);
}

function ask(action, source, title, copy, cancel, proceed) {
  state.action = action;
  confirmationInvoker = source;
  byId('confirm-title').textContent = title;
  byId('confirm-copy').textContent = copy;
  test('cancel-confirmation').title = cancel;
  test('confirm-action').title = proceed;
  confirmation.showModal();
  test('cancel-confirmation').focus();
}

function closeConfirmation() {
  confirmation.close();
  confirmationInvoker?.focus();
}

function cancelEditor() {
  if (state.busy) return;
  const changed = Object.values(fields).some(field => field.text !== '');
  if (changed) {
    ask('discard', test('cancel-site'), 'You have unsaved changes.',
      'Discard what you entered for this site?', 'Keep Editing', 'Discard Changes');
  } else {
    closeEditor();
  }
}

async function confirm() {
  if (state.busy) return;
  closeConfirmation();
  if (state.action === 'discard') {
    closeEditor();
    return;
  }
  const site = state.sites.find(item => item.id === state.selected);
  setBusy(true);
  try {
    await request(`sites/${site.id}`, { method: 'DELETE' });
    state.sites = state.sites.filter(item => item.id !== site.id);
    state.selected = null;
    root.dataset.screen = 'list';
    await reload({ checkHealth: false });
    byId('sites-title').focus();
    byId('announcement').textContent = `${site.name} was removed.`;
  } catch (error) {
    state.problem = error.message;
  } finally {
    setBusy(false);
  }
}

function changeSection(section) {
  root.dataset.section = section;
  root.dataset.screen = 'list';
  setSidebar(false);
  byId('compact-title').textContent = { sites: 'Pages', settings: 'Settings', log: 'Server Log' }[section];
  for (const link of document.querySelectorAll('nav ui-button')) {
    if (link.dataset.action === section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId(`${section}-title`).focus();
}

function placeStatus() {
  const card = byId('server-card');
  const sidebar = document.querySelector('.sidebar');
  const inSidebar = wide.matches || root.classList.contains('show-primary');
  const inSites = root.dataset.section === 'sites' &&
    (root.dataset.screen === 'list' || sideBySide.matches);
  (inSidebar ? sidebar : byId(inSites ? 'compact-status' : 'secondary-status')).append(card);
}

function sidebarReturnTarget() {
  return !sideBySide.matches && root.dataset.screen === 'detail' ?
    byId('detail-title') || test('back-to-sites') : byId('sidebar-toggle');
}

function setSidebar(open, moveFocus = false) {
  root.classList.toggle('show-primary', open);
  byId('sidebar-toggle').setAttribute('aria-expanded', String(open));
  document.querySelector('.workspace').inert = open;
  placeStatus();
  if (moveFocus) (open ? test(`nav-${root.dataset.section}`) : sidebarReturnTarget()).focus();
}

function action(event) {
  const control = event.target.closest('[data-action]');
  if (!control || control.disabled || (event.type === 'click' && control.localName === 'ui-button')) return;
  switch (control.dataset.action) {
    case 'sidebar': setSidebar(!root.classList.contains('show-primary'), true); break;
    case 'sites': case 'settings': case 'log': changeSection(control.dataset.action); break;
    case 'back':
      root.dataset.screen = 'list';
      placeStatus();
      document.querySelector('[aria-current="true"][data-testid="open-site"]')?.focus();
      break;
    case 'reload': void reload(); break;
    case 'search':
      search.hidden = !search.hidden;
      control.setAttribute('aria-expanded', String(!search.hidden));
      if (!search.hidden) requestAnimationFrame(() => inputOf(search).focus());
      else if (state.query) {
        state.query = search.text = '';
        showRows();
      }
      break;
    case 'select':
      state.selected = Number(control.dataset.id);
      root.dataset.screen = 'detail';
      placeStatus();
      showRows();
      showDetail();
      byId('detail-title').focus();
      break;
    case 'site-actions': {
      const menu = byId('site-actions');
      menu.hidden = !menu.hidden;
      control.setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) test('remove-site').focus();
      break;
    }
    case 'add':
      editorInvoker = control;
      for (const field of Object.values(fields)) {
        field.text = '';
        field.disabled = false;
      }
      updateEditor();
      editor.showModal();
      inputOf(fields.name).focus();
      break;
    case 'cancel-editor': cancelEditor(); break;
    case 'save': void saveSite(); break;
    case 'remove': {
      byId('site-actions').hidden = true;
      test('site-actions').setAttribute('aria-expanded', 'false');
      const site = state.sites.find(item => item.id === state.selected);
      ask('remove', test('site-actions'), `Remove ${site.name}?`,
        'The site is no longer served. Its folder is not touched.', 'Cancel', 'Remove');
      break;
    }
    case 'confirm': void confirm(); break;
    case 'cancel-confirmation': closeConfirmation(); break;
  }
}

document.addEventListener('click', action);
document.addEventListener('primaryActionTriggered', action);
document.addEventListener('editingChanged', event => {
  if (event.target === search) {
    state.query = search.text;
    if (!visibleSites().some(site => site.id === state.selected)) {
      state.selected = null;
      root.dataset.screen = 'list';
      showDetail();
    }
    placeStatus();
    showRows();
  } else if (editor.contains(event.target)) {
    updateEditor();
  }
});
editor.addEventListener('cancel', event => { event.preventDefault(); cancelEditor(); });
confirmation.addEventListener('cancel', event => { event.preventDefault(); closeConfirmation(); });
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || confirmation.open || editor.open) return;
  if (root.classList.contains('show-primary')) {
    setSidebar(false, true);
  } else if (byId('site-actions') && !byId('site-actions').hidden) {
    byId('site-actions').hidden = true;
    test('site-actions').setAttribute('aria-expanded', 'false');
    test('site-actions').focus();
  }
});
observeWorkspaceBreakpointFocus(root, {
  breakpoints: [wide, sideBySide],
  onChange(breakpoint) {
    if (breakpoint === wide) setSidebar(false);
    else placeStatus();
  },
  fallback(previousFocus) {
    if (previousFocus === byId('sidebar-toggle') || test('pages-sidebar').contains(previousFocus)) {
      return wide.matches ? test('pages-sidebar-title') : sidebarReturnTarget();
    }
    if (previousFocus === test('back-to-sites') || !sideBySide.matches && root.dataset.screen === 'detail') {
      return byId('detail-title') || test('back-to-sites');
    }
    return byId(`${root.dataset.section}-title`);
  },
});
placeStatus();
await Promise.all([search, ...Object.values(fields)].map(control => control.updateComplete));
inputOf(search).setAttribute('aria-label', 'Search Sites');
void reload();
