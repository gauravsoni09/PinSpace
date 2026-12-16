import { useState, useEffect } from "react";
import { Routes, Route, Link, useNavigate, useSearchParams } from "react-router-dom";
import Register from "./pages/Register";
import Login from "./pages/Login";
import CreatePin from "./pages/CreatePin";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import API_URL from "./services/api";

function App() {
  const [pins, setPins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPin, setSelectedPin] = useState(null);
  const [deletingPinId, setDeletingPinId] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("pinspace_dark") === "true";
  });

  const [likedPins, setLikedPins] = useState(() => {
    const saved = localStorage.getItem("pinspace_likes");
    return saved ? JSON.parse(saved) : {};
  });

  const [comments, setComments] = useState(() => {
    const saved = localStorage.getItem("pinspace_comments");
    return saved ? JSON.parse(saved) : {};
  });

  const [commentText, setCommentText] = useState("");
  const [copied, setCopied] = useState(false);

  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("user");
    return savedUser ? JSON.parse(savedUser) : null;
  });
  const navigate = useNavigate();

  useEffect(() => {
    const fetchPins = async () => {
      try {
        const res = await fetch(`${API_URL}/api/pins`);
        const data = await res.json();
        setPins(data);

        const sharedPinId = searchParams.get("pin");
        if (sharedPinId) {
          const foundPin = data.find((p) => p._id === sharedPinId);
          if (foundPin) setSelectedPin(foundPin);
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchPins();
  }, []);

  useEffect(() => {
    localStorage.setItem("pinspace_dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem("pinspace_likes", JSON.stringify(likedPins));
  }, [likedPins]);

  useEffect(() => {
    localStorage.setItem("pinspace_comments", JSON.stringify(comments));
  }, [comments]);

  function openPinModal(pin) {
    setSelectedPin(pin);
    setSearchParams({ pin: pin._id });
  }

  function closePinModal() {
    setSelectedPin(null);
    setSearchParams({});
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    navigate("/login");
  }

  function handlePinCreated(newPin) {
    setPins((prevPins) => [newPin, ...prevPins]);
  }

  function toggleLike(pinId) {
    if (!user) {
      alert("Please login first to like a pin!");
      return;
    }
    const userId = user._id || user.id || user.email;
    setLikedPins((prev) => {
      const currentLikes = Array.isArray(prev[pinId]) ? prev[pinId] : [];
      const alreadyLiked = currentLikes.includes(userId);
      return {
        ...prev,
        [pinId]: alreadyLiked
          ? currentLikes.filter((id) => id !== userId)
          : [...currentLikes, userId],
      };
    });
  }

  function isPinAuthor(pin) {
    if (!user || !pin) return false;
    const currentUserId = user._id || user.id;
    const owner = pin.createdBy || pin.user || pin.postedBy || pin.author || pin.authorId;
    const pinOwnerId =
      owner && typeof owner === "object" ? owner._id || owner.id : owner;

    return Boolean(
      currentUserId && pinOwnerId && String(currentUserId) === String(pinOwnerId)
    );
  }

  async function handleDeletePin(pin) {
    if (!window.confirm("Delete this pin?")) return;

    const token = localStorage.getItem("token");
    if (!token) {
      window.alert("Please log in again to delete this pin.");
      return;
    }

    setDeletingPinId(pin._id);
    try {
      const response = await fetch(`${API_URL}/api/pins/${pin._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        window.alert(data.message || "Failed to delete pin.");
        return;
      }

      setPins((currentPins) => currentPins.filter((item) => item._id !== pin._id));
      if (selectedPin?._id === pin._id) closePinModal();
    } catch (error) {
      console.error("Failed to delete pin:", error);
      window.alert("Could not delete pin. Please try again.");
    } finally {
      setDeletingPinId(null);
    }
  }

  function handleAddComment(e) {
    e.preventDefault();
    if (!commentText.trim() || !selectedPin) return;

    const newComment = {
      id: Date.now(),
      author: user ? user.username : "Guest",
      authorId: user ? user._id || user.id : null,
      text: commentText.trim(),
      pinned: false,
    };

    setComments((prev) => ({
      ...prev,
      [selectedPin._id]: [...(prev[selectedPin._id] || []), newComment],
    }));
    setCommentText("");
  }

  function handleDeleteComment(pinId, commentId) {
    setComments((prev) => ({
      ...prev,
      [pinId]: (prev[pinId] || []).filter((c) => c.id !== commentId),
    }));
  }

  function handleTogglePinComment(pinId, commentId) {
    setComments((prev) => ({
      ...prev,
      [pinId]: (prev[pinId] || []).map((c) =>
        c.id === commentId ? { ...c, pinned: !c.pinned } : c
      ),
    }));
  }

  function handleShare(pin) {
    const shareUrl = `${window.location.origin}/?pin=${pin._id}`;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleDownload(pin) {
    const safeName = (pin.title || "pinspace-image")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");

    try {
      if (pin.imageUrl.startsWith("data:image/")) {
        const mimeMatch = pin.imageUrl.match(/^data:image\/([a-zA-Z0-9+]+);/);
        const ext = mimeMatch ? mimeMatch[1].replace("jpeg", "jpg") : "png";
        const link = document.createElement("a");
        link.href = pin.imageUrl;
        link.download = `${safeName}.${ext}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }

      const response = await fetch(pin.imageUrl);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg";

      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${safeName}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(pin.imageUrl, "_blank", "noopener,noreferrer");
    }
  }

  if (loading) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center ${
          darkMode ? "bg-gray-950 text-gray-300" : "bg-gray-50 text-gray-500"
        }`}
      >
        <p className="text-lg">Loading pins...</p>
      </div>
    );
  }

  const currentPinComments = selectedPin
    ? [...(comments[selectedPin._id] || [])].sort(
        (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
      )
    : [];

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-300 ease-in-out ${
        darkMode ? "bg-gray-950 text-gray-100" : "bg-gray-50 text-gray-900"
      }`}
    >
      {/* Smart Header / Navbar */}
      <nav
        className={`shadow-sm px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10 border-b transition-colors duration-300 ease-in-out ${
          darkMode
            ? "bg-gray-900 border-gray-800"
            : "bg-white border-gray-200"
        }`}
      >
        <div className="flex items-center gap-3">
          <Link
            to="/"
            onClick={closePinModal}
            className="text-2xl font-bold text-red-600 tracking-tight"
          >
            PinSpace
          </Link>

          {/* Home Button */}
          <Link
            to="/"
            onClick={closePinModal}
            className={`px-3 py-1 rounded-full text-xs sm:text-sm font-semibold border transition ${
              darkMode
                ? "bg-gray-800 text-gray-200 border-gray-600 hover:bg-gray-700"
                : "bg-gray-100 text-gray-800 border-gray-300 hover:bg-gray-200"
            }`}
          >
            🏠 Home
          </Link>

          {/* Dark / Light Theme Toggle */}
          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            className={`px-3 py-1 rounded-full text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              darkMode
                ? "bg-gray-800 text-amber-300 border-gray-600 hover:bg-gray-700"
                : "bg-gray-100 text-gray-800 border-gray-300 hover:bg-gray-200"
            }`}
          >
            {darkMode ? "☀️ Light" : "🌙 Dark"}
          </button>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <span
            className={`text-sm hidden md:inline ${
              darkMode ? "text-gray-400" : "text-gray-500"
            }`}
          >
            Total Pins: {pins.length}
          </span>

          {user ? (
            <>
              <span
                className={`text-sm font-medium ${
                  darkMode ? "text-gray-200" : "text-gray-700"
                }`}
              >
                Hi, {user.username}
              </span>
              <Link
                to="/create"
                className="bg-red-600 text-white px-3 sm:px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-red-700 transition"
              >
                + Create Pin
              </Link>
              <button
                onClick={handleLogout}
                className={`text-sm font-medium hover:text-red-500 transition ${
                  darkMode ? "text-gray-300" : "text-gray-600"
                }`}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={`text-sm font-medium hover:text-red-500 transition ${
                  darkMode ? "text-gray-300" : "text-gray-700"
                }`}
              >
                Login
              </Link>
              <Link
                to="/register"
                className="bg-red-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-red-700 transition"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <main className="max-w-6xl mx-auto p-6">
                {pins.length === 0 ? (
                  <p
                    className={`text-center ${
                      darkMode ? "text-gray-400" : "text-gray-500"
                    }`}
                  >
                    No pins found yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {pins.map((pin) => {
                      const pinLikes = Array.isArray(likedPins[pin._id])
                        ? likedPins[pin._id].length
                        : 0;

                      return (
                        <div
                          key={pin._id}
                          onClick={() => openPinModal(pin)}
                          className={`rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-colors duration-300 ease-in-out cursor-pointer group border ${
                            darkMode
                              ? "bg-gray-900 border-gray-800"
                              : "bg-white border-transparent"
                          }`}
                        >
                          <div className="overflow-hidden">
                            <img
                              src={pin.imageUrl}
                              alt={pin.title}
                              className="w-full h-64 object-cover group-hover:scale-105 transition duration-300"
                            />
                          </div>
                          <div className="p-4">
                            <div className="flex items-center justify-between gap-2">
                              <h2
                                className={`font-semibold text-lg truncate ${
                                  darkMode ? "text-gray-100" : "text-gray-800"
                                }`}
                              >
                                {pin.title}
                              </h2>
                              {pinLikes > 0 && (
                                <span className="text-xs text-red-500 font-semibold shrink-0">
                                  ❤️ {pinLikes}
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-sm mt-1 line-clamp-2 ${
                                darkMode ? "text-gray-400" : "text-gray-600"
                              }`}
                            >
                              {pin.description}
                            </p>
                            {isPinAuthor(pin) && (
                              <button
                                type="button"
                                disabled={deletingPinId === pin._id}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleDeletePin(pin);
                                }}
                                className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {deletingPinId === pin._id ? "Deleting..." : "Delete"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </main>
            }
          />

          <Route path="/register" element={<Register darkMode={darkMode} />} />
          <Route
            path="/login"
            element={<Login setUser={setUser} darkMode={darkMode} />}
          />
          <Route
            path="/forgot-password"
            element={<ForgotPassword darkMode={darkMode} />}
          />
          <Route
            path="/reset-password/:token"
            element={<ResetPassword darkMode={darkMode} />}
          />
          <Route
            path="/create"
            element={
              <CreatePin
                onPinCreated={handlePinCreated}
                darkMode={darkMode}
              />
            }
          />
        </Routes>
      </div>

      {/* Footer */}
      <footer
        className={`py-4 px-6 text-center text-sm border-t transition-colors ${
          darkMode
            ? "bg-gray-900 border-gray-800 text-gray-400"
            : "bg-white border-gray-200 text-gray-600"
        }`}
      >
        <p className="flex items-center justify-center gap-2 flex-wrap">
          <span>
            Designed & Built by{" "}
            <span className="font-semibold text-red-600">Gaurav</span>
          </span>
          <span>•</span>
          <a
            href="https://github.com/gauravsoni09"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline hover:text-red-500 transition"
          >
            GitHub (@gauravsoni09)
          </a>
          <span>•</span>
          <span>PinSpace © 2026</span>
        </p>
      </footer>

      {/* Full-Size Pin Detail Modal */}
      {selectedPin && (
        <div
          onClick={closePinModal}
          className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 transition-colors duration-300 ease-in-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden grid grid-cols-1 md:grid-cols-2 shadow-2xl border transition-colors duration-300 ease-in-out ${
              darkMode
                ? "bg-gray-900 text-gray-100 border-gray-800"
                : "bg-white text-gray-900 border-transparent"
            }`}
          >
            {/* Left: Full-Size Image */}
            <div className="bg-black flex items-center justify-center max-h-[50vh] md:max-h-[90vh]">
              <img
                src={selectedPin.imageUrl}
                alt={selectedPin.title}
                className="w-full h-full object-contain"
              />
            </div>

            {/* Right: Details, Like, Share, Download & Comments */}
            <div className="p-6 flex flex-col justify-between max-h-[90vh] overflow-y-auto">
              <div>
                {/* Top Action Bar */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {(() => {
                      const currentUserId = user
                        ? user._id || user.id || user.email
                        : null;
                      const pinLikesList = Array.isArray(
                        likedPins[selectedPin._id]
                      )
                        ? likedPins[selectedPin._id]
                        : [];
                      const isLikedByMe = currentUserId
                        ? pinLikesList.includes(currentUserId)
                        : false;

                      return (
                        <button
                          onClick={() => toggleLike(selectedPin._id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                            isLikedByMe
                              ? "bg-red-600 text-white"
                              : darkMode
                              ? "bg-gray-800 text-gray-200 hover:bg-gray-700"
                              : "bg-gray-100 text-gray-800 hover:bg-gray-200"
                          }`}
                        >
                          {isLikedByMe
                            ? `❤️ Liked (${pinLikesList.length})`
                            : `🤍 Like (${pinLikesList.length})`}
                        </button>
                      );
                    })()}

                    <button
                      onClick={() => handleShare(selectedPin)}
                      className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        darkMode
                          ? "bg-gray-800 text-gray-200 hover:bg-gray-700"
                          : "bg-gray-100 text-gray-800 hover:bg-gray-200"
                      }`}
                    >
                      {copied ? "✅ Link Copied!" : "🔗 Share"}
                    </button>

                    <button
                      onClick={() => handleDownload(selectedPin)}
                      className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        darkMode
                          ? "bg-gray-800 text-gray-200 hover:bg-gray-700"
                          : "bg-gray-100 text-gray-800 hover:bg-gray-200"
                      }`}
                    >
                      ⬇️ Download
                    </button>
                  </div>

                  <button
                    onClick={closePinModal}
                    className={`text-xl font-bold px-2 cursor-pointer ${
                      darkMode
                        ? "text-gray-400 hover:text-white"
                        : "text-gray-500 hover:text-gray-800"
                    }`}
                  >
                    ✕
                  </button>
                </div>

                {/* Title & Description */}
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-bold">{selectedPin.title}</h2>
                  {isPinAuthor(selectedPin) && (
                    <span className="text-xs bg-red-100 text-red-700 font-semibold px-2 py-0.5 rounded-full">
                      Your Post
                    </span>
                  )}
                </div>
                <p
                  className={`mt-2 text-sm ${
                    darkMode ? "text-gray-300" : "text-gray-600"
                  }`}
                >
                  {selectedPin.description}
                </p>

                <hr
                  className={`my-4 ${
                    darkMode ? "border-gray-800" : "border-gray-200"
                  }`}
                />

                {/* Comments List */}
                <h3 className="font-semibold mb-3">
                  Comments ({currentPinComments.length})
                </h3>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {currentPinComments.length === 0 ? (
                    <p
                      className={`text-sm ${
                        darkMode ? "text-gray-500" : "text-gray-400"
                      }`}
                    >
                      No comments yet. Be the first!
                    </p>
                  ) : (
                    currentPinComments.map((c) => {
                      const canDelete =
                        isPinAuthor(selectedPin) ||
                        (user &&
                          c.authorId &&
                          (user._id || user.id) === c.authorId);

                      return (
                        <div
                          key={c.id}
                          className={`p-2.5 rounded-lg text-sm flex items-start justify-between gap-2 ${
                            c.pinned
                              ? darkMode
                                ? "bg-amber-950/50 border border-amber-700"
                                : "bg-amber-50 border border-amber-200"
                              : darkMode
                              ? "bg-gray-800"
                              : "bg-gray-50"
                          }`}
                        >
                          <div>
                            {c.pinned && (
                              <span
                                className={`block text-[11px] font-semibold mb-0.5 ${
                                  darkMode ? "text-amber-400" : "text-amber-700"
                                }`}
                              >
                                📌 Pinned by author
                              </span>
                            )}
                            <span className="font-semibold mr-2">
                              {c.author}:
                            </span>
                            <span
                              className={
                                darkMode ? "text-gray-300" : "text-gray-700"
                              }
                            >
                              {c.text}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isPinAuthor(selectedPin) && (
                              <button
                                onClick={() =>
                                  handleTogglePinComment(selectedPin._id, c.id)
                                }
                                title={c.pinned ? "Unpin comment" : "Pin comment"}
                                className={`text-xs font-medium hover:underline ${
                                  darkMode ? "text-amber-400" : "text-amber-700"
                                }`}
                              >
                                {c.pinned ? "Unpin" : "Pin"}
                              </button>
                            )}

                            {canDelete && (
                              <button
                                onClick={() =>
                                  handleDeleteComment(selectedPin._id, c.id)
                                }
                                title="Delete comment"
                                className="text-xs font-medium text-red-500 hover:underline"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Add Comment Form */}
              <form onSubmit={handleAddComment} className="mt-4 flex gap-2">
                <input
                  type="text"
                  placeholder="Add a comment..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  className={`flex-1 px-3 py-2 border rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-red-500 ${
                    darkMode
                      ? "bg-gray-800 border-gray-700 text-white placeholder-gray-400"
                      : "bg-white border-gray-300 text-gray-900"
                  }`}
                />
                <button
                  type="submit"
                  className="bg-red-600 text-white px-4 py-2 rounded-full text-sm font-semibold hover:bg-red-700 transition"
                >
                  Post
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
