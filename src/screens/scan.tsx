"use client";
import { useEffect, useRef, useState } from "react";
import { Dialog, Help, Icon } from "./parts";

const reader = () => import("jsqr").then((m) => m.default);
type Picture = { source: CanvasImageSource; width: number; height: number };

/** Looks for a QR code. Large pictures are tried at a few sizes, since a small code gets lost in a big photo. */
async function find({ source, width, height }: Picture, sizes: number[]) {
  const read = await reader();
  const canvas = document.createElement("canvas");
  for (const size of sizes) {
    const by = Math.min(1, size / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * by));
    canvas.height = Math.max(1, Math.round(height * by));
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    // Codes without a background would otherwise be black on black.
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
    const text = read(data, canvas.width, canvas.height)?.data;
    if (text) return text;
  }
  return null;
}

const NO_CAMERA: Record<string, string> = {
  NotAllowedError: "The camera is blocked for this page. Allow it in your browser, or upload a picture of the QR code.",
  NotReadableError: "Another app is using the camera. Close it, or upload a picture of the QR code.",
};

function Camera({ onRead, onClose, upload }: { onRead: (text: string) => string | null; onClose: () => void; upload: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  const [on, setOn] = useState(false);
  const read = useRef(onRead);
  read.current = onRead;
  useEffect(() => {
    let live = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      const v = video.current;
      if (!live || !v) return;
      if (v.videoWidth) {
        const text = await find({ source: v, width: v.videoWidth, height: v.videoHeight }, [800]).catch(() => null);
        if (!live) return;
        if (text) {
          const wrong = read.current(text);
          if (!wrong) return;
          setProblem(wrong);
        }
      }
      timer = setTimeout(look, 150);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        });
        if (!live) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        await video.current!.play();
        setOn(true);
        void look();
      } catch (e) {
        if (live) setProblem(NO_CAMERA[(e as Error).name] ?? "We found no camera here. Upload a picture of the QR code.");
      }
    })();
    return () => {
      live = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <Dialog title="Scan QR" onClose={onClose}>
      <div className={on ? "camera on" : "camera"} hidden={!on && !!problem}>
        <video ref={video} muted playsInline aria-label="What your camera sees" />
        <i aria-hidden="true" />
      </div>
      <div className={problem ? "say bad" : "say"} role="status">
        {problem || (on ? "Hold the QR code inside the frame." : "Opening your camera…")}
      </div>
      <button type="button" className="btn" onClick={upload}>
        Upload QR image
      </button>
    </Dialog>
  );
}

/** Two more ways to fill a field: the camera, or a picture of a QR code. `onRead` answers with what is wrong. */
export function ScanButtons({ what, onRead }: { what: string; onRead: (text: string) => string | null }) {
  const [camera, setCamera] = useState(false);
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const upload = () => {
    setCamera(false);
    file.current?.click();
  };
  const open = async (picture?: File) => {
    if (!picture) return;
    setProblem("");
    try {
      const image = await createImageBitmap(picture);
      const text = await find({ source: image, width: image.width, height: image.height }, [1000, 500, 1800]);
      setProblem(text ? (onRead(text) ?? "") : "We found no QR code in that picture.");
    } catch {
      setProblem("We could not open that picture. Try a screenshot of the QR code.");
    }
  };
  return (
    <div className="scan" role="group" aria-label={`QR code for the ${what}`}>
      <button
        type="button"
        onClick={() => {
          setProblem("");
          setCamera(true);
        }}
      >
        <Icon k="qr" />
        Scan QR
      </button>
      <button type="button" onClick={upload}>
        <Icon k="image" />
        Upload QR image
      </button>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        aria-label={`Picture of the QR code for the ${what}`}
        onChange={(e) => {
          void open(e.target.files?.[0]);
          // The same picture can be picked again.
          e.target.value = "";
        }}
      />
      {problem && (
        <div className="say bad" role="status">
          <Help text={problem} action="Pick another" act={upload} />
        </div>
      )}
      {camera && (
        <Camera
          upload={upload}
          onClose={() => setCamera(false)}
          onRead={(text) => {
            const wrong = onRead(text);
            if (!wrong) setCamera(false);
            return wrong;
          }}
        />
      )}
    </div>
  );
}
