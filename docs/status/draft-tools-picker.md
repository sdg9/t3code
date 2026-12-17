---
project: T3 Code
state: active
milestone: Choose skills and MCP servers before the first message
updated: 2026-12-17
verify: vp test run apps/web/src/composerDraftStore.test.ts packages/client-runtime/src/operations/commands.test.ts apps/server/src/mcp/resolveAgentTools.test.ts apps/web/src/components/chat/DraftHeroHeadline.browser.test.tsx
---

## Next actions

Verify with a live Claude session before shipping a desktop build.

## Needs Steven

None.

## Builds

Local source only. No installed build changed.

## Notes

Web and Electron share the picker. Defaults live on the client per environment and project.
Chromium with a simulated environment verified search, bulk changes, MCP selection, applying,
default isolation and reset. Focused tests including the Claude adapter, scoped checks and catalogs passed.
