import axios from "axios";
import { supabase } from "@/lib/supabase";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Auth token interceptor & API Key Injector
api.interceptors.request.use(async (config) => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    // Phase 6 Cloud Security - Inject hardcoded API Key for internal enterprise routing
    config.headers["x-api-key"] = import.meta.env.VITE_API_KEY || "finca-secure-dev-key-9988";
  } catch (e) {
    console.warn("Failed to attach auth token", e);
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 422) {
      console.error("Schema validation error (422):", error.response.data.detail);
    }
    throw error;
  },
);

export default api;
