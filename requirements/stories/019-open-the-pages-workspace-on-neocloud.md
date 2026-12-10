---
type: story
importance: "Must have"
---

# Open the Pages workspace on NeoCloud

As a person using NeoCloud, I want to open Pages and see its site workspace, so that I can tell whether hosting is available on this node.

## Acceptance criteria

- The app mounts at its usual NeoCloud address and loads Fleet UIKit controls and fonts from its own archive.
- The tablet workspace shows a sidebar, site list and site detail. On a phone, the Sites screen comes first, with the sidebar and detail available from it.
- On a stock node, the server card reports that hosting is unavailable. The workspace starts with no published sites and the Server Log explains why it has no entries.
- The health endpoint continues to report the health of the Pages app itself.
- When the node's provider is reachable and the person supplies the application access code, the workspace lists and searches actual sites, reports their serving state, and opens their configured addresses.
- The authenticated person can add an approved folder with its own port and remove a site after confirmation. If add fails, the form keeps the values and shows the provider's reason.
- Settings and Server Log explain which operations the Alpha provider supports. The workspace keeps the last known list during a failed refresh and offers Try Again.

## Related

- [Approved visual baseline](../approval/index.md)
- [Pages window](../designs/002-pages-window.md)
- [NeoCloud hosting availability](../decisions/013-neocloud-hosting-availability.md)
