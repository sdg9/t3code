import { ThreadToolOverrides, type ScopedProjectRef } from "@t3tools/contracts";
import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import { threadToolOverridesEqual } from "@t3tools/shared/agentTools";
import * as Schema from "effect/Schema";
import type { DraftSessionState } from "~/composerDraftStore";
import { readLocalStorageValue, useLocalStorage } from "~/hooks/useLocalStorage";

export function projectToolsKey(project: ScopedProjectRef) {
  return `t3:draft-tools:${scopedProjectKey(project)}`;
}

const Choice = Schema.Union([Schema.String, ThreadToolOverrides]);
const ProjectChoice = Schema.NullOr(Choice);
const Library = Schema.Struct({
  profiles: Schema.Array(
    Schema.Struct({ id: Schema.String, name: Schema.String, tools: ThreadToolOverrides }),
  ),
  default: Choice,
});
export type ToolLibrary = typeof Library.Type;
const empty: ToolLibrary = { profiles: [], default: {} };
const libraryKey = (environmentId: ScopedProjectRef["environmentId"]) =>
  `t3:tool-profiles:${environmentId}`;

export function resolveChoice(
  library: ToolLibrary,
  choice: typeof ProjectChoice.Type,
): ThreadToolOverrides {
  if (typeof choice === "object" && choice !== null) return choice;
  return (
    library.profiles.find((p) => p.id === choice)?.tools ??
    (typeof library.default === "string"
      ? (library.profiles.find((p) => p.id === library.default)?.tools ?? {})
      : library.default)
  );
}

export function useToolDefaults(project: ScopedProjectRef) {
  const [library, saveLibrary] = useLocalStorage(libraryKey(project.environmentId), empty, Library);
  const [choice, saveChoice] = useLocalStorage(projectToolsKey(project), null, ProjectChoice);
  return { library, saveLibrary, choice, saveChoice, defaults: resolveChoice(library, choice) };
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
    resolveChoice(
      readLocalStorageValue(libraryKey(environmentId), empty, Library),
      readLocalStorageValue(projectToolsKey({ environmentId, projectId }), null, ProjectChoice),
    );
  return threadToolOverridesEqual(toolOverrides, undefined) ? {} : { toolOverrides };
}
