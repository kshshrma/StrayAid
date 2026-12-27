import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList } from "lucide-react";

import DashboardLayout from "../layouts/DashboardLayout";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import HeroCard from "../components/dashboard/HeroCard";
import StatCard from "../components/dashboard/StatCard";
import MapPreview from "../components/dashboard/MapPreview";
import FloatingReportButton from "../components/navigation/FloatingReportButton";

import { dashboardStats } from "../data/dashboardData";
import { getDashboardStats } from "../services/dashboard/getDashboardStats";
import { getSocket } from "../services/socket";
import { supabase } from "../lib/supabase";

export default function Dashboard() {
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    activeRescues: 0,
    nearbyReports: 0,
    guardiansOnline: 0,
    animalsHelped: 0,
    rescuesAccepted: 0,
    totalReports: 0,
    isGuardian: false,
    guardianLevel: "Street Guardian",
  });

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);

  async function loadDashboardStats() {
    try {
      const data = await getDashboardStats(coords?.lat, coords?.lon);
      setStats(data);
    } catch (error) {
      console.error("Failed to load dashboard stats:", error);
    }
  }

  useEffect(() => {
    loadDashboardStats();
  }, [coords]);

  useEffect(() => {
    // Acquire browser coordinates on mount
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setCoords({
            lat: position.coords.latitude,
            lon: position.coords.longitude,
          });
        },
        (error) => {
          console.error("Dashboard geolocation error:", error);
        },
        { enableHighAccuracy: true }
      );
    }

    // Subscribe to real-time updates on reports
    const reportsChannel = supabase
      .channel("public:reports:dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => {
        loadDashboardStats();
      })
      .subscribe();

    // Subscribe to changes in active online guardians availability
    const guardiansChannel = supabase
      .channel("public:guardians:dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "guardians" }, () => {
        loadDashboardStats();
      })
      .subscribe();

    // Subscribe to changes in rescue assignments
    const assignmentsChannel = supabase
      .channel("public:rescue_assignments:dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "rescue_assignments" }, () => {
        loadDashboardStats();
      })
      .subscribe();

    const socket = getSocket();
    const handleSocketUpdate = () => {
      loadDashboardStats();
    };
    socket.on("report_accepted", handleSocketUpdate);
    socket.on("report_status_updated", handleSocketUpdate);

    return () => {
      reportsChannel.unsubscribe();
      guardiansChannel.unsubscribe();
      assignmentsChannel.unsubscribe();
      socket.off("report_accepted", handleSocketUpdate);
      socket.off("report_status_updated", handleSocketUpdate);
    };
  }, []);

  const liveStats = [
    {
      ...dashboardStats[0],
      value: stats.activeRescues.toString(),
    },
    {
      ...dashboardStats[1],
      value: stats.nearbyReports.toString(),
    },
  ];

  return (
    <>
      <DashboardLayout>
        <div className="space-y-6 pb-24">

          <DashboardHeader />

          <HeroCard
            animalsHelped={stats.animalsHelped}
            rescuesAccepted={stats.rescuesAccepted}
            isGuardian={stats.isGuardian}
            guardianLevel={stats.guardianLevel}
            onLivesSavedClick={() => navigate("/rescues/saved")}
          />

          <section className="grid grid-cols-3 gap-4">
            <StatCard
              title={liveStats[0].title}
              value={liveStats[0].value}
              icon={liveStats[0].icon}
              onClick={() => navigate("/reports/immediate")}
            />
            <StatCard
              title={liveStats[1].title}
              value={liveStats[1].value}
              icon={liveStats[1].icon}
              onClick={() => navigate("/reports/nearby")}
            />
            <StatCard
              title="All Reports"
              value={stats.totalReports.toString()}
              icon={ClipboardList}
              onClick={() => navigate("/reports")}
            />
          </section>

          <MapPreview />

        </div>
      </DashboardLayout>

      <FloatingReportButton />
    </>
  );
}