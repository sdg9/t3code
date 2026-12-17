import { useAtomValue } from "@effect/atom-react";
import {
  ThreadToolOverrides,
  type ScopedProjectRef,
  type AgentToolsList,
} from "@t3tools/contracts";
import { useGT } from "gt-react";
import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { Button, InlineButton } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogPopup,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter,
  DialogPanel,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { projectToolsKey } from "./draftToolOptions";

export function DraftToolsPicker({
  draftId,
  project,
}: {
  draftId: DraftId;
  project: ScopedProjectRef;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const [defaults, saveDefaults] = useLocalStorage(
    projectToolsKey(project),
    {},
    ThreadToolOverrides,
  );
  const current =
    useComposerDraftStore((s) => s.getDraftSession(draftId)?.toolOverrides) ?? defaults;
  const count =
    Object.keys(current.skills ?? {}).length + Object.keys(current.mcpServers ?? {}).length;
  return (
    <div className="pointer-events-auto mt-2 text-sm">
      <InlineButton tone="muted" onClick={() => setOpen(true)}>
        <SlidersHorizontalIcon className="mr-1.5 inline size-3.5" aria-hidden />
        {gt`Skills & MCP`}
        {count > 0 && <span className="ml-1.5 text-primary">· {count}</span>}
      </InlineButton>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <ToolsEditor
            project={project}
            initial={current}
            onApply={(toolOverrides, remember) => {
              useComposerDraftStore.getState().setDraftThreadContext(draftId, { toolOverrides });
              if (remember) saveDefaults(toolOverrides);
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function ToolsEditor({
  project,
  initial,
  onApply,
}: {
  project: ScopedProjectRef;
  initial: ThreadToolOverrides;
  onApply: (value: ThreadToolOverrides, remember: boolean) => void;
}) {
  const gt = useGT();
  const [value, setValue] = useState(initial);
  const [remember, setRemember] = useState(false);
  const [search, setSearch] = useState("");
  const [section, setSection] = useState<keyof AgentToolsList>("skills");
  const { data, error, refresh } = useEnvironmentQuery(
    serverEnvironment.toolsList({
      environmentId: project.environmentId,
      input: { projectId: project.projectId },
    }),
  );
  const providers = useAtomValue(serverEnvironment.providersValueAtom(project.environmentId));
  const names = new Map(
    (providers ?? []).map((provider) => [
      provider.instanceId,
      provider.displayName ?? provider.instanceId,
    ]),
  );
  const rows = data?.[section] ?? [];
  const needle = search.trim().toLowerCase();
  const visible = rows.filter((row) => row.name.toLowerCase().includes(needle));
  function enabled(key: keyof AgentToolsList, row: (typeof rows)[number]) {
    const overrides = value[key];
    return overrides && Object.hasOwn(overrides, row.name)
      ? overrides[row.name]!
      : row.settingsEnabled;
  }
  function change(items: ReadonlyArray<(typeof rows)[number]>, on: boolean) {
    const overrides = new Map(Object.entries(value[section] ?? {}));
    for (const item of items) {
      if (on === item.settingsEnabled) overrides.delete(item.name);
      else overrides.set(item.name, on);
    }
    setValue({ ...value, [section]: Object.fromEntries(overrides) });
  }
  return (
    <DialogPopup className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{gt`Skills & MCP`}</DialogTitle>
        <DialogDescription>{gt`Skill switches work with Claude, Codex and OpenCode. Only MCP servers managed by T3 appear here.`}</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="flex gap-1">
          {(["skills", "mcpServers"] as const).map((key) => (
            <Button
              key={key}
              size="sm"
              variant={section === key ? "secondary" : "ghost"}
              aria-pressed={section === key}
              onClick={() => {
                setSection(key);
                setSearch("");
              }}
            >
              {key === "skills" ? gt`Skills` : gt`MCP servers`}
              {data && (
                <span className="text-muted-foreground tabular-nums">
                  {data[key].filter((row) => enabled(key, row)).length}/{data[key].length}
                </span>
              )}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              type="search"
              aria-label={gt`Search`}
              placeholder={gt`Search`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button
            size="xs"
            variant="outline"
            disabled={!visible.length}
            onClick={() => change(visible, true)}
          >{gt`All on`}</Button>
          <Button
            size="xs"
            variant="outline"
            disabled={!visible.length}
            onClick={() => change(visible, false)}
          >{gt`All off`}</Button>
        </div>
        <div
          key={section + needle}
          className="h-[min(36dvh,22rem)] overflow-y-auto overscroll-contain"
        >
          {error ? (
            <div role="alert">
              {error} <Button onClick={refresh}>{gt`Try again`}</Button>
            </div>
          ) : !data ? (
            gt`Loading…`
          ) : !visible.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{gt`No results`}</p>
          ) : (
            visible.map((row) => (
              <label
                key={row.name}
                className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-all text-sm font-medium">{row.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {"providers" in row
                      ? row.providers.map((id) => names.get(id) ?? id).join(", ")
                      : row.summary}
                  </span>
                </span>
                <Switch
                  size="sm"
                  aria-label={row.name}
                  checked={enabled(section, row)}
                  onCheckedChange={(on) => change([row], on)}
                />
              </label>
            ))
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={remember} onCheckedChange={setRemember} />
          {gt`Save as project default on this device`}
        </label>
      </DialogPanel>
      <DialogFooter>
        <Button variant="ghost" onClick={() => setValue({})}>{gt`Reset to settings`}</Button>
        <Button
          disabled={!data || !!error}
          onClick={() => onApply(value, remember)}
        >{gt`Apply`}</Button>
      </DialogFooter>
    </DialogPopup>
  );
}
