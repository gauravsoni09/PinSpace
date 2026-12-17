import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_URL from "../services/api";
import { getLocalStorageItem } from "../services/storage";
import HashtagAutocompleteTextarea from "../components/HashtagAutocompleteTextarea";

function formatFileSize(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Unable to read image"));
    reader.readAsDataURL(blob);
  });
}

async function compressImage(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const width = Math.min(bitmap.width, 1080);
    const height = Math.round(bitmap.height * (width / bitmap.width));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable");
    context.drawImage(bitmap, 0, 0, width, height);

    const compressed = await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.75);
    });
    if (!compressed || compressed.size >= file.size) {
      return { blob: file, compressed: false };
    }
    return { blob: compressed, compressed: true };
  } catch {
    return { blob: file, compressed: false };
  } finally {
    bitmap?.close();
  }
}

function CreatePin({ onPinCreated, darkMode }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [uploadMode, setUploadMode] = useState("url");
  const [error, setError] = useState("");
  const [uploadNote, setUploadNote] = useState("");
  const [processingImage, setProcessingImage] = useState(false);
  const uploadNoteTimer = useRef(null);
  const fileSelection = useRef(0);
  const navigate = useNavigate();

  useEffect(() => () => window.clearTimeout(uploadNoteTimer.current), []);

  async function handleFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (JPG, PNG, WEBP).");
      return;
    }

    // 7 MB limit (Base64 ke baad ~9.3 MB banta hai jo backend ke 10MB limit mein fit hota hai)
    if (file.size > 7 * 1024 * 1024) {
      setError("Image size must be under 7 MB for direct upload.");
      return;
    }

    setError("");
    setUploadNote("");
    setProcessingImage(true);
    const selection = ++fileSelection.current;
    try {
      const { blob, compressed } = await compressImage(file);
      const dataUrl = await readAsDataUrl(blob);
      if (selection !== fileSelection.current) return;
      setImageUrl(dataUrl);
      setUploadNote(
        compressed
          ? `Image optimized: ${formatFileSize(file.size)} -> ${formatFileSize(blob.size)}`
          : "Image kept at original size because compression would not reduce it."
      );
      window.clearTimeout(uploadNoteTimer.current);
      uploadNoteTimer.current = window.setTimeout(() => setUploadNote(""), 5000);
    } catch (readError) {
      if (selection === fileSelection.current) {
        console.error("Unable to process the selected image.", readError);
        setError("Unable to read this image. Please try another file.");
      }
    } finally {
      if (selection === fileSelection.current) setProcessingImage(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const token = getLocalStorageItem("token");
    let savedUser = null;
    try {
      savedUser = JSON.parse(getLocalStorageItem("user") || "null");
    } catch (error) {
      console.warn("Unable to parse the saved user from local storage.", error);
    }

    if (!token) {
      setError("Please login first to create a pin.");
      return;
    }

    if (!imageUrl) {
      setError("Please provide an image URL or select an image file.");
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/pins`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, description, imageUrl }),
      });

      const data = await res.json();

      if (res.ok) {
        const pinWithOwner = {
          ...data,
          user: data.user || savedUser?._id || savedUser?.id,
        };
        if (onPinCreated) onPinCreated(pinWithOwner);
        navigate("/");
      } else {
        setError(data.message || "Failed to create pin");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    }
  }

  return (
    <div
      className={`flex min-h-screen items-center justify-center p-4 ${
        darkMode
          ? "bg-linear-to-br from-zinc-950 via-zinc-950 to-red-950/20"
          : "bg-linear-to-br from-zinc-100 via-white to-rose-50"
      }`}
    >
      <div
        className={`w-full max-w-lg rounded-3xl border p-5 shadow-[0_28px_90px_-42px_rgba(24,24,27,0.28)] ring-1 ring-black/5 sm:p-8 ${
          darkMode
            ? "border-zinc-800 bg-zinc-900/95 text-zinc-100 ring-white/5"
            : "border-white/80 bg-white/90 text-zinc-900"
        }`}
      >
        <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.18em] text-red-600 dark:text-red-400">
          Share something good
        </p>
        <h2 className="mb-2 text-center text-2xl font-bold tracking-tight">
          Create a New Pin
        </h2>
        <p className="mb-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
          Add an image and a few details to share it with the community.
        </p>

        {error && (
          <p role="alert" className={`mb-4 rounded-xl border px-3.5 py-3 text-center text-sm ${
            darkMode
              ? "border-red-900 bg-red-950/40 text-red-300"
              : "border-red-200 bg-red-50 text-red-700"
          }`}>{error}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Pin Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className={`min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 ${
              darkMode
                ? "border-zinc-700 bg-zinc-800 text-zinc-100 placeholder:text-zinc-400"
                : "border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400"
            }`}
          />

          <HashtagAutocompleteTextarea
            placeholder="Description"
            value={description}
            onChange={setDescription}
            rows="3"
            className={`min-h-28 w-full rounded-xl border px-3.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 ${
              darkMode
                ? "border-zinc-700 bg-zinc-800 text-zinc-100 placeholder:text-zinc-400"
                : "border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400"
            }`}
          />

          {/* Switch between URL and Local Device File */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setUploadMode("url");
                setImageUrl("");
                setError("");
              }}
              className={`flex min-h-10 flex-1 items-center justify-center rounded-xl border px-2 py-2 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-red-500 ${
                uploadMode === "url"
                  ? "bg-red-600 text-white border-red-600"
                  : darkMode
                  ? "border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                  : "border-zinc-300 bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              🔗 Paste Image URL
            </button>

            <button
              type="button"
              onClick={() => {
                setUploadMode("file");
                setImageUrl("");
                setError("");
              }}
              className={`flex min-h-10 flex-1 items-center justify-center rounded-xl border px-2 py-2 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-red-500 ${
                uploadMode === "file"
                  ? "bg-red-600 text-white border-red-600"
                  : darkMode
                  ? "border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                  : "border-zinc-300 bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              📁 Upload from Device
            </button>
          </div>

          {uploadMode === "url" ? (
            <input
              type="url"
              placeholder="Image URL (https://...)"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              required
              className={`min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 ${
                darkMode
                  ? "border-zinc-700 bg-zinc-800 text-zinc-100 placeholder:text-zinc-400"
                  : "border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400"
              }`}
            />
          ) : (
            <div>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                required={!imageUrl}
                className={`min-h-11 w-full rounded-xl border px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:px-3 file:py-1 file:text-xs file:font-semibold file:bg-red-600 file:text-white hover:file:bg-red-700 ${
                  darkMode
                    ? "border-zinc-700 bg-zinc-800 text-zinc-300"
                    : "border-zinc-300 bg-white text-zinc-700"
                }`}
              />
              <p
                className={`text-[11px] mt-1 ${
                  darkMode ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                Max size: 7 MB (JPG, PNG, WEBP)
              </p>
              {processingImage && (
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Optimizing image…
                </p>
              )}
              {uploadNote && !processingImage && (
                <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400" role="status">
                  {uploadNote}
                </p>
              )}
            </div>
          )}

          {/* Live Image Preview */}
          {imageUrl && (
            <div className="flex max-h-48 justify-center overflow-hidden rounded-xl border border-zinc-300 bg-black/5 dark:border-zinc-700">
              <img
                src={imageUrl}
                alt="Preview"
                className="max-h-48 object-contain"
              />
            </div>
          )}

          {/* Uploader Content Warning */}
          <div
            className={`p-3 rounded-lg text-xs border ${
              darkMode
                ? "bg-amber-950/40 border-amber-800 text-amber-300"
                : "bg-amber-50 border-amber-300 text-amber-800"
            }`}
          >
            ⚠️ <strong>Content Warning:</strong> Uploading any type of sexual,
            explicit, or NSFW content is strictly not allowed on PinSpace.
          </div>

          <button
            type="submit"
            disabled={processingImage}
            className="min-h-11 w-full rounded-xl bg-linear-to-r from-red-600 to-rose-600 py-2.5 font-semibold text-white shadow-md shadow-red-600/15 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {processingImage ? "Optimizing image…" : "Publish Pin"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default CreatePin;