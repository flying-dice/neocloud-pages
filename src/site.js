/** Pure mapping from the provider's site list to what Pages shows. */

/** Provider capabilities beyond the Alpha list, publish and remove (decision 013, NEOC-615). */
export function capabilities(server) {
  const offered = Array.isArray(server?.capabilities) ? server.capabilities : [];
  return new Set(offered.filter(name => ['switch', 'edit', 'hostnames'].includes(name)));
}

const hostname = /^(?:[a-z\d-]+\.)*[a-z\d-]+$/i;
const loopback = host => host === '127.0.0.1' || host === 'localhost' || host === '[::1]';

/**
 * Every address a site answers on: its hostnames on the shared port (decision 003), then its own port on the
 * node. A loopback address only opens from the node itself, so elsewhere it is shown and not linked.
 */
export function addresses(site, server, onNode) {
  const shared = Number.isInteger(server?.sharedPort) && server.sharedPort !== 80 ? `:${server.sharedPort}` : '';
  const host = typeof server?.host === 'string' && hostname.test(server.host) ? server.host : '127.0.0.1';
  const hosts = (site.hostnames ?? []).map(String).filter(name => hostname.test(name))
    .map(name => ({ text: name + shared, link: true }));
  const port = site.port ? [{ text: `${host}:${site.port}`, link: onNode || !loopback(host) }] : [];
  return [...hosts, ...port];
}

export const isOn = site => site.enabled !== false;
export const isServed = (site, problem) => Boolean(site.served) && isOn(site) && !problem;

/** The row's third line: the first address while served, otherwise why not. */
export function siteLine(site, server, problem) {
  if (!isOn(site)) return 'Off';
  if (site.problem) return site.problem;
  if (problem) return 'Last known status';
  return site.served ? addresses(site, server, true)[0]?.text ?? 'Serving' : 'Not served yet';
}

/** The detail's state pill. */
export function look(site, problem) {
  if (isServed(site, problem)) return { label: 'Serving', tone: 'green', symbol: 'checkmark.circle.fill' };
  if (!isOn(site)) return { label: 'Off', tone: 'gray', symbol: 'minus.circle.fill' };
  return { label: site.problem || (problem ? 'Last known status' : 'Not served yet'), tone: 'orange', symbol: 'exclamationmark.triangle.fill' };
}

export function sortSites(sites) {
  return sites.toSorted((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export function readable(site) {
  return Number.isSafeInteger(site.id) && typeof site.name === 'string' && typeof site.folder === 'string'
    && Number.isInteger(site.port) && site.port >= 0 && site.port <= 65535 && Array.isArray(site.hostnames);
}

export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** Hostnames as typed: separated by commas or spaces (prototype SiteSheet). */
export const hostnameList = text => text.split(/[\s,]+/).filter(Boolean);

/** The first problem with the sheet's values, as [field, message], or null. */
export function fieldIssue(values, offered) {
  if ([...values.name].length > 80) return ['name', 'The name can have at most 80 characters.'];
  if ([...values.folder].length > 1024) return ['folder', 'The folder can have at most 1024 characters.'];
  if (values.port && (!/^\d+$/.test(values.port) || +values.port < 1 || +values.port > 65535)) {
    return ['port', 'The port is a number from 1 to 65535, like 8081.'];
  }
  if (offered.has('hostnames')) {
    const names = hostnameList(values.hostnames);
    if (names.length > 20) return ['hostnames', 'A site can have at most 20 hostnames.'];
    const wrong = names.find(name => name.length > 253 || !hostname.test(name) || name.split('.').some(label => label.length > 63));
    if (wrong) return ['hostnames', `“${wrong}” is not a hostname, like blog.home.`];
  }
  return null;
}

/** A site needs a name, a folder and a port; with hostnames on offer a hostname may stand in for the port (decision 004). */
export function complete(values, offered) {
  const reach = values.port || (offered.has('hostnames') && hostnameList(values.hostnames).length);
  return Boolean(values.name && values.folder && reach);
}

/** Which field a provider's refusal is about. */
export function providerField(message) {
  if (/^(?:The folder |That folder |That is a file|Choose a folder|Use the full path of a folder|Give the full path of the folder)/.test(message)) return 'folder';
  if (/^(?:The port |Port )/.test(message)) return 'port';
  if (/^(?:The name |Give the site a name)/.test(message)) return 'name';
  if (/^(?:The hostname |Hostname )/.test(message)) return 'hostnames';
  return null;
}

export const providerProblems = {
  'not-configured': 'Ask your node operator to connect a Pages publication provider.',
  'not-loopback': 'The Pages publication provider must run on this node.',
  denied: 'Ask your node operator to grant the Hyper capability to Pages.',
  unreachable: 'The publication provider is not reachable.',
  refused: 'The publication provider refused this app’s credential.',
  error: 'The publication provider could not report its status.',
};

/** The card's switches are on in the green of serving (prototype Tok.switchOn), not the accent. */
export const green = control => { control.onTintColor = 'var(--fleet-green)'; };
