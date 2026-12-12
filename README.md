# NeoCloud Pages

Pages publishes operator-approved folders as read-only static sites. Open the Pages tile in the NeoCloud desktop or visit `/apps/pages/`. The workspace follows the [approved iPhone and iPad designs](requirements/approval/index.md).

Browse sites, filter by name or folder, publish a folder with its own port, or remove a site. The server status reports which sites are serving and explains when the provider cannot be reached. A failed refresh keeps the last known site list in view.

## Qualified hosting capability

Pages uses the [NeoCloud Alpha Pages provider](https://github.com/flying-dice/neoc/tree/a264252bce240837f90d8659fe4fde220c70957c/spec/neocloud/a7-pages). The node operator runs it beside NeoCloud, chooses the approved folders and ports, and configures these app secrets through NeoCloud:

| App secret | Value |
| --- | --- |
| `PAGES_AGENT_TOKEN_SHA256` | SHA-256 hex digest of the 64-character hexadecimal agent bearer |
| `PAGES_PROVIDER_URL` | The provider's `http://127.0.0.1:<port>` origin |
| `PAGES_PROVIDER_TOKEN` | The provider's bearer credential |

Deploy the sealed Linux x64 archive and grant only the modules it declares, including its native Hyper client. The node operator's provider owns Docker and filesystem access. It serves each approved folder on a loopback port on the NeoCloud node and leaves its files untouched when the site is removed. Open that address from the node itself. On a stock node without the provider the workspace opens and reports **Hosting unavailable**. Workspace writes require the `X-Workspace-Request: 1` header used by the browser.

The current provider supports list, add and remove. Edit, switches, hostnames, shared ports, choosing Docker from the workspace and in-app logs require additional provider support. Settings and Server Log describe this availability. The [requirements vault](requirements/index.md) includes the broader product design.

Agents use their configured bearer with `GET /api/sites`, `POST /api/sites` with `{name, folder, port}`, and `DELETE /api/sites/<id>` or `DELETE /api/sites?name=<name>` under the app mount. `GET /api/health` reports app and provider status without a credential.

## Develop and package

The workspace is a Svelte app on the shared Fleet UI Kit (`uikit-lit`). Its source is in `src/`; `npm ci --ignore-scripts` and `npm run build` build the pinned Kit and write the browser assets and their notices to `app/public/`, which the archive ships and Git ignores. The browser loads all components, fonts and glyphs from the same app mount. `npm run dev` serves the source; set `PAGES_API_ORIGIN` to proxy `/api` to a running NeoCloud node.

The browser checks in `tests/browser/` also run the workspace against a fixture provider that can switch sites on and off, edit them and serve hostnames ([NEOC-615](https://flying-dice.atlassian.net/browse/NEOC-615)). The workspace shows those controls only when the provider lists them in `server.capabilities`, so the Alpha provider keeps its read-only status.

Build the sealed archive with the [NeoC Alpha.2 release](https://github.com/flying-dice/neoc/releases/tag/v0.4.0-alpha.2) and the pinned [Hyper Linux release](https://github.com/flying-dice/neoc-vnd-hyper/releases/tag/v0.1.0):

```sh
python3 scripts/package_sealed.py v0.1.0-alpha.2 dist \
  --neoc /path/to/neoc \
  --hyper /path/to/neoc-hyper-0.1.0-x86_64-unknown-linux-gnu.tar.gz
```

The packager checks Hyper's digest and verifies that the sealed archive contains the runtime files byte for byte. The release workflow builds that archive on pull requests and publishes the verified artifact on version tags.
