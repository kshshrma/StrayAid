import { useEffect, useState } from "react";
import Button from "../components/ui/Button";
import { Award, Trophy, Gift, Lock, CheckCircle2, Sparkles } from "lucide-react";
import { supabase } from "../lib/supabase";
import { getMyAcceptedRescues } from "../services/rescue/getMyAcceptedRescues";
import { getSocket } from "../services/socket";

interface RewardCoupon {
  id: string;
  partner: string;
  offer: string;
  pointsCost: number;
  requiredRescues: number;
  description: string;
  code: string;
}

interface Badge {
  id: string;
  title: string;
  description: string;
  requiredRescues: number;
  unlocked: boolean;
  icon: any;
}

const POINTS_PER_ACCEPTED_RESCUE = 25;

export default function Rewards() {
  const [userId, setUserId] = useState<string | null>(null);
  const [acceptedCount, setAcceptedCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [claimedCodes, setClaimedCodes] = useState<Record<string, string>>({});

  async function loadRealTimeRewardsData() {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.user) {
        setUserId(null);
        setAcceptedCount(0);
        setCompletedCount(0);
        setClaimedCodes({});
        return;
      }

      const uid = session.user.id;
      setUserId(uid);

      // Load claimed coupons specific to this user
      try {
        const saved = localStorage.getItem(`strayaid_claimed_rewards_${uid}`);
        if (saved) {
          setClaimedCodes(JSON.parse(saved));
        }
      } catch {}

      const data = await getMyAcceptedRescues();
      const rescues = data.rescues || [];

      const validAccepted = rescues.filter(
        (r) => !["cancelled", "rejected", "failed", "expired"].includes((r.assignmentStatus || "").toLowerCase())
      );
      const completed = validAccepted.filter((r) =>
        ["completed", "resolved"].includes((r.assignmentStatus || "").toLowerCase())
      );

      setAcceptedCount(Math.max(data.acceptedCount ?? 0, validAccepted.length));
      setCompletedCount(completed.length);
    } catch (err) {
      console.error("[Rewards] Failed to load real-time rescue stats:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRealTimeRewardsData();

    const reportsChannel = supabase
      .channel("public:reports:rewards")
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => {
        loadRealTimeRewardsData();
      })
      .subscribe();

    const assignmentsChannel = supabase
      .channel("public:rescue_assignments:rewards")
      .on("postgres_changes", { event: "*", schema: "public", table: "rescue_assignments" }, () => {
        loadRealTimeRewardsData();
      })
      .subscribe();

    const socket = getSocket();
    const handleSocketSync = () => loadRealTimeRewardsData();
    socket.on("report_accepted", handleSocketSync);
    socket.on("report_status_updated", handleSocketSync);

    return () => {
      reportsChannel.unsubscribe();
      assignmentsChannel.unsubscribe();
      socket.off("report_accepted", handleSocketSync);
      socket.off("report_status_updated", handleSocketSync);
    };
  }, []);

  const totalEarnedPoints =
    acceptedCount * POINTS_PER_ACCEPTED_RESCUE + completedCount * 25;

  const coupons: RewardCoupon[] = [
    {
      id: "3",
      partner: "Doggy Dhaba",
      offer: "Buy 1 Get 1 Free Meals",
      pointsCost: 25,
      requiredRescues: 1,
      description: "BOGO offer on healthy prepared food boxes for stray animal feedings.",
      code: "DOGGYKARMA2",
    },
    {
      id: "1",
      partner: "Heads Up For Tails",
      offer: "15% OFF Pet Grooming",
      pointsCost: 75,
      requiredRescues: 3,
      description: "Get 15% off any grooming service at Heads Up For Tails stores.",
      code: "HUFT15KARMA",
    },
    {
      id: "2",
      partner: "VetCare Noida",
      offer: "Free General Health Consultation",
      pointsCost: 125,
      requiredRescues: 5,
      description: "One free diagnostic wellness consultation for any street or adopted pet.",
      code: "VETNOIDAFREE",
    },
  ];

  const spentPoints = coupons.reduce((sum, coupon) => {
    return claimedCodes[coupon.id] ? sum + coupon.pointsCost : sum;
  }, 0);

  const availablePoints = Math.max(0, totalEarnedPoints - spentPoints);

  const badges: Badge[] = [
    {
      id: "1",
      title: "First Responder",
      description: "Accept your first stray rescue assignment (1 rescue required).",
      requiredRescues: 1,
      unlocked: acceptedCount >= 1,
      icon: Trophy,
    },
    {
      id: "2",
      title: "Street Guardian",
      description: "Accept 5 stray rescue assignments (5 rescues required).",
      requiredRescues: 5,
      unlocked: acceptedCount >= 5,
      icon: Award,
    },
    {
      id: "3",
      title: "Life Saver Extraordinaire",
      description: "Accept 10 stray rescue assignments (10 rescues required).",
      requiredRescues: 10,
      unlocked: acceptedCount >= 10,
      icon: Trophy,
    },
  ];

  function handleClaim(coupon: RewardCoupon) {
    if (acceptedCount < coupon.requiredRescues) {
      alert(`Accept at least ${coupon.requiredRescues} rescue(s) to unlock this reward!`);
      return;
    }
    if (availablePoints < coupon.pointsCost) {
      alert("Not enough Karma Points available!");
      return;
    }
    const nextClaimed = {
      ...claimedCodes,
      [coupon.id]: coupon.code,
    };
    setClaimedCodes(nextClaimed);
    if (userId) {
      try {
        localStorage.setItem(`strayaid_claimed_rewards_${userId}`, JSON.stringify(nextClaimed));
      } catch {}
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8] p-5 pb-32">
      <div className="max-w-md mx-auto mb-6 text-center">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-800 text-xs font-black uppercase tracking-wider mb-2">
          <Gift size={13} className="text-emerald-600" /> StrayAid Karma
        </span>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
          Rewards & Impact
        </h1>
      </div>

      {/* Real-Time Points & Rescues Summary Glass Card */}
      <div className="relative overflow-hidden max-w-md mx-auto mb-6 rounded-3xl p-6 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white border border-white/25 shadow-xl shadow-emerald-900/15 text-center">
        <div className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full bg-white/10 blur-xl" />
        <p className="text-xs uppercase tracking-widest text-emerald-100 font-extrabold">
          Available Karma Points
        </p>
        <h2 className="text-5xl font-black mt-2 text-white drop-shadow-xs">
          {loading ? "…" : availablePoints}
        </h2>
        <p className="text-xs font-semibold text-emerald-100 mt-1">
          Total Earned: {totalEarnedPoints} pts ({POINTS_PER_ACCEPTED_RESCUE} pts / accepted rescue)
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-3">
            <p className="text-2xl font-black text-white">{acceptedCount}</p>
            <p className="text-[11px] font-bold text-emerald-100">Rescues Accepted</p>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-3">
            <p className="text-2xl font-black text-white">{totalEarnedPoints}</p>
            <p className="text-[11px] font-bold text-emerald-100">Total Points</p>
          </div>
        </div>

        <p className="text-[11px] text-emerald-100/90 mt-3 bg-white/10 backdrop-blur-md p-2 rounded-2xl border border-white/15 flex items-center justify-center gap-1.5">
          <Sparkles size={13} /> Rewards unlock automatically as you accept rescues!
        </p>
      </div>

      {/* Badges Feed */}
      <div className="max-w-md mx-auto mb-8">
        <h2 className="text-lg font-black text-slate-900 mb-3.5 flex items-center gap-2 tracking-tight">
          🏆 Achievement Badges
        </h2>
        <div className="space-y-3">
          {badges.map(badge => {
            const IconComp = badge.icon;
            const progress = Math.min(acceptedCount, badge.requiredRescues);
            const percent = Math.round((progress / badge.requiredRescues) * 100);

            return (
              <div
                key={badge.id}
                className={`p-4 rounded-3xl glass-card transition-all duration-200 space-y-2.5 ${
                  badge.unlocked ? "border-emerald-500/30" : "opacity-80"
                }`}
              >
                <div className="flex gap-3.5 items-center">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs shrink-0 ${
                    badge.unlocked ? "glass-button-primary" : "bg-slate-100 text-slate-400"
                  }`}>
                    {badge.unlocked ? <IconComp size={20} /> : <Lock size={18} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">{badge.title}</h3>
                      {badge.unlocked ? (
                        <span className="text-[10px] font-black bg-emerald-500/15 text-emerald-700 px-2.5 py-0.5 rounded-full uppercase border border-emerald-500/25 shrink-0 flex items-center gap-1">
                          <CheckCircle2 size={10} /> Unlocked
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2.5 py-0.5 rounded-full shrink-0">
                          {progress} / {badge.requiredRescues}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">{badge.description}</p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      badge.unlocked ? "bg-emerald-500" : "bg-emerald-400/70"
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Partner Coupons */}
      <div className="max-w-md mx-auto">
        <h2 className="text-lg font-black text-slate-900 mb-3.5 flex items-center gap-2 tracking-tight">
          🎁 Claim Partner Coupons
        </h2>
        <div className="space-y-4">
          {coupons.map(coupon => {
            const code = claimedCodes[coupon.id];
            const meetsRescueLevel = acceptedCount >= coupon.requiredRescues;
            const meetsPoints = availablePoints >= coupon.pointsCost;
            const canClaim = meetsRescueLevel && meetsPoints;

            return (
              <div key={coupon.id} className="p-5 rounded-3xl glass-card border border-white/80 shadow-md">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{coupon.partner}</span>
                    <h3 className="text-base font-extrabold text-slate-900 leading-tight mt-0.5">{coupon.offer}</h3>
                  </div>
                  <span className="bg-emerald-500/15 text-emerald-800 text-xs font-black px-3 py-1 rounded-full border border-emerald-500/25 shrink-0">
                    {coupon.pointsCost} pts
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium mb-3">{coupon.description}</p>

                <div className="mb-3 flex items-center justify-between text-[11px] font-bold px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-500">
                    Required: {coupon.requiredRescues} {coupon.requiredRescues === 1 ? "rescue" : "rescues"} accepted
                  </span>
                  <span className={meetsRescueLevel ? "text-emerald-600" : "text-amber-600"}>
                    {meetsRescueLevel ? "✓ Level Met" : `${acceptedCount}/${coupon.requiredRescues} accepted`}
                  </span>
                </div>

                {code ? (
                  <div className="bg-emerald-500/10 border border-dashed border-emerald-500/30 rounded-2xl p-3 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Coupon Code:</span>
                    <span className="text-sm font-black text-emerald-800 font-mono tracking-wider">{code}</span>
                  </div>
                ) : (
                  <Button
                    onClick={() => handleClaim(coupon)}
                    disabled={!canClaim}
                    variant={canClaim ? "primary" : "outline"}
                    size="md"
                    className="w-full text-xs font-black shadow-md shadow-emerald-700/20"
                  >
                    {!meetsRescueLevel
                      ? `🔒 Unlock at ${coupon.requiredRescues} Accepted Rescues`
                      : !meetsPoints
                      ? `Need ${coupon.pointsCost} Points`
                      : "Claim Reward"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
