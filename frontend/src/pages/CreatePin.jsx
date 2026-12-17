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
      className={`min-h-screen flex items-center justify-center p-4 ${
        darkMode ? "bg-gray-950" : "bg-gray-100"
      }`}
    >
      <div
        className={`p-8 rounded-2xl shadow-md w-full max-w-md border ${
          darkMode
            ? "bg-gray-900 border-gray-800 text-gray-100"
            : "bg-white border-transparent text-gray-800"
        }`}
      >
        <h2 className="text-2xl font-bold text-center mb-6">
          Create a New Pin
        </h2>

        {error && (
          <p className="text-red-500 text-sm mb-4 text-center">{error}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Pin Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 ${
              darkMode
                ? "bg-gray-800 border-gray-700 text-white placeholder-gray-400"
                : "bg-white border-gray-300 text-gray-900"
            }`}
          />

          <HashtagAutocompleteTextarea
            placeholder="Description"
            value={description}
            onChange={setDescription}
            rows="3"
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 ${
              darkMode
                ? "bg-gray-800 border-gray-700 text-white placeholder-gray-400"
                : "bg-white border-gray-300 text-gray-900"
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
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${
                uploadMode === "url"
                  ? "bg-red-600 text-white border-red-600"
                  : darkMode
                  ? "bg-gray-800 text-gray-300 border-gray-700"
                  : "bg-gray-100 text-gray-700 border-gray-300"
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
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${
                uploadMode === "file"
                  ? "bg-red-600 text-white border-red-600"
                  : darkMode
                  ? "bg-gray-800 text-gray-300 border-gray-700"
                  : "bg-gray-100 text-gray-700 border-gray-300"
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
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 ${
                darkMode
                  ? "bg-gray-800 border-gray-700 text-white placeholder-gray-400"
                  : "bg-white border-gray-300 text-gray-900"
              }`}
            />
          ) : (
            <div>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                required={!imageUrl}
                className={`w-full px-3 py-2 border rounded-lg text-sm file:mr-3 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-red-600 file:text-white hover:file:bg-red-700 ${
                  darkMode
                    ? "bg-gray-800 border-gray-700 text-gray-300"
                    : "bg-white border-gray-300 text-gray-700"
                }`}
              />
              <p
                className={`text-[11px] mt-1 ${
                  darkMode ? "text-gray-400" : "text-gray-500"
                }`}
              >
                Max size: 7 MB (JPG, PNG, WEBP)
              </p>
              {processingImage && (
                <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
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
            <div className="rounded-lg overflow-hidden border border-gray-300 dark:border-gray-700 max-h-48 flex justify-center bg-black/5">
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
            className="w-full bg-red-600 text-white py-2 rounded-lg font-semibold hover:bg-red-700 transition"
          >
            {processingImage ? "Optimizing image…" : "Publish Pin"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default CreatePin;