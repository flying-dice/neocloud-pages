import { tick } from 'svelte';
import { observeWorkspaceBreakpointFocus, UIAccessibility } from 'uikit-lit/foundation';
import {
  addresses, capabilities, complete, fieldIssue, hostnameList, isOn, plural, providerField, providerProblems, readable, sortSites,
} from './site.js';

const compact = matchMedia('(width < 700px)');
const wide = matchMedia('(width >= 900px)');
const apiURL = new URL('./api/', location.href);
const onNode = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

export const app = $state({
  provider: '', server: null, sites: [], selected: null, query: '', searching: false, loaded: false,
  busy: false, problem: '', loadFailure: false, actionError: '', switching: null,
  section: 'sites', showDetail: false, primaryOpen: false, compact: compact.matches, wide: wide.matches,
});

/** The Add and Edit Site sheet (stories 004, 005) and the question before discarding or removing (decisions 008, 010). */
export const sheet = $state({
  editing: null, values: { name: '', folder: '', port: '', hostnames: '' }, issue: null, opener: null,
  confirmation: null,
});

const element = id => document.getElementById(id);
const byTest = id => document.querySelector(`[data-testid="${id}"]`);
const focus = async id => { await tick(); element(id)?.focus(); };

export const offered = () => capabilities(app.server);
export const siteAddresses = site => addresses(site, app.server, onNode);
export const onLoopbackOnly = () => !onNode;
export const selectedSite = () => app.sites.find(site => site.id === app.selected);
export const dockerLabel = () => 'Docker · ' + (typeof app.server?.docker === 'string' && app.server.docker ? app.server.docker : 'This machine');

export function visibleSites() {
  const query = app.query.trim().toLocaleLowerCase();
  return app.sites.filter(site => [site.name, site.folder, ...siteAddresses(site).map(address => address.text)]
    .some(value => value.toLocaleLowerCase().includes(query)));
}

/** The server's status (story 001): the label always says it; the tone only repeats it. */
export function status() {
  const served = app.sites.filter(site => site.served && isOn(site)).length;
  if (app.problem) return { label: app.loadFailure ? 'Pages Didn’t Load' : 'Hosting unavailable', tone: 'orange' };
  if (!app.provider) return { label: 'Loading Pages', tone: 'gray' };
  if (app.busy) return { label: 'Working…', tone: 'gray' };
  if (served) return { label: 'Serving ' + plural(served, 'site'), tone: 'green' };
  return { label: app.sites.length ? 'Nothing to serve' : 'No sites yet', tone: 'orange' };
}

/** Where the status card sits: the sidebar's foot when the sidebar shows, else the top of the pane in view. */
export function statusPlace() {
  if (app.wide || app.primaryOpen) return 'sidebar';
  return app.compact && app.showDetail && app.section === 'sites' ? 'detail' : 'list';
}

async function request(path, options = {}) {
  const headers = new Headers();
  if (path !== 'health') path = `workspace/${path}`;
  if (options.method) headers.set('X-Workspace-Request', '1');
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(new URL(path, apiURL), { ...options, headers, cache: 'no-store' });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) throw new Error(payload?.error ?? 'Pages could not complete the request.');
  return payload;
}

let readings = 0;

/** Read health and the site list. A failed refresh keeps the last known sites (story 015, decision 012).
    A quiet read (the routine refresh when the window comes back) leaves every control enabled and in the Tab order:
    it is dropped if an action or another read starts before it answers, and that one's read reconciles instead. */
