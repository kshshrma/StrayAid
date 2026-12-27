import { supabase } from "../../lib/supabase";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function getReports() {
  const { data, error } = await supabase
    .from("reports")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return data;
}

export async function getPendingReports() {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session?.access_token) {
      const res = await fetch(`${API_URL}/api/reports/pending`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      if (res.ok) {
        const result = await res.json();
        if (result.success && Array.isArray(result.reports)) {
          return result.reports;
        }
      }
    }
  } catch (err) {
    console.warn("[getPendingReports] Backend fetch failed, falling back to Supabase:", err);
  }

  const { data, error } = await supabase
    .from("reports")
    .select("*")
    .in("status", ["pending", "Pending"])
    .is("assigned_guardian_id", null)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return data || [];
}