import {
  ArrowLeft,
  ArrowUpRight,
  Braces,
  BriefcaseBusiness,
  FileQuestion,
  History,
  LayoutDashboard,
  Plus,
  UserRound,
  X,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { ImportCases } from "../import/ImportCases";
import { checkResponse, step, type Workflow } from "../import/workflow";
import type { Packet } from "../types";
import { CaseList, Dashboard, type Filter } from "./Dashboard";
import { ReviewPane } from "./ReviewPane";
import {
  type Entry,
  evaluate,
  historyStore,
  readLink,
  sampleHistory,
  shareURL,
} from "./workspace";
import "./style.css";

const Evaluation = lazy(() =>
  import("../evaluation/Evaluation").then((m) => ({ default: m.Evaluation })),
);
type Section =
  | "dashboard"
  | "cases"
  | "history"
  | "pending"
  | "evaluation"
  | "workspace"
  | "review";
type Route = {
  view: Section;
  mine: boolean;
  filter?: Filter;
  key?: string;
  back?: boolean;
  batchKeys?: string[] | undefined;
};
type Import = {
  initialPacket?: Packet;
  initialFiles?: File[];
  initialJSON?: string;
};
const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["cases", "Cases", BriefcaseBusiness],
  ["pending", "In review", FileQuestion],
  ["history", "History", History],
  ["workspace", "Workspace", UserRound],
] as const;
function current(): Route {
  return history.state?.radarix ?? { view: "dashboard", mine: false };
}
function Share({ packet, close }: { packet: Packet; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, set] = useState("");
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  let url = "";
  try {
    url = shareURL(packet, location.origin);
  } catch {}
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="share-dialog"
      aria-label="Share case"
    >
      <div className="card-title">
        <h2>Share case</h2>
        <button
          type="button"
          className="round-btn"
          aria-label="Close"
          onClick={close}
        >
          <X size={17} />
        </button>
      </div>
      {url ? (
        <>
          <p>
            Anyone with this link can read the complete packet. Share fictional
            records only. Recipients can review the input before running it.
          </p>
          <input
            aria-label="Case link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            className="ink-btn"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                set("Link copied");
              } catch {
                set("Select and copy the link above.");
              }
            }}
          >
            Copy link
          </button>
          <p role="status">{message}</p>
        </>
      ) : (
        <p>
          This packet is too large for a link. Export it from the review
          instead.
        </p>
      )}
    </dialog>
  );
}

