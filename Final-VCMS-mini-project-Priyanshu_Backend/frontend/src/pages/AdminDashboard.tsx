import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Users, Stethoscope, CalendarDays, Clock, AlertCircle, TrendingUp, MessageSquare, RefreshCw, Shield, Activity, Star } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useEffect, useState, useCallback } from "react";
import api from "@/services/api";
import { Badge } from "@/components/ui/badge";
import { useSocket } from "@/hooks/useSocket";
import { PieChart, Pie, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, LineChart, Line } from "recharts";

interface AppointmentAnalyticsStats {
  total: number;
  statusDistribution: { completed: number; cancelled: number; pending: number; inProgress: number };
  cancelledByDoctor: number;
  cancelledByPatient: number;
  monthlyTrends: Record<string, number>;
  completionRate: number;
}
interface DoctorDemandEntry {
  doctorId: string;
  doctorName: string;
  specialization: string;
  appointmentCount: number;
  completedCount: number;
  cancellationRate: number;
}
interface DoctorDemandData {
  topDoctors: DoctorDemandEntry[];
  highDemandThreshold: number;
  highDemandDoctors: DoctorDemandEntry[];
}

interface Stats {
  totalUsers: number;
  totalDoctors: number;
  totalPatients: number;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  inProgressAppointments: number;
  totalPrescriptions: number;
  pendingDoctors: number;
  pendingPatients: number;
  totalContacts: number;
  openContacts: number;
}

interface AdminReviewItem {
  _id: string;
  rating: number;
  comment: string;
  patientName: string;
  doctorName: string;
  doctorSpecialization: string;
  createdAt: string;
}

const COLORS = ["#3b82f6", "#ef4444", "#f59e0b", "#10b981", "#8b5cf6"];

const AdminDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { socket } = useSocket();
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    totalDoctors: 0,
    totalPatients: 0,
    totalAppointments: 0,
    completedAppointments: 0,
    cancelledAppointments: 0,
    inProgressAppointments: 0,
    totalPrescriptions: 0,
    pendingDoctors: 0,
    pendingPatients: 0,
    totalContacts: 0,
    openContacts: 0,
  });
  const [appointmentData, setAppointmentData] = useState<any[]>([]);
  const [userData, setUserData] = useState<any[]>([]);
  const [todayAppointments, setTodayAppointments] = useState<any[]>([]);
  const [recentContacts, setRecentContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [analyticsStats, setAnalyticsStats] = useState<AppointmentAnalyticsStats | null>(null);
  const [doctorDemand, setDoctorDemand] = useState<DoctorDemandData | null>(null);
  const [recentReviews, setRecentReviews] = useState<AdminReviewItem[]>([]);
  const [reviewSummary, setReviewSummary] = useState({ totalReviews: 0, averageRating: 0 });

  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);

      // Use admin-specific endpoints
      const safeGet = async (url: string) => {
        try { return await api.get(url); }
        catch { return { data: {} }; }
      };

      const [statsRes, appointmentsRes, contactsRes, reviewsRes] = await Promise.all([
        safeGet('/admin/dashboard-stats'),
        safeGet('/admin/appointments'),
        safeGet('/contact/'),
        safeGet('/public/reviews/admin/recent?limit=6'),
      ]);

      const dashStats = statsRes.data?.stats || statsRes.data || {};
      const appointments: any[] = appointmentsRes.data?.appointments || [];
      const contacts: any[] = contactsRes.data?.contacts || contactsRes.data || [];

      // Build chart data from appointments
      const statuses = ["completed", "cancelled", "in-progress", "in progress", "booked", "pending", "accepted"];
      const statusCounts: Record<string, number> = {};
      appointments.forEach((a: any) => {
        const s = (a.status || "").toLowerCase();
        statuses.forEach((st) => { if (s === st) statusCounts[st] = (statusCounts[st] || 0) + 1; });
      });

      const completed = (statusCounts["completed"] || 0);
      const cancelled = (statusCounts["cancelled"] || 0);
      const inProg = (statusCounts["in-progress"] || 0) + (statusCounts["in progress"] || 0);
      const booked = (statusCounts["booked"] || 0) + (statusCounts["pending"] || 0) + (statusCounts["accepted"] || 0);

      const appointmentChartData = [
        { name: "Completed", value: completed, fill: "#10b981" },
        { name: "Cancelled", value: cancelled, fill: "#ef4444" },
        { name: "In Progress", value: inProg, fill: "#f59e0b" },
        { name: "Upcoming", value: booked, fill: "#3b82f6" },
      ].filter((d) => d.value > 0);

      const userChartData = [
        { name: "Doctors", value: dashStats.totalDoctors ?? 0, fill: "#10b981" },
        { name: "Patients", value: dashStats.totalPatients ?? 0, fill: "#3b82f6" },
        { name: "Pending Dr.", value: dashStats.pendingDoctors ?? 0, fill: "#f59e0b" },
      ].filter((d) => d.value > 0);

      const today = new Date().toISOString().split("T")[0];

      // Map DB lowercase status → UI capitalized
      const mapDbStatus = (s: string) => {
        const m: Record<string, string> = { pending: "Booked", confirmed: "Accepted", "in-progress": "In Progress", completed: "Completed", cancelled: "Cancelled", rejected: "Rejected" };
        return m[(s || "").toLowerCase()] || s;
      };

      const todayAppts = appointments
        .filter((a: any) => String(a.date).slice(0, 10) === today && (a.status || "") !== "cancelled")
        .slice(0, 8)
        .map((a: any) => ({
          _id: a._id,
          patientName: a.patientId?.name || a.patientName || "Unknown Patient",
          doctorName: a.doctorId?.name || a.doctorName || "Unknown Doctor",
          specialization: a.doctorId?.specialization || a.specialization || "N/A",
          time: a.time || "—",
          date: a.date,
          status: mapDbStatus(a.status),
        }));

      setStats({
        totalUsers: dashStats.totalUsers ?? 0,
        totalDoctors: dashStats.totalDoctors ?? 0,
        totalPatients: dashStats.totalPatients ?? 0,
        totalAppointments: dashStats.totalAppointments ?? appointments.length,
        completedAppointments: dashStats.completedAppointments ?? completed,
        cancelledAppointments: dashStats.cancelledAppointments ?? cancelled,
        inProgressAppointments: dashStats.inProgressAppointments ?? inProg,
        totalPrescriptions: dashStats.totalPrescriptions ?? 0,
        pendingDoctors: dashStats.pendingDoctors ?? 0,
        pendingPatients: dashStats.pendingPatients ?? 0,
        totalContacts: Array.isArray(contacts) ? contacts.length : 0,
        openContacts: Array.isArray(contacts) ? contacts.filter((c: any) => (c.status || "").toLowerCase() === "open").length : 0,
      });

      setAppointmentData(appointmentChartData);
      setUserData(userChartData);
      setTodayAppointments(todayAppts);
      setRecentContacts(Array.isArray(contacts) ? contacts.slice(0, 3) : []);
      setRecentReviews(reviewsRes.data?.reviews || []);
      setReviewSummary({
        totalReviews: reviewsRes.data?.summary?.totalReviews || 0,
        averageRating: reviewsRes.data?.summary?.averageRating || 0,
      });

      // Fetch analytics in parallel (non-blocking)
      try {
        const [analyticsRes, demandRes] = await Promise.all([
          safeGet('/appointments/analytics/dashboard'),
          safeGet('/appointments/analytics/demand'),
        ]);
        if (analyticsRes.data?.success) setAnalyticsStats(analyticsRes.data.data);
        if (demandRes.data?.success) setDoctorDemand(demandRes.data.data);
      } catch { /* Analytics failure is non-critical */ }

      setRetryCount(0);
    } catch (error: any) {
      console.error("Failed to fetch dashboard data:", error);
      if (retryCount < 2) {
        toast({ title: "Loading Dashboard", description: "Retrying data fetch..." });
        setTimeout(() => { setRetryCount((c) => c + 1); fetchDashboardData(); }, 2000);
      } else {
        toast({ title: "Notice", description: "Could not load all data. Check backend connection.", variant: "destructive" });
      }
    } finally {
      setLoading(false);
    }
  }, [retryCount, toast]);

  useEffect(() => { fetchDashboardData(); }, []);

  // Real-time socket: refresh on new registrations / appointments
  useEffect(() => {
    if (!socket) return;
    const refresh = () => fetchDashboardData();
    socket.on("user:registered", refresh);
    socket.on("appointment:created", refresh);
    socket.on("appointment:booked", refresh);
    socket.on("appointment:cancelled", refresh);
    socket.on("doctor:pending", refresh);
    return () => {
      socket.off("user:registered", refresh);
      socket.off("appointment:created", refresh);
      socket.off("appointment:booked", refresh);
      socket.off("appointment:cancelled", refresh);
      socket.off("doctor:pending", refresh);
    };
  }, [socket, fetchDashboardData]);

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse space-y-6">
          <div className="h-10 bg-muted rounded w-1/3"></div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-muted rounded"></div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="h-64 bg-muted rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50">
      <div className="container mx-auto px-6 py-8 space-y-8 max-w-7xl">
        
        {/* Minimal Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-sky-500 to-sky-600 flex items-center justify-center shadow-lg">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-900">Dashboard</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
              </p>
            </div>
          </div>
          <Button onClick={() => fetchDashboardData()} variant="outline" size="sm" className="gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>

        {/* Key Metrics - Clean Cards - CLICKABLE */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
          
          <button onClick={() => navigate("/admin/users")} className="group text-left">
            <Card className="border-0 rounded-2xl shadow-lg overflow-hidden bg-gradient-to-br from-sky-500 to-sky-600 group-hover:shadow-xl transition-all group-hover:scale-105 cursor-pointer">
              <CardContent className="p-6 text-white">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm opacity-90 mb-1">Total Users</p>
                    <p className="text-4xl font-bold">{stats.totalUsers}</p>
                  </div>
                  <Users className="h-8 w-8 opacity-80" />
                </div>
                <div className="flex gap-4 mt-4 pt-4 border-t border-white/20">
                  <div>
                    <p className="text-2xl font-bold">{stats.totalDoctors}</p>
                    <p className="text-xs opacity-80">Doctors</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.totalPatients}</p>
                    <p className="text-xs opacity-80">Patients</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </button>

          <button onClick={() => navigate("/admin/appointments")} className="group text-left">
            <Card className="border-0 rounded-2xl shadow-lg overflow-hidden bg-gradient-to-br from-green-500 to-green-600 group-hover:shadow-xl transition-all group-hover:scale-105 cursor-pointer">
              <CardContent className="p-6 text-white">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm opacity-90 mb-1">Appointments</p>
                    <p className="text-4xl font-bold">{stats.totalAppointments}</p>
                  </div>
                  <CalendarDays className="h-8 w-8 opacity-80" />
                </div>
                <div className="flex gap-4 mt-4 pt-4 border-t border-white/20">
                  <div>
                    <p className="text-2xl font-bold">{stats.completedAppointments}</p>
                    <p className="text-xs opacity-80">Completed</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.cancelledAppointments}</p>
                    <p className="text-xs opacity-80">Cancelled</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </button>

          <button onClick={() => navigate("/admin/approvals")} className="group text-left">
            <Card className="border-0 rounded-2xl shadow-lg overflow-hidden bg-gradient-to-br from-amber-500 to-amber-600 group-hover:shadow-xl transition-all group-hover:scale-105 cursor-pointer">
              <CardContent className="p-6 text-white">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm opacity-90 mb-1">Pending Approvals</p>
                    <p className="text-4xl font-bold">{stats.pendingDoctors + stats.pendingPatients}</p>
                  </div>
                  <AlertCircle className="h-8 w-8 opacity-80" />
                </div>
                <div className="flex gap-4 mt-4 pt-4 border-t border-white/20">
                  <div>
                    <p className="text-2xl font-bold">{stats.pendingDoctors}</p>
                    <p className="text-xs opacity-80">Doctors</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.pendingPatients}</p>
                    <p className="text-xs opacity-80">Patients</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </button>

          <button onClick={() => navigate("/admin/contacts")} className="group text-left">
            <Card className="border-0 rounded-2xl shadow-lg overflow-hidden bg-gradient-to-br from-purple-500 to-purple-600 group-hover:shadow-xl transition-all group-hover:scale-105 cursor-pointer">
              <CardContent className="p-6 text-white">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm opacity-90 mb-1">Messages</p>
                    <p className="text-4xl font-bold">{stats.totalContacts}</p>
                  </div>
                  <MessageSquare className="h-8 w-8 opacity-80" />
                </div>
                <div className="flex gap-4 mt-4 pt-4 border-t border-white/20">
                  <div>
                    <p className="text-2xl font-bold">{stats.openContacts}</p>
                    <p className="text-xs opacity-80">Open</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{stats.totalContacts - stats.openContacts}</p>
                    <p className="text-xs opacity-80">Resolved</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </button>

          <button onClick={() => navigate("/admin/reviews")} className="group text-left">
            <Card className="border-0 rounded-2xl shadow-lg overflow-hidden bg-gradient-to-br from-indigo-500 to-indigo-600 group-hover:shadow-xl transition-all group-hover:scale-105 cursor-pointer">
              <CardContent className="p-6 text-white">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm opacity-90 mb-1">Patient Feedback</p>
                    <p className="text-4xl font-bold">{reviewSummary.totalReviews}</p>
                  </div>
                  <Star className="h-8 w-8 opacity-80 fill-white" />
                </div>
                <div className="flex gap-4 mt-4 pt-4 border-t border-white/20">
                  <div>
                    <p className="text-2xl font-bold">{reviewSummary.averageRating.toFixed(1)}</p>
                    <p className="text-xs opacity-80">Avg Rating</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{recentReviews.filter((r) => r.rating >= 4).length}</p>
                    <p className="text-xs opacity-80">4★+</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </button>

        </div>

        {/* Charts Section */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Appointment Status Chart */}
          <Card className="border-0 rounded-2xl shadow-lg bg-white">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Activity className="h-5 w-5 text-sky-600" />
                Appointment Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              {appointmentData.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={appointmentData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, value, percent }) => `${name}: ${value}`}
                      outerRadius={90}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {appointmentData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[280px] flex items-center justify-center text-slate-400">
                  <div className="text-center">
                    <Activity className="h-12 w-12 mx-auto mb-2 opacity-20" />
                    <p className="text-sm">No appointment data yet</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* User Type Distribution Chart */}
          <Card className="border-0 rounded-2xl shadow-lg bg-white">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="h-5 w-5 text-sky-600" />
                User Distribution
              </CardTitle>
            </CardHeader>
            <CardContent>
              {userData.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={userData} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                      {userData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[280px] flex items-center justify-center text-slate-400">
                  <div className="text-center">
                    <Users className="h-12 w-12 mx-auto mb-2 opacity-20" />
                    <p className="text-sm">No user data yet</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>



      {/* Monthly Trends - Only show if data exists */}
      {analyticsStats && Object.entries(analyticsStats.monthlyTrends || {}).length > 0 && (
        <Card className="border-0 rounded-2xl shadow-lg bg-white">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-sky-600" />
              Monthly Trends
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={Object.entries(analyticsStats.monthlyTrends).map(([month, count]) => ({ month, appointments: count }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="appointments"
                  stroke="#0ea5e9"
                  strokeWidth={3}
                  dot={{ fill: "#0ea5e9", r: 5 }}
                  name="Total Appointments"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Doctor Demand Table - Only show if data exists */}
      {doctorDemand?.topDoctors && doctorDemand.topDoctors.length > 0 && (
        <Card className="border-0 rounded-2xl shadow-lg bg-white">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-sky-600" />
              Doctor Performance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b-2 border-slate-200">
                    <th className="text-left py-4 px-4 text-sm font-bold text-slate-700">Doctor</th>
                    <th className="text-left py-4 px-4 text-sm font-bold text-slate-700">Specialization</th>
                    <th className="text-center py-4 px-4 text-sm font-bold text-slate-700">Total</th>
                    <th className="text-center py-4 px-4 text-sm font-bold text-slate-700">Completed</th>
                    <th className="text-center py-4 px-4 text-sm font-bold text-slate-700">Cancel Rate</th>
                    <th className="text-center py-4 px-4 text-sm font-bold text-slate-700">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {doctorDemand.topDoctors.map((doctor, idx) => (
                    <tr key={doctor.doctorId} className={`border-b border-slate-100 hover:bg-slate-50 transition-colors ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                      <td className="py-4 px-4 font-semibold text-slate-900">{doctor.doctorName}</td>
                      <td className="py-4 px-4 text-sm text-slate-600">{doctor.specialization}</td>
                      <td className="py-4 px-4 text-center font-bold text-sky-600">{doctor.appointmentCount}</td>
                      <td className="py-4 px-4 text-center font-bold text-green-600">{doctor.completedCount}</td>
                      <td className="py-4 px-4 text-center">
                        <Badge
                          variant={doctor.cancellationRate > 20 ? "destructive" : "default"}
                          className={doctor.cancellationRate > 20 ? "" : "bg-green-100 text-green-700 hover:bg-green-200"}
                        >
                          {doctor.cancellationRate}%
                        </Badge>
                      </td>
                      <td className="py-4 px-4 text-center">
                        {doctor.appointmentCount > (doctorDemand?.highDemandThreshold || 10) ? (
                          <Badge className="bg-sky-100 text-sky-700 gap-1">
                            <TrendingUp className="w-3 h-3" />
                            High Demand
                          </Badge>
                        ) : (
                          <Badge variant="outline">Normal</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

    </div>
    </div>
  );
};

export default AdminDashboard;
