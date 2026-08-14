import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CLIP_DURATIONS } from "@clipforge/shared";
import { api, ApiClientError } from "../lib/apiClient";

const ACCEPTED_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"];

function uploadWithProgress(url: string, file: File, contentType: string, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed: ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(file);
  });
}

export function UploadPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [durations, setDurations] = useState<number[]>([30, 60]);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<"idle" | "uploading" | "finalizing">("idle");
  const [error, setError] = useState<string | null>(null);

  const handleFiles = useCallback((files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (!ACCEPTED_TYPES.includes(f.type)) {
      setError("Unsupported file type. Please upload an MP4, MOV, WebM, or MKV file.");
      return;
    }
    setError(null);
    setFile(f);
  }, []);

  function toggleDuration(d: number) {
    setDurations((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  async function startUpload() {
    if (!file || durations.length === 0) return;
    setError(null);
    setStage("uploading");
    try {
      const initRes = await api.post<{ video: { id: string }; uploadUrl: string }>("/videos/initiate-upload", {
        fileName: file.name,
        fileSizeBytes: file.size,
        mimeType: file.type,
        targetDurations: durations,
      });

      await uploadWithProgress(initRes.uploadUrl, file, file.type, setProgress);

      setStage("finalizing");
      await api.post(`/videos/${initRes.video.id}/complete-upload`, { targetDurations: durations });

      navigate(`/videos/${initRes.video.id}/processing`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Upload failed. Please try again.");
      setStage("idle");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Upload a video</h1>
        <p className="text-sm text-slate-400">
          We'll transcribe it, find the best moments, and generate short-form clips automatically.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition ${
          dragOver ? "border-brand-400 bg-brand-500/5" : "border-slate-700"
        }`}
      >
        <span className="text-4xl">📹</span>
        <p className="mt-3 text-sm text-slate-300">
          {file ? file.name : "Drag & drop your video, or click to browse"}
        </p>
        <p className="mt-1 text-xs text-slate-500">MP4, MOV, WebM, or MKV — up to several hours long</p>
        <label className="btn-secondary mt-4 cursor-pointer">
          Choose file
          <input
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>
      </div>

      <div className="card">
        <h2 className="mb-2 text-sm font-semibold">Target clip durations</h2>
        <div className="flex flex-wrap gap-2">
          {CLIP_DURATIONS.map((d) => (
            <button
              key={d}
              onClick={() => toggleDuration(d)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                durations.includes(d)
                  ? "border-brand-500 bg-brand-500/15 text-brand-300"
                  : "border-slate-700 text-slate-400 hover:bg-slate-800"
              }`}
            >
              {d}s
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {stage !== "idle" && (
        <div className="card">
          <p className="mb-2 text-sm text-slate-300">
            {stage === "uploading" ? `Uploading… ${progress}%` : "Finalizing upload…"}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-brand-500 transition-all"
              style={{ width: `${stage === "finalizing" ? 100 : progress}%` }}
            />
          </div>
        </div>
      )}

      <button
        onClick={startUpload}
        disabled={!file || durations.length === 0 || stage !== "idle"}
        className="btn-primary w-full"
      >
        {stage === "idle" ? "Start processing" : "Uploading..."}
      </button>
    </div>
  );
}