function App() {
  const [samples] = useState(sampleHistory);
  const [saved, setSaved] = useState<Entry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [route, setRoute] = useState<Route>(current);
  const [modal, show] = useState<Import>();
  const [sharing, setSharing] = useState<Packet>();
  const [notice, warn] = useState("");
  const [failure, fail] = useState("");
  const [progress, progressText] = useState("");
  const [active, setActive] = useState<Entry>();
  const task = useRef<AbortController>(undefined);
  const [retry, retryWith] = useState<Packet>();
  const [previousList, keepList] = useState<Route>();
  const main = useRef<HTMLElement>(null);
  const { view, mine } = route;
  const items = mine ? saved : samples;
  const create = (files?: File[]) => show(files ? { initialFiles: files } : {});
  function move(next: Route, replace = false) {
    task.current?.abort();
    progressText("");
    fail("");
    setActive(undefined);
    show(undefined);
    setSharing(undefined);
    if (replace) history.replaceState({ radarix: next }, "", location.pathname);
    else history.pushState({ radarix: next }, "", location.pathname);
    setRoute(next);
  }
  function list(filter: Filter, replace = false) {
    const tab = filter.history
      ? "history"
      : filter.decision === "insufficient_info" && !filter.day
        ? "pending"
        : "cases";
    move({ view: tab, mine, filter }, replace);
  }
  useEffect(() => {
    let mounted = true;
    const freshVisit = !history.state?.radarix && !location.hash;
    historyStore()
      .then((data) => {
        if (!mounted) return;
        setSaved(data);
        if (
          freshVisit &&
          data.length &&
          current().view === "dashboard" &&
          !current().mine
        ) {
          const personal: Route = { view: "dashboard", mine: true };
          history.replaceState({ radarix: personal }, "", location.pathname);
          setRoute(personal);
        }
      })
      .catch(() =>
        warn(
          "Device storage is unavailable. Keep this tab open to retain your reviews.",
        ),
      )
      .finally(() => {
        if (mounted) setLoaded(true);
      });
    if (!history.state?.radarix)
      history.replaceState({ radarix: current() }, "", location.href);
    function link() {
      if (!location.hash.startsWith("#packet=")) return;
      try {
        show({ initialJSON: JSON.stringify(readLink(location.hash), null, 2) });
      } catch {
        warn("This case link is damaged. Paste the original JSON to continue.");
      }
      history.replaceState({ radarix: current() }, "", location.pathname);
    }
    function restore() {
      task.current?.abort();
      progressText("");
      fail("");
      show(undefined);
      setSharing(undefined);
      setActive(undefined);
      setRoute(current());
      link();
    }
    link();
    window.addEventListener("popstate", restore);
    return () => {
      mounted = false;
      task.current?.abort();
      window.removeEventListener("popstate", restore);
    };
  }, []);
  useEffect(() => {
    if (
      route.view === "cases" ||
      route.view === "pending" ||
      route.view === "history"
    )
      keepList(route);
    else if (route.view !== "review") keepList(undefined);
    if (route.view !== "review") return;
    if (!loaded && route.mine) return;
    const entry = (route.mine ? saved : samples).find(
      (e) => e.key === route.key,
    );
    if (!entry) {
      fail("This case is no longer available on this device.");
      return;
    }
    if (!entry.sample) {
      setActive(entry);
      return;
    }
    const controller = new AbortController();
    task.current = controller;
    progressText("Checking the full packet…");
    evaluate(entry.packet, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setActive({ ...entry, result });
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) progressText("");
      });
    return () => controller.abort();
  }, [route, saved, samples, loaded]);
  useEffect(() => {
    if (view !== "review" || route.key) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
      document.title = `Radarix · ${view === "dashboard" ? "Placement reviews" : view[0]?.toUpperCase() + view.slice(1)}`;
    }
  }, [view, route.key]);
  function open(entry: Entry) {
    move({ view: "review", key: entry.key, mine: !entry.sample, back: true });
  }
  async function ingest(packets: Packet[], flow?: Workflow) {
    const stop = () => controller.abort();
    const controller = new AbortController();
    task.current?.abort();
    task.current = controller;
    flow?.signal.addEventListener("abort", stop, { once: true });
    const entries: Entry[] = [];
    let done = 0;
    try {
      await step(flow, 1, async () => {
        for (let start = 0; start < packets.length; start += 4) {
          progressText(`Reviewing ${done} of ${packets.length} cases…`);
          entries.push(
            ...(await Promise.all(
              packets.slice(start, start + 4).map(async (packet, offset) => {
                const result = await evaluate(packet, controller.signal);
                done++;
                flow?.update(1, done);
                progressText(`Reviewed ${done} of ${packets.length} cases`);
                return {
                  packet,
                  result,
                  assistance: flow?.assistance?.[start + offset],
                  key: crypto.randomUUID(),
                  at: Date.now(),
                  sample: false,
                };
              }),
            )),
          );
        }
      });
      controller.signal.throwIfAborted();
      await step(flow, 2, async () => {
        for (const { packet, result } of entries) checkResponse(packet, result);
      });
      controller.signal.throwIfAborted();
      const stamp = Date.now();
      entries.forEach((e, i) => {
        e.at = stamp - i;
      });
      try {
        await step(flow, 3, () => historyStore(entries));
      } catch {
        warn(
          "Could not save on this device. Export these cases before closing this tab.",
        );
      }
      if (controller.signal.aborted) return;
      setSaved((prev) => [...entries, ...prev]);
      if (entries.length === 1 && entries[0]) {
        if (flow) move({ view: "review", mine: true, key: entries[0].key });
        else open(entries[0]);
      } else
        move({
          view: "cases",
          mine: true,
          batchKeys: entries.map((e) => e.key),
        });
    } catch (e) {
      controller.abort();
      throw e;
    } finally {
      flow?.signal.removeEventListener("abort", stop);
      if (task.current === controller) progressText("");
    }
  }
  function drill(packet: Packet) {
    retryWith(packet);
    ingest([packet]).catch((e) => {
      if (e.name !== "AbortError") fail(e.message);
    });
  }
  async function remove(item: Entry) {
    if (
      !confirm(
        `Delete ${item.packet.case_id} from this browser? This cannot be undone.`,
      )
    )
      return;
    try {
      await historyStore(undefined, item.key);
    } catch {
      warn("Could not confirm deletion from device storage.");
    }
    setSaved((prev) => prev.filter((e) => e.key !== item.key));
  }
  const isList = ["cases", "pending", "history"].includes(view);
  const switchMode = () => move({ view: "dashboard", mine: !mine });
  const boardRoute = isList ? route : previousList;
  return (
    <>
      <header className="app-head">
        <button
          type="button"
          aria-label="Radarix dashboard"
          className="home-link"
          aria-current={view === "dashboard" ? "page" : undefined}
          onClick={() => move({ view: "dashboard", mine })}
        >
          <img src="/radarix-icon.svg" width="30" height="30" alt="" />
          <span>Radarix</span>
        </button>
        <div>
          {view === "review" ? (
            <button
              type="button"
              className="head-link"
              onClick={() => create()}
            >
              <Plus size={17} aria-hidden="true" />
              New review
            </button>
          ) : (
            <button
              className="head-link"
              type="button"
              onClick={() =>
                show({
                  initialJSON: JSON.stringify(samples[0]?.packet, null, 2),
                })
              }
            >
              <Braces size={17} aria-hidden="true" />
              Paste JSON
            </button>
          )}
          <button
            className="head-link head-eval"
            aria-current={view === "evaluation" ? "page" : undefined}
            type="button"
            onClick={() => move({ view: "evaluation", mine })}
          >
            Evaluation{" "}
            <span aria-hidden="true">
              <ArrowUpRight size={16} />
            </span>
          </button>
        </div>
      </header>
      <div className="app-grid">
        <nav aria-label="Workspace" className="app-rail">
          {nav.map(([key, name, Icon]) => (
            <button
              key={key}
              className="rail-item"
              type="button"
              aria-label={name}
              title={name}
              aria-current={key === view ? "page" : undefined}
              onClick={() => {
                if (key === "pending") list({ decision: "insufficient_info" });
                else if (key === "history") list({ history: true });
                else move({ view: key, mine });
              }}
            >
              <Icon size={19} strokeWidth={1.7} />
              <span className="rail-text">{name}</span>
            </button>
          ))}
        </nav>
        <main ref={main} tabIndex={-1} className="min-w-0 outline-none">
          {notice && (
            <div role="status" className="app-message">
              {notice}
              <button
                className="message-action"
                type="button"
                onClick={() => warn("")}
              >
                Dismiss
              </button>
            </div>
          )}
          {view === "review" && (
            <div className="mb-4 flex justify-between items-center gap-2">
              <button
                type="button"
                className="text-btn"
                onClick={() =>
                  route.back
                    ? history.back()
                    : move({ view: "dashboard", mine })
                }
              >
                <ArrowLeft size={17} />
                {!route.back
                  ? "My workspace"
                  : previousList
                    ? "Back to cases"
                    : "Back"}
              </button>
              {active && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => show({ initialPacket: active.packet })}
                >
                  Edit original as copy
                </button>
              )}
            </div>
          )}
          {failure && (
            <div role="alert" className="app-message">
              {failure}
              <button
                type="button"
                onClick={() =>
                  view === "evaluation" && retry
                    ? drill(retry)
                    : move({ ...route }, true)
                }
              >
                Retry
              </button>
            </div>
          )}
          {progress && (
            <p className="app-message" role="status">
              {progress}
            </p>
          )}
          {view === "dashboard" && (
            <Dashboard
              items={items}
              open={open}
              sample={!mine}
              browse={list}
              create={create}
              switchMode={switchMode}
            />
          )}
          {boardRoute && (
            <div hidden={!isList}>
              <CaseList
                items={boardRoute.mine ? saved : samples}
                key={boardRoute.batchKeys?.[0] ?? String(boardRoute.mine)}
                {...(boardRoute.batchKeys
                  ? {
                      batchKeys: boardRoute.batchKeys,
                      onShowAll: () => move({ view: "cases", mine: true }),
                    }
                  : {})}
                open={open}
                browse={(filter) =>
                  boardRoute.batchKeys
                    ? move({ ...boardRoute, filter }, true)
                    : list(filter, true)
                }
                filter={boardRoute.filter ?? {}}
                remove={remove}
                create={create}
              />
            </div>
          )}
          {view === "review" && active && (
            <ReviewPane
              key={active.key}
              initial={active}
              onEvaluate={evaluate}
              onPaste={(packet) =>
                show({ initialJSON: JSON.stringify(packet, null, 2) })
              }
              onRevise={(initialPacket, initialFiles) =>
                show({ initialPacket, initialFiles })
              }
              onShare={setSharing}
            />
          )}
          {view === "evaluation" && (
            <Suspense fallback={<p role="status">Opening evaluation…</p>}>
              <Evaluation onOpen={drill} />
            </Suspense>
          )}
          {view === "workspace" && (
            <section className="surface board">
              <h1>Workspace</h1>
              <p className="my-4">
                You’re viewing {mine ? "your saved cases" : "the sample campus"}
                . Sample cases are fictional. Imported reviews stay in this
                browser until deleted. Use fictional data only. Meta reads
                uploaded images, scanned PDF pages and selected ambiguous
                records. Digital text is extracted locally.
              </p>
              <div className="flex flex-wrap gap-3">
                <button className="lime-btn" type="button" onClick={switchMode}>
                  {mine ? "View samples" : "Go to my workspace"}
                </button>
                <button
                  className="ink-btn"
                  type="button"
                  onClick={() => move({ view: "cases", mine: true })}
                >
                  My saved cases ({saved.length})
                </button>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => create()}
                >
                  New review
                </button>
              </div>
            </section>
          )}
        </main>
      </div>
      {modal && (
        <ImportCases
          {...modal}
          onImport={ingest}
          onClose={() => show(undefined)}
        />
      )}
      {sharing && (
        <Share packet={sharing} close={() => setSharing(undefined)} />
      )}
    </>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
