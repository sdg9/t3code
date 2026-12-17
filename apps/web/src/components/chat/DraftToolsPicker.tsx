import { randomUUID } from "~/lib/utils";
import { useAtomValue } from "@effect/atom-react";
import {
  AuthProvidersManageScope,
  type ThreadToolOverrides,
  type ScopedProjectRef,
  type ScopedThreadRef,
  type AgentToolsList,
} from "@t3tools/contracts";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/shell";
import { isT3McpServer, threadToolOverridesEqual } from "@t3tools/shared/agentTools";
import { useGT } from "gt-react";
import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { useProject, useQuietThreadShellSelector } from "~/state/entities";
import { useEnvironmentScope } from "~/state/session";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { Button, InlineButton } from "../ui/button";
import { Select, SelectTrigger, SelectPopup, SelectItem } from "../ui/select";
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
import { resolveChoice, useToolDefaults } from "./draftToolOptions";

export function DraftToolsPicker({
  draftId,
  project,
}: {
  draftId: DraftId;
  project: ScopedProjectRef;
}) {
  const current = useComposerDraftStore((s) => s.getDraftSession(draftId)?.toolOverrides);
  return (
    <Picker
      project={project}
      current={current}
      apply={async (toolOverrides) => {
        useComposerDraftStore.getState().setDraftThreadContext(draftId, { toolOverrides });
        return true;
      }}
    />
  );
}

export function ThreadToolsPicker({
  thread,
  project,
}: {
  thread: ScopedThreadRef;
  project: ScopedProjectRef;
}) {
  const current = useQuietThreadShellSelector(thread, (s) => s?.source.toolOverrides);
  const busy = useQuietThreadShellSelector(thread, (s) => threadRuntimeIsActive(s?.runtime));
  const change = useOrchestrationCommand(threadEnvironment.setToolOverrides);
  return (
    <Picker
      project={project}
      current={current ?? {}}
      thread={thread}
      busy={busy}
      apply={async (toolOverrides) => {
        const result = await change({
          environmentId: thread.environmentId,
          input: { threadId: thread.threadId, toolOverrides },
        });
        return result._tag === "Success";
      }}
    />
  );
}

interface PickerProps {
  project: ScopedProjectRef;
  thread?: ScopedThreadRef;
  busy?: boolean;
  current: ThreadToolOverrides | undefined;
  apply: (tools: ThreadToolOverrides) => Promise<boolean>;
}

function Picker(props: PickerProps) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const defaults = useToolDefaults(props.project);
  const current = props.current ?? defaults.defaults;
  const count = Object.values(current).reduce(
    (total, group) => total + Object.keys(group).length,
    0,
  );
  const profile = defaults.library.profiles.find((p) => threadToolOverridesEqual(p.tools, current));
  return (
    <>
      {props.thread ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={gt`Skills & MCP`}
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontalIcon />
        </Button>
      ) : (
        <div className="pointer-events-auto mt-2 text-sm">
          <InlineButton tone="muted" onClick={() => setOpen(true)}>
            <SlidersHorizontalIcon className="mr-1.5 inline size-3.5" aria-hidden />
            {gt`Skills & MCP`}
            {(profile || count > 0) && (
              <span className="ml-1.5 inline-block max-w-44 truncate align-bottom text-primary">
                · {profile?.name ?? count}
              </span>
            )}
          </InlineButton>
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <ToolsEditor
            {...props}
            defaults={defaults}
            initial={current}
            close={() => setOpen(false)}
          />
        )}
      </Dialog>
    </>
  );
}

function ToolsEditor({
  project,
  thread,
  initial,
  defaults,
  apply,
  close,
  busy,
}: PickerProps & {
  initial: ThreadToolOverrides;
  defaults: ReturnType<typeof useToolDefaults>;
  close: () => void;
}) {
  const gt = useGT();
  const { environmentId, projectId } = project;
  const [value, setValue] = useState(initial);
  const [original] = useState(defaults.library);
  const [library, setLibrary] = useState(original);
  const [profileId, setProfileId] = useState(
    library.profiles.find((p) => threadToolOverridesEqual(p.tools, initial))?.id ?? "",
  );
  const selected = library.profiles.find((p) => p.id === profileId);
  const [name, setName] = useState<string | null>(null);
  const [scope, setScope] = useState("thread");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [section, setSection] = useState<keyof AgentToolsList>("skills");
  const { data, error, refresh } = useEnvironmentQuery(
    serverEnvironment.toolsList({
      environmentId,
      input: thread ? { threadId: thread.threadId } : { projectId },
    }),
  );
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId));
  const names = new Map(
    (providers ?? []).map((p) => [p.instanceId, p.displayName ?? p.instanceId]),
  );
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const manage = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const native = useEnvironmentQuery(
    manage ? serverEnvironment.agentMcpServers({ environmentId, input: {} }) : null,
  );
  const root = useProject(project)?.workspaceRoot;
  const home = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.homeDirectory,
  );
  const localServers = new Map<string, string>();
  if (settings)
    for (const server of native.data?.servers ?? []) {
      if (
        isT3McpServer(settings, server.name) ||
        settings.disabledAgentMcpServers.includes(server.name)
      )
        continue;
      const agents = server.sources
        .filter(
          (s) =>
            !s.disabled &&
            (!s.project ||
              s.project === root ||
              (home && s.project.startsWith("~/") && home + s.project.slice(1) === root)) &&
            (s.driver === "claudeAgent" || s.driver === "codex"),
        )
        .map((s) => s.agent);
      if (agents.length && server.name.trim()) localServers.set(server.name, agents.join(", "));
    }
  const skills = (data?.skills ?? []).map((row) => ({
    ...row,
    key: "skills" as const,
    detail: row.providers.map((id) => names.get(id) ?? id).join(", "),
  }));
  const servers = [
    ...(data?.mcpServers ?? []).map((row) => ({
      ...row,
      key: "mcpServers" as const,
      detail: row.summary,
    })),
    ...Array.from(localServers, ([name, detail]) => ({
      name,
      detail,
      key: "agentMcpServers" as const,
      settingsEnabled: true,
    })),
  ];
  const rows = section === "skills" ? skills : servers;
  type Row = (typeof rows)[number];
  const needle = search.trim().toLowerCase();
  const visible = rows.filter((row) => row.name.toLowerCase().includes(needle));
  function enabled(row: Row) {
    const overrides = value[row.key];
    return overrides && Object.hasOwn(overrides, row.name)
      ? overrides[row.name]!
      : row.settingsEnabled;
  }
  function change(items: ReadonlyArray<Row>, on: boolean) {
    const next = {
      skills: new Map(Object.entries(value.skills ?? {})),
      mcpServers: new Map(Object.entries(value.mcpServers ?? {})),
      agentMcpServers: new Map(Object.entries(value.agentMcpServers ?? {})),
    };
    for (const item of items) {
      if (on === item.settingsEnabled) next[item.key].delete(item.name);
      else if (item.key === "agentMcpServers") next.agentMcpServers.set(item.name, false);
      else next[item.key].set(item.name, on);
    }
    if (!selected) setProfileId("");
    if (scope === "inherit") setScope("thread");
    setValue({
      skills: Object.fromEntries(next.skills),
      mcpServers: Object.fromEntries(next.mcpServers),
      agentMcpServers: Object.fromEntries(next.agentMcpServers),
    });
  }
  function choose(id: string) {
    setName(null);
    if (scope === "inherit" && id !== "global") setScope("thread");
    setProfileId(id);
    const profile = library.profiles.find((p) => p.id === id);
    if (profile) setValue(profile.tools);
    else if (id === "global") setValue(resolveChoice(library, null));
    else if (id === "project") setValue(resolveChoice(library, defaults.choice));
    else if (id === "settings") setValue({});
    else {
      const patterns: Record<string, RegExp> = {
        aws: /^(aws-|amazon-bedrock)/i,
        game: /game|meshy|3d|asset-library|board|character|traversal/i,
        t3: /t3-|council|file-pr|babysit-pr|contribution-triage|full-send|full-stop|sol-loop|leaving-pr-comments/i,
      };
      setValue({
        skills: Object.fromEntries(
          skills.map((s) => [s.name, patterns[id]?.test(s.name) ?? false]),
        ),
        mcpServers: Object.fromEntries((data?.mcpServers ?? []).map((s) => [s.name, false])),
        agentMcpServers: Object.fromEntries(
          Array.from(localServers.keys(), (n) => [n, false as const]),
        ),
      });
    }
  }
  const changed = selected && !threadToolOverridesEqual(selected.tools, value);
  const scopes = [
    { id: "thread", label: gt`This thread` },
    { id: "project", label: gt`Project default` },
    { id: "global", label: gt`Global default` },
    { id: "inherit", label: gt`Use global default` },
  ];
  const picks = [
    { id: "settings", name: gt`Reset to settings` },
    { id: "project", name: gt`Project default` },
    { id: "global", name: gt`Global default` },
    ...library.profiles,
    { id: "minimal", name: gt`Minimal` },
    { id: "game", name: gt`Game development` },
    { id: "aws", name: "AWS" },
    { id: "t3", name: "T3 Development" },
  ];
  async function commit() {
    setSaving(true);
    const tools = scope === "inherit" ? resolveChoice(library, null) : value;
    if (!(await apply(tools))) {
      setSaving(false);
      return;
    }
    const choice = selected && !changed ? selected.id : value;
    if (library !== original || scope === "global")
      defaults.saveLibrary(scope === "global" ? { ...library, default: choice } : library);
    if (scope === "project") defaults.saveChoice(choice);
    if (scope === "inherit") defaults.saveChoice(null);
    close();
  }
  return (
    <DialogPopup className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{gt`Skills & MCP`}</DialogTitle>
        <DialogDescription>{gt`Profiles stay on this device. Global defaults apply across projects on this machine.`}</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        {name === null ? (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Select
                disabled={!data || (manage && native.isPending)}
                value={profileId}
                onValueChange={(id) => {
                  if (id) choose(id);
                }}
              >
                <SelectTrigger aria-label={gt`Profile`}>
                  <span className="truncate">
                    {picks.find((p) => p.id === profileId)?.name ?? gt`Custom`}
                    {changed ? " *" : ""}
                  </span>
                </SelectTrigger>
                <SelectPopup>
                  {picks.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
            <Button size="xs" variant="outline" onClick={() => setName("")}>{gt`Save as…`}</Button>
            {selected &&
              (changed ? (
                <Button
                  size="xs"
                  onClick={() =>
                    setLibrary({
                      ...library,
                      profiles: library.profiles.map((p) =>
                        p.id === selected.id ? { ...p, tools: value } : p,
                      ),
                    })
                  }
                >{gt`Update`}</Button>
              ) : (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setLibrary({
                      ...library,
                      profiles: library.profiles.filter((p) => p.id !== selected.id),
                      default: library.default === selected.id ? {} : library.default,
                    });
                    setProfileId("");
                  }}
                >{gt`Delete`}</Button>
              ))}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Input
              aria-label={gt`Profile name`}
              placeholder={gt`Profile name`}
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button size="sm" variant="ghost" onClick={() => setName(null)}>{gt`Cancel`}</Button>
            <Button
              size="sm"
              disabled={
                !name.trim() ||
                library.profiles.some((p) => p.name.toLowerCase() === name.trim().toLowerCase())
              }
              onClick={() => {
                const id = randomUUID();
                setLibrary({
                  ...library,
                  profiles: [...library.profiles, { id, name: name.trim(), tools: value }],
                });
                setName(null);
                setProfileId(id);
              }}
            >{gt`Save`}</Button>
          </div>
        )}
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
                  {(key === "skills" ? skills : servers).filter(enabled).length}/
                  {(key === "skills" ? skills : servers).length}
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
                  <span className="block truncate text-xs text-muted-foreground">{row.detail}</span>
                </span>
                <Switch
                  size="sm"
                  aria-label={row.name}
                  checked={enabled(row)}
                  onCheckedChange={(on) => change([row], on)}
                />
              </label>
            ))
          )}
        </div>
        {section === "mcpServers" && native.error && <p role="alert">{native.error}</p>}
        {busy && (
          <p className="text-sm text-muted-foreground">{gt`Wait for the current turn to finish.`}</p>
        )}
      </DialogPanel>
      <DialogFooter>
        <div className="min-w-0 flex-1">
          <Select
            value={scope}
            onValueChange={(id) => {
              if (id) {
                setScope(id);
                if (id === "inherit") choose("global");
              }
            }}
          >
            <SelectTrigger aria-label={gt`Apply to`}>
              {scopes.find((s) => s.id === scope)?.label}
            </SelectTrigger>
            <SelectPopup>
              {scopes.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
        <Button
          disabled={!data || !!error || saving || busy || name !== null}
          onClick={() => void commit()}
        >{gt`Apply`}</Button>
      </DialogFooter>
    </DialogPopup>
  );
}
