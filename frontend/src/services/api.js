const API_URL =
  import.meta.env.VITE_API_URL || "https://pinspace-backend-we8u.onrender.com";

export default API_URL.replace(/\/+$/, "");