export async function reload({ checkHealth = true, quiet = false } = {}) {
  const reading = ++readings;
  const current = () => reading === readings && (!quiet || (!app.busy && app.switching === null));
  if (!quiet) app.busy = true;
  try {
    let provider = app.provider;
    if (checkHealth) {
      const health = await request('health');
      provider = health.provider ?? 'not-configured';
    }
    const result = provider === 'reachable' ? await request('sites') : null;
    if (!current()) return;
    app.provider = provider;
    app.loadFailure = false;
    if (app.provider !== 'reachable') {
      app.problem = providerProblems[app.provider] ?? providerProblems.error;
    } else {
      if (!Array.isArray(result.sites) || !result.server) throw new Error('Pages received an unreadable site list.');
      app.problem = result.server.problem ?? '';
      if (!result.sites.every(readable)) throw new Error('Pages received an unreadable site.');
      if (result.sites.length || !app.problem) {
        app.server = result.server;
        app.sites = sortSites(result.sites);
        const selected = selectedSite();
        if (!selected) app.showDetail = false;
        app.selected = selected?.id ?? app.sites[0]?.id ?? null;
      }
      app.loaded = true;
    }
  } catch (error) {
    if (!current()) return;
    app.loadFailure = true;
    app.problem = error.message || 'The node did not answer.';
  } finally {
    if (!quiet && reading === readings) app.busy = false;
  }
}

export function choose(id) {
  if (id !== app.selected) app.actionError = '';
  app.selected = id;
  app.showDetail = true;
  void focus('detail-title');
}

export function showList() {
  app.showDetail = false;
  void tick().then(() => document.querySelector('[aria-current="true"][data-testid="open-site"]')?.focus()
    ?? element('row-' + app.selected)?.focus());
}

export function chooseSection(section) {
  app.section = section;
  app.showDetail = false;
  setPrimaryOpen(false);
  void focus(section + '-title');
}

function sidebarReturnTarget() {
  return app.compact && app.showDetail ? element('detail-title') || byTest('back-to-sites') : element('sidebar-toggle');
}

export function setPrimaryOpen(open, moveFocus = false) {
  app.primaryOpen = open && !app.wide;
  if (!moveFocus) return;
  void tick().then(() => (app.primaryOpen ? byTest('nav-' + app.section) : sidebarReturnTarget())?.focus());
}

export function search(text) {
  app.query = text;
  if (!visibleSites().some(site => site.id === app.selected)) {
    app.selected = null;
    app.showDetail = false;
  }
}

export function toggleSearch() {
  app.searching = !app.searching;
  if (app.searching) void tick().then(() => requestAnimationFrame(() => byTest('site-search')?.inputElement?.focus()));
  else if (app.query) search('');
}

