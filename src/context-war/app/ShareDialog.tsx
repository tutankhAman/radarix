import { X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Packet } from "../types";
import { shareURL } from "../ui/workspace";

export function ShareDialog({
  packet,
  close,
}: {
  packet: Packet;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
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
                setMessage("Link copied");
              } catch {
                setMessage("Select and copy the link above.");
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
