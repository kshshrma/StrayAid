import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { getImmediateRescues } from "../../services/report/getImmediateRescues";
import { subscribeReports } from "../../services/report/subscribeReports";
import { getSocket } from "../../services/socket";
import { supabase } from "../../lib/supabase";

interface Report {
  id: string;
  image_url: string;
  latitude: number;
  longitude: number;
  status: string;
  created_at: string;
  animal_type: string;
  severity: string;
  priority: string;
  ai_advice: string;
  assigned_guardian_id: string | null;
}

export default function ImmediateRescueRequests() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardianId, setGuardianId] = useState<string | null>(null);

  useEffect(() => {
    async function loadGuardian() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const { data: guardian } = await supabase
            .from("guardians")
            .select("id")
            .eq("user_id", session.user.id)
            .maybeSingle();

          if (guardian) {
            setGuardianId(guardian.id);
          }
        }
      } catch (err) {
        console.error("Error loading guardian profile:", err);
      }
    }
    loadGuardian();
  }, []);

  async function loadImmediateReports() {
    try {
      setLoading(true);
      setError(null);
      const data = await getImmediateRescues();

      // Filter: ONLY genuinely pending & unclaimed reports
      const visible = (data || []).filter((r: any) => {
        const s = (r.status || "").toLowerCase();
        return s === "pending" && !r.assigned_guardian_id;
      });

      setReports(visible);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to load immediate rescue requests");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadImmediateReports();

    const channel = subscribeReports(() => {
      loadImmediateReports();
    });

    const socket = getSocket();
    const handleReportChanged = (payload: { reportId?: string }) => {
      if (payload?.reportId) {
        setReports((prev) => prev.filter((r) => r.id !== payload.reportId));
      }
      loadImmediateReports();
    };
    socket.on("report_accepted", handleReportChanged);
    socket.on("report_status_updated", handleReportChanged);

    return () => {
      channel.unsubscribe();
      socket.off("report_accepted", handleReportChanged);
      socket.off("report_status_updated", handleReportChanged);
    };
  }, [guardianId]);

  function severityColor(severity: string) {
    const s = (severity || "").toLowerCase();
    switch (s) {
      case "critical":
        return "bg-red-100 text-red-700 border-red-200";
      case "high":
        return "bg-orange-100 text-orange-700 border-orange-200";
      case "medium":
        return "bg-yellow-100 text-yellow-700 border-yellow-200";
      default:
        return "bg-green-100 text-green-700 border-green-200";
    }
  }

  function priorityColor(priority: string) {
    const p = (priority || "").toLowerCase();
    switch (p) {
      case "emergency":
        return "bg-red-600 text-white";
      case "urgent":
        return "bg-orange-500 text-white";
      default:
        return "bg-blue-600 text-white";
    }
  }

  function formatAdvice(aiAdvice: string) {
    if (!aiAdvice) return "No advice provided";
    try {
      if (aiAdvice.trim().startsWith("{")) {
        const parsed = JSON.parse(aiAdvice);
        return `Rescue: ${parsed.rescueType?.replace(/_/g, " ") || "Emergency"} • NGO: ${parsed.ngoName || "Dispatched"}`;
      }
    } catch (e) {
      // Ignore
    }
    return aiAdvice;
  }

  return (
    <Card className="border border-red-100/50 bg-white/80 backdrop-blur-md shadow-lg rounded-3xl p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <span className="text-red-500 animate-pulse">🚨</span> Immediate Rescue Requests
        </h2>
        <span className="bg-red-50 text-red-600 text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
          Urgent Cases
        </span>
      </div>

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-gray-500 gap-2">
          <div className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-blue-600 animate-spin" />
          <p className="text-sm font-medium">Loading immediate rescue requests...</p>
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-red-50/50 border border-red-100 text-center flex flex-col items-center gap-3">
          <p className="text-red-700 text-sm font-medium">
            ⚠️ {error.includes("authenticated") || error.includes("session") ? "Please sign in to view rescue requests." : error}
          </p>
          {(error.includes("authenticated") || error.includes("session")) && (
            <Link to="/login">
              <Button className="py-1.5 px-4 text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold">
                Sign In
              </Button>
            </Link>
          )}
        </div>
      ) : reports.length === 0 ? (
        <div className="py-10 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center text-slate-400">
            🚨
          </div>
          <div>
            <h3 className="font-semibold text-slate-800">No immediate rescue requests</h3>
            <p className="text-xs text-gray-500 mt-1 max-w-sm">
              No critical or emergency rescue requests currently require immediate attention.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {reports.map((report) => {
            const isClaimedByMe = (report.status || "").toLowerCase() !== "pending";

            return (
              <div
                key={report.id}
                className={`flex flex-col md:flex-row gap-4 p-4 rounded-2xl border transition-all shadow-sm ${
                  isClaimedByMe
                    ? "border-emerald-200 bg-emerald-50/30 hover:border-emerald-300"
                    : "border-slate-100 hover:border-slate-200/80 bg-white hover:bg-slate-50/50"
                }`}
              >
                {report.image_url && (
                  <img
                    src={report.image_url}
                    alt="Animal"
                    className="w-full md:w-32 h-32 object-cover rounded-xl shadow-inner"
                  />
                )}
                
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
                      <h4 className="font-bold text-slate-900 text-lg">
                        🐾 {report.animal_type || "Unknown Animal"}
                      </h4>
                      <span className="text-xs text-slate-500">
                        Reported {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-3 flex-wrap">
                      <span className={`border px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${severityColor(report.severity)}`}>
                        Severity: {report.severity}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${priorityColor(report.priority)}`}>
                        Priority: {report.priority}
                      </span>
                      <span className="bg-slate-100 text-slate-600 text-xs font-semibold px-2 py-0.5 rounded-full capitalize">
                        {report.status}
                      </span>
                      {isClaimedByMe && (
                        <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-300">
                          ✅ Accepted by You
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-slate-600 line-clamp-2 italic bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      "{formatAdvice(report.ai_advice)}"
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-50 flex flex-wrap gap-3 items-center justify-between">
                    <div className="text-xs text-gray-500 font-medium">
                      📍 Lat: {report.latitude.toFixed(4)}, Lng: {report.longitude.toFixed(4)}
                    </div>
                    
                    <div className="flex gap-2">
                      <Link to={`/reports/${report.id}`}>
                        <Button variant="primary" size="sm" className="font-bold">
                          View Report
                        </Button>
                      </Link>
                      <Link to={`/map?lat=${report.latitude}&lng=${report.longitude}`}>
                        <Button variant="secondary" size="sm" className="font-bold">
                          View Location
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
