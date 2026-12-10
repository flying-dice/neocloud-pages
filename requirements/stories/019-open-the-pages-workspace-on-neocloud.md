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
- The workspace opens without an access code, lists actual sites when the provider is reachable, and shows an unavailable state when the provider is absent or unreachable.
- Workspace changes require the same-origin browser request header. Cross-site mutation requests are refused before reaching the provider. Agent routes continue to require their bearer.
- The person can add an approved folder with its own port and remove a site after confirmation. If add fails, the form keeps the values and shows the provider's reason.
- Settings and Server Log explain which operations the Alpha provider supports. The workspace keeps the last known list during a failed refresh and offers Try Again.

## Related

| Installed Pages workspace | Light | Dark |
| --- | --- | --- |
| iPad | [Site list and detail](../designs/images/pages-fleet-ipad-light.png) | [Site list and detail](../designs/images/pages-fleet-ipad-dark.png) |
| iPhone | [Site list](../designs/images/pages-fleet-iphone-light.png) | [Site list](../designs/images/pages-fleet-iphone-dark.png) |

The captures show three synthetic folders served by the real provider on localhost. The installed app retained a draft after the provider refused a missing folder. Submitting a valid folder published the test index, and confirming removal cleared the publication.

- [Approved visual baseline](../approval/index.md)
- [Pages window](../designs/002-pages-window.md)
- [NeoCloud hosting availability](../decisions/013-neocloud-hosting-availability.md)
