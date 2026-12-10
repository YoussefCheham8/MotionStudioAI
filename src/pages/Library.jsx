import React, { useEffect, useState } from "react";
import { api } from "../api";
import { DownloadIcon, FilmIcon, FolderIcon, GridIcon, PlayIcon, RefreshIcon, TrashIcon } from "../icons";
import { fmtBytes, fmtDate, fmtDuration } from "../format";

export default function Library({ outputs, refresh, notify }) {
  const [active, setActive] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const reload = async () => {
    setLoading(true);
    await refresh();
    setTimeout(() => setLoading(false), 350);
  };

  const remove = async (item) => {
    await api.deleteOutput(item.file);
    setPendingDelete(null);
    await refresh();
    notify("Render deleted", "warn");
  };

  return (
    <div className="library">
      <div className="page-actions">
        <div className="page-actions-text">
          <strong>{outputs.length} render{outputs.length === 1 ? "" : "s"}</strong>
          <span>Stored in your local model workspace, never uploaded.</span>
        </div>
        <div className="page-actions-btns">
          <button className="ghost-btn" onClick={reload}>
            <RefreshIcon size={15} className={loading ? "spin-once" : ""} /> Refresh
          </button>
          <button
            className="ghost-btn"
            onClick={async () => {
              const first = outputs[0];
              if (first) api.reveal(first.file);
            }}
            disabled={!outputs.length}
          >
            <FolderIcon size={15} /> Open folder
          </button>
        </div>
      </div>

      {outputs.length === 0 ? (
        <div className="empty-state card">
          <span className="empty-icon">
            <GridIcon size={30} />
          </span>
          <h3>No renders yet</h3>
          <p>Your generated motion videos will be collected here with their settings and seed.</p>
        </div>
      ) : (
        <div className="library-grid">
          {outputs.map((item) => (
            <article className="card render-card" key={item.file}>
              <button className="render-thumb" onClick={() => setActive(item)} type="button">
                {item.thumb ? (
                  <img src={item.thumb} alt="" />
                ) : (
                  <video src={item.url} muted preload="metadata" />
                )}
                <span className="render-play">
                  <PlayIcon size={18} />
                </span>
                <span className="render-duration">{fmtDuration(item.duration)}</span>
              </button>
              <div className="render-body">
                <div className="render-title">
                  <strong>{item.title || item.file}</strong>
                  <span>{fmtDate(item.createdAt)}</span>
                </div>
                <div className="render-tags">
                  {item.width ? <span>{item.width}×{item.height}</span> : null}
                  {item.frames ? <span>{item.frames} frames</span> : null}
                  {item.fps ? <span>{Number(item.fps).toFixed(0)} fps</span> : null}
                  {item.size ? <span>{fmtBytes(item.size)}</span> : null}
                  {item.settings?.steps ? <span>{item.settings.steps} steps</span> : null}
                  {item.settings?.seed ? <span>seed {item.settings.seed}</span> : null}
                </div>
              </div>
              <div className="render-actions">
                <button
                  className="icon-btn"
                  title="Export MP4"
                  onClick={async () => {
                    const res = await api.exportOutput(item.file);
                    if (res?.path) notify("Exported to " + res.path);
                  }}
                >
                  <DownloadIcon size={15} />
                </button>
                <button className="icon-btn" title="Show in folder" onClick={() => api.reveal(item.file)}>
                  <FolderIcon size={15} />
                </button>
                <button className="icon-btn danger" title="Delete" onClick={() => setPendingDelete(item)}>
                  <TrashIcon size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {active && (
        <div className="lightbox" onClick={() => setActive(null)}>
          <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <video src={active.url} controls autoPlay loop playsInline />
            <div className="lightbox-bar">
              <div>
                <strong>{active.title || active.file}</strong>
                <span>
                  {active.width}×{active.height} · {active.frames} frames · {fmtDuration(active.duration)} ·{" "}
                  {fmtBytes(active.size)}
                </span>
              </div>
              <div className="lightbox-actions">
                <button
                  className="ghost-btn small"
                  onClick={async () => {
                    const res = await api.exportOutput(active.file);
                    if (res?.path) notify("Exported MP4");
                  }}
                >
                  <DownloadIcon size={14} /> Export
                </button>
                <button className="ghost-btn small" onClick={() => api.reveal(active.file)}>
                  <FolderIcon size={14} /> Folder
                </button>
                <button className="ghost-btn small" onClick={() => setActive(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div className="modal-backdrop" onClick={() => setPendingDelete(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Delete this render?</h3>
            <p>
              <strong>{pendingDelete.title || pendingDelete.file}</strong> and its metadata will be removed from disk.
            </p>
            <div className="modal-actions">
              <button className="ghost-btn" onClick={() => setPendingDelete(null)}>
                Keep
              </button>
              <button className="danger-btn" onClick={() => remove(pendingDelete)}>
                <TrashIcon size={15} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
