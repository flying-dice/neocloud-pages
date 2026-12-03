# NeoCloud Pages

Pages is designed to serve folders of static files through a managed HTTP server. This repository contains the transferred [requirements](requirements/index.md) and the [approved iPhone and iPad designs](requirements/approval/index.md). It was created from the approved NeoCloud GitHub template.

## Platform capability required

Pages is waiting for a node-operator-installed capability that can:

- check whether an operator-approved host folder and its index exist, and serve the folder read-only;
- publish the site's port and hostname, add or remove its configuration, and restart the managed server when configuration changes;
- report which sites the loaded configuration serves and expose its health, restart result, and logs;
- use a local or configured Docker server through operator-managed credentials and explicit filesystem access.

Stock NeoCloud exposes HTTP requests on its own app route, persistence, and allowlisted platform resources. Its app sandbox does not offer filesystem access, raw sockets, processes, or Docker. The NeoCloud native-module mechanism requires a separately installed and granted module. The Pages app archive cannot carry one.

Deployment and a product release are pending this capability. The inherited starter source remains a template scaffold. The CI workflow checks the requirements vault and packages no release.

- [NeoCloud platform modules and sandbox](https://github.com/flying-dice/neoc/blob/main/crates/neocloud/README.md#the-platform-modules)
- [NeoCloud operator-installed native modules](https://github.com/flying-dice/neoc/blob/main/crates/neocloud/README.md#native-modules)
