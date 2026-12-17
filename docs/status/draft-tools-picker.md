---
project: T3 Code
state: active
milestone: Named skill and MCP profiles for new and idle threads
updated: 2026-12-17
verify: vp run check:changed
---

## Next actions

Try a profile with a real project in the separate Profiles app. Rebuild the local app manually for future changes.

## Needs Steven

None.

## Builds

Installed and launched T3 Code (Profiles) 0.1.16-profiles.1 on the arm64 MacBook.
The local package uses a separate bundle ID, Electron data directory and T3CODE_HOME
(~/.t3-profiles), with updates disabled. These packaging adjustments are local to the MacBook.
The existing Beta app and its data were left in place.

## Notes

Web and Electron share the picker. Profiles and defaults are local to the client and environment.
Chromium with a simulated environment verified saving, global and project defaults, inheritance,
skill filtering and idle-thread MCP changes. Claude Code 2.1.351 with Haiku 5.5 reported 38,701
and 38,634 input tokens with 66 user skills, and 35,766 twice with them off, including cached input.
This was a controlled CLI comparison with no MCP servers, separate from the browser test.
A local MCP fixture received discovery requests only when allowed. Built-in and plugin skills can remain.