/** Turn a site on or off (story 006). A refusal puts the switch back and says why. */
export async function setOn(site, on, control) {
  app.switching = site.id;
  app.actionError = '';
  try {
    await request(`sites/${site.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: on }) });
    await reload({ checkHealth: false });
  } catch (error) {
    if (control) control.isOn = !on;
    app.selected = site.id;
    app.actionError = error.message;
  } finally {
    app.switching = null;
  }
}

const blank = () => ({ name: '', folder: '', port: '', hostnames: '' });
const dialog = id => element(id);

export const sheetCheck = () => fieldIssue(sheet.values, offered());
export const sheetReady = () => !app.busy && !sheetCheck() && complete(sheet.values, offered());

export async function openSheet(opener, site = null) {
  if (dialog('editor').open) return;
  sheet.editing = site?.id ?? null;
  sheet.values = site ? { name: site.name, folder: site.folder, port: site.port ? String(site.port) : '',
    hostnames: (site.hostnames ?? []).join(', ') } : blank();
  sheet.issue = null;
  sheet.opener = opener;
  await tick();
  dialog('editor').showModal();
  byTest('field-name')?.inputElement?.focus();
}

function closeSheet() {
  dialog('editor').close();
}

export function sheetClosed() {
  if (sheet.opener?.isConnected) sheet.opener.focus();
}

const changed = () => {
  const site = sheet.editing === null ? null : app.sites.find(item => item.id === sheet.editing);
  const before = site ? { name: site.name, folder: site.folder, port: site.port ? String(site.port) : '',
    hostnames: (site.hostnames ?? []).join(', ') } : blank();
  return Object.keys(before).some(key => sheet.values[key] !== before[key]);
};

/** Cancel: typed values ask once before they are lost (story 008). */
export function cancelSheet() {
  if (app.busy) return;
  if (changed()) {
    ask('discard', byTest('cancel-site'), 'You have unsaved changes.', sheet.editing === null
      ? 'Discard what you entered for this site?' : 'Discard your changes to this site?', 'Keep Editing', 'Discard Changes');
  } else {
    closeSheet();
  }
}

/** Add or save: the new or changed site opens; a refusal stays in the sheet under its field (decision 011). */
export async function saveSheet() {
  if (!sheetReady()) return;
  const { name, folder, port, hostnames } = $state.snapshot(sheet.values);
  const body = { name: name.trim(), folder: folder.trim(), port: port ? Number(port) : null };
  if (offered().has('hostnames')) body.hostnames = hostnameList(hostnames);
  else body.port = Number(port);
  const editing = sheet.editing;
  app.busy = true;
  try {
    const result = await request(editing === null ? 'sites' : `sites/${editing}`,
      { method: editing === null ? 'POST' : 'PATCH', body: JSON.stringify(body) });
    const id = editing ?? result.id;
    app.selected = id;
    app.query = '';
    app.searching = false;
    sheet.opener = null;
    closeSheet();
    app.busy = false;
    await reload({ checkHealth: false });
    if (app.sites.some(site => site.id === id)) {
      app.showDetail = true;
      void focus('detail-title');
    }
    UIAccessibility.post('announcement', `${body.name} was ${editing === null ? 'added' : 'saved'}.`);
  } catch (error) {
    sheet.issue = [providerField(error.message), error.message];
  } finally {
    app.busy = false;
  }
}

export function ask(action, invoker, title, message, cancel, proceed) {
  sheet.confirmation = { action, invoker, title, message, cancel, proceed };
  void tick().then(() => dialog('confirmation').showModal());
}

export function askToRemove() {
  const site = selectedSite();
  if (site) ask('remove', byTest('site-actions'), `Remove ${site.name}?`,
    'The site is no longer served. Its folder is not touched.', 'Cancel', 'Remove');
}

/** The answer to the open question: Discard closes the sheet; Remove takes the site away (story 007). */
export async function answer(confirmed) {
  const question = sheet.confirmation;
  dialog('confirmation').close();
  sheet.confirmation = null;
  if (!confirmed || !question) {
    question?.invoker?.focus();
    return;
  }
  if (question.action === 'discard') {
    closeSheet();
    return;
  }
  const site = selectedSite();
  if (!site || app.busy) return;
  app.busy = true;
  try {
    await request(`sites/${site.id}`, { method: 'DELETE' });
    app.sites = app.sites.filter(item => item.id !== site.id);
    app.selected = null;
    app.showDetail = false;
    app.busy = false;
    await reload({ checkHealth: false });
    void focus('sites-title');
    UIAccessibility.post('announcement', `${site.name} was removed.`);
  } catch (error) {
    app.problem = error.message;
  } finally {
    app.busy = false;
  }
}

export function start() {
  const root = element('pages');
  const stopObserving = observeWorkspaceBreakpointFocus(root, {
    breakpoints: [wide, compact],
    onChange(breakpoint) {
      app.compact = compact.matches;
      app.wide = wide.matches;
      if (breakpoint === wide && app.wide) setPrimaryOpen(false);
    },
    fallback(previousFocus) {
      if (previousFocus === element('sidebar-toggle') || byTest('pages-sidebar')?.contains(previousFocus)) {
        return app.wide ? byTest('pages-sidebar-title') : sidebarReturnTarget();
      }
      if (previousFocus === byTest('back-to-sites') || (app.compact && app.showDetail)) {
        return element('detail-title') || byTest('back-to-sites');
      }
      return element(app.section + '-title');
    },
  });
  const escape = event => {
    if (event.key !== 'Escape' || dialog('editor')?.open || dialog('confirmation')?.open) return;
    if (app.primaryOpen) setPrimaryOpen(false, true);
  };
  document.addEventListener('keydown', escape);
  // Routine refresh happens without a control (story 002; the card draws no Refresh): the list is read again, quietly,
  // whenever the window comes back into view or focus, so Tab moving out of the page and back passes no disabled control.
  // A failed refresh keeps the sites and offers Try Again (story 015).
  const refresh = () => {
    if (document.visibilityState === 'visible' && app.loaded && !app.busy && app.switching === null) void reload({ quiet: true });
  };
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  void reload();
  return () => {
    stopObserving();
    document.removeEventListener('keydown', escape);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
  };
}
