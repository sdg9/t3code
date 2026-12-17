import { ThreadToolOverrides, type ScopedProjectRef } from "@t3tools/contracts";
import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import type { DraftSessionState } from "~/composerDraftStore";
import { readLocalStorageValue } from "~/hooks/useLocalStorage";

export function projectToolsKey(project: ScopedProjectRef) {
  return `t3:draft-tools:${scopedProjectKey(project)}`;
}

export function draftToolOptions(
  draft: DraftSessionState | null,
  environmentId: ScopedProjectRef["environmentId"],
  projectId: ScopedProjectRef["projectId"],
) {
  const toolOverrides =
    (draft?.environmentId === environmentId && draft.projectId === projectId
      ? draft.toolOverrides
      : undefined) ??
    readLocalStorageValue(projectToolsKey({ environmentId, projectId }), {}, ThreadToolOverrides);
  return Object.keys(toolOverrides.skills ?? {}).length ||
    Object.keys(toolOverrides.mcpServers ?? {}).length
    ? { toolOverrides }
    : {};
}
