import { useAuth } from "@/contexts/AuthContext";
import { useClinic } from "@/contexts/ClinicContext";
import { useSocket } from "@/hooks/useSocket";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CalendarDays, Clock, MapPin, Stethoscope, IndianRupee, Video, Trash2, AlertTriangle, FileText, CheckCircle, XCircle, Activity } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import api from "@/services/api";
import StatusBadge from "@/components/StatusBadge";

interface CancelDialogState {
  open: boolean;
  appointmentId: string | null;
  reason: string;
  loading: boolean;
}

const PatientAppointments = () => {
  const { user } = useAuth();
  const { appointments, getPrescriptionByAppointment, fetchAppointments } = useClinic();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [cancelDialog, setCancelDialog] = useState<CancelDialogState>({
    open: false,
    appointmentId: null,
    reason: "",
    loading: false,
  });

  const myAppointments = appointments
    .filter((a) => a.patientId === user?._id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

  const [tab, setTab] = useState<"all" | "upcoming" | "completed" | "cancelled">("all");

  const upcomingApts = myAppointments.filter(a => ["Booked", "Accepted", "In Progress"].includes(a.status));
  const completedApts = myAppointments.filter(a => a.status === "Completed");
  const cancelledApts = myAppointments.filter(a => a.status === "Cancelled");

  const displayedApts =
    tab === "upcoming" ? upcomingApts :
    tab === "completed" ? completedApts :
    tab === "cancelled" ? cancelledApts :
    myAppointments;

  // Auto-fetch appointments on mount
  useEffect(() => {
    fetchAppointments();
  }, []);

  // Socket listeners for real-time appointment updates
  useEffect(() => {
    if (!socket) return;

    const handleAppointmentAccepted = (data: any) => {
      if (data.patientId === user?._id) {
        toast({ title: "Appointment accepted!", description: "Doctor has accepted your appointment." });
        fetchAppointments();
      }
    };

    const handleAppointmentRejected = (data: any) => {
      if (data.patientId === user?._id) {
        toast({ title: "Appointment rejected", description: `Reason: ${data.reason || "No reason provided"}` });
        fetchAppointments();
      }
    };

    const handleAppointmentCancelled = (data: any) => {
      if (data.patientId === user?._id) {
        toast({ title: "Appointment cancelled", description: `Reason: ${data.reason || "No reason provided"}` });
        fetchAppointments();
      }
    };

    socket.on("appointment:accepted", handleAppointmentAccepted);
    socket.on("appointment:rejected", handleAppointmentRejected);
    socket.on("appointment:cancelled", handleAppointmentCancelled);

    return () => {
      socket.off("appointment:accepted", handleAppointmentAccepted);
      socket.off("appointment:rejected", handleAppointmentRejected);
      socket.off("appointment:cancelled", handleAppointmentCancelled);
    };
  }, [socket, user?._id, fetchAppointments, toast]);

  const handleCancelAppointment = async () => {
    if (!cancelDialog.appointmentId) return;

    try {
      setCancelDialog(prev => ({ ...prev, loading: true }));
      
      const response = await api.post(
        `/appointments/${cancelDialog.appointmentId}/patient-delete`,
        { reason: cancelDialog.reason }
      );

      if (response.data?.success) {
        toast({
          title: "Success",
          description: "Appointment cancelled and doctor has been notified",
        });
        setCancelDialog({ open: false, appointmentId: null, reason: "", loading: false });
        fetchAppointments();
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to cancel appointment",
        variant: "destructive",
      });
    } finally {
      setCancelDialog(prev => ({ ...prev, loading: false }));
    }
  };



  const borderColor = (status: string) => {
    if (status === "Booked") return "border-l-sky-400";
    if (status === "Accepted") return "border-l-sky-500";
    if (status === "In Progress") return "border-l-sky-600";
    if (status === "Completed") return "border-l-emerald-500";
    return "border-l-slate-400";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-accent/20 to-primary/5">
      <div className="container mx-auto px-4 py-6 space-y-6 max-w-7xl pb-12">

      {/* ── Hero Header ────────────────────────────────────── */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-500 via-sky-600 to-primary p-6 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <p className="text-sky-100 text-sm font-medium">Patient Portal 🏥</p>
              <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-semibold">Real-time</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white">My Appointments</h1>
            <p className="text-sky-100 mt-1.5 text-sm">Track, manage and join all your appointments in one place.</p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "Total",     value: myAppointments.length },
              { label: "Upcoming",  value: upcomingApts.length },
              { label: "Done",      value: completedApts.length },
              { label: "Cancelled", value: cancelledApts.length },
            ].map(({ label, value }) => (
              <div key={label} className="bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2.5 text-center min-w-[60px]">
                <p className="text-xl font-bold text-white leading-none">{value}</p>
                <p className="text-white/80 text-[10px] mt-0.5 font-medium">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Tab Filter ─────────────────────────────────────── */}
      <div className="flex gap-1.5 bg-white/80 backdrop-blur-sm border border-slate-200 rounded-2xl p-1.5 w-fit shadow-md flex-wrap">
        {[
          { key: "all",       label: "All",       count: myAppointments.length },
          { key: "upcoming",  label: "Upcoming",  count: upcomingApts.length },
          { key: "completed", label: "Completed", count: completedApts.length },
          { key: "cancelled", label: "Cancelled", count: cancelledApts.length },
        ].map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setTab(key as any)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
              tab === key 
                ? "bg-gradient-to-r from-sky-500 to-sky-600 text-white shadow-md scale-105" 
                : "bg-white text-slate-700 hover:bg-slate-50 hover:shadow-sm"
            }`}
          >
            {label}
            {count > 0 && (
              <span className={`text-xs rounded-full px-2 py-0.5 font-bold ${
                tab === key ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
              }`}>
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Appointments List ──────────────────────────────── */}
      {displayedApts.length === 0 ? (
        <div className="rounded-2xl bg-gradient-to-br from-slate-50 via-sky-50/30 to-white border border-slate-200 shadow-md">
          <div className="py-20 flex flex-col items-center gap-4 text-center px-6">
            <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-sky-500 to-sky-600 flex items-center justify-center shadow-lg">
              <CalendarDays className="h-10 w-10 text-white" />
            </div>
            <div>
              <p className="font-bold text-slate-900 text-lg">No Appointments Found</p>
              <p className="text-sm text-slate-600 mt-1.5 max-w-sm">
                {tab === "upcoming" 
                  ? "You don't have any upcoming appointments. Book one from the dashboard to get started!" 
                  : tab === "completed"
                  ? "No completed appointments yet. Your consultation history will appear here."
                  : tab === "cancelled"
                  ? "No cancelled appointments. All your active appointments are on track!"
                  : "You haven't booked any appointments yet. Visit the dashboard to find doctors and schedule your first consultation."}
              </p>
            </div>
            {tab !== "all" && (
              <Button 
                size="sm" 
                variant="outline" 
                onClick={() => setTab("all")}
                className="mt-2 rounded-xl border-slate-300 font-semibold hover:bg-sky-50 hover:text-sky-600 hover:border-sky-300"
              >
                Show All Appointments
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedApts.map((apt) => {
            const rx = getPrescriptionByAppointment(apt._id);
            const statusLower = apt.status.toLowerCase();
            const canJoin = statusLower === "accepted" || statusLower === "in progress" || statusLower === "in-progress";
            const isCompleted = statusLower === "completed";
            const isCancelled = statusLower === "cancelled";

            return (
              <div
                key={apt._id}
                className={`rounded-2xl border-2 ${borderColor(apt.status)} bg-white shadow-md hover:shadow-xl transition-all duration-300 p-6 hover:scale-[1.01]`}
              >
                <div className="flex items-start gap-5">
                  {/* Avatar */}
                  <div className={`h-14 w-14 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-lg ${
                    isCompleted ? "bg-gradient-to-br from-emerald-500 to-emerald-600" :
                    isCancelled ? "bg-gradient-to-br from-red-500 to-red-600" :
                    canJoin    ? "bg-gradient-to-br from-sky-500 to-sky-600 animate-pulse" :
                                  "bg-gradient-to-br from-sky-600 to-primary"
                  }`}>
                    {isCompleted ? <CheckCircle className="h-7 w-7 text-white" /> :
                     isCancelled ? <XCircle className="h-7 w-7 text-white" /> :
                     canJoin     ? <Video className="h-7 w-7 text-white" /> :
                                   <Stethoscope className="h-7 w-7 text-white" />}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-bold text-slate-900 text-lg">{apt.doctorName}</h3>
                      <StatusBadge status={apt.status} />
                    </div>
                    <p className="text-sm text-slate-600 mt-1 font-medium">{apt.specialization}</p>

                    {/* Info chips */}
                    <div className="flex flex-wrap gap-2 mt-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                        <CalendarDays className="h-3.5 w-3.5" />{apt.date}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                        <Clock className="h-3.5 w-3.5" />{apt.time}
                      </span>
                      {apt.location && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200">
                          <MapPin className="h-3.5 w-3.5" />{apt.location}
                        </span>
                      )}
                      {apt.consultationFee ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-gradient-to-r from-emerald-50 to-emerald-100 px-3 py-1.5 rounded-lg border-2 border-emerald-200 shadow-sm">
                          <IndianRupee className="h-3.5 w-3.5" />₹{apt.consultationFee}
                        </span>
                      ) : null}
                    </div>

                    {/* Prescription indicator */}
                    <div className="mt-3">
                      <span className={`text-sm font-semibold px-3 py-1 rounded-lg ${
                        rx 
                          ? "text-emerald-700 bg-emerald-50 border border-emerald-200" 
                          : "text-slate-600 bg-slate-50 border border-slate-200"
                      }`}>
                        {rx ? "✓ Prescription Available" : "⏳ No Prescription Yet"}
                      </span>
                    </div>

                    {/* Cancel reason */}
                    {isCancelled && apt.cancelReason && (
                      <p className="text-sm text-red-700 mt-3 bg-red-50 px-3 py-2 rounded-lg border-2 border-red-200 font-medium">
                        <span className="font-bold">Reason:</span> {apt.cancelReason}
                      </p>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2.5 mt-4 flex-wrap">
                      {canJoin && (
                        <Button
                          size="sm"
                          className="rounded-xl text-sm gap-2 bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 text-white shadow-md font-bold px-4 py-2"
                          onClick={() => navigate(`/video/${apt._id}`)}
                        >
                          <Video className="h-4 w-4" /> Join Video Call
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl text-sm gap-2 border-2 border-sky-200 text-sky-600 hover:bg-sky-50 hover:border-sky-300 font-semibold px-4 py-2"
                        onClick={() => navigate(`/prescriptions/appointment/${apt._id}`)}
                      >
                        <FileText className="h-4 w-4" /> {rx ? "View Prescription" : "Prescription"}
                      </Button>
                      {!isCompleted && !isCancelled && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-xl text-sm gap-2 border-2 border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 font-semibold ml-auto px-4 py-2"
                          onClick={() => setCancelDialog({ open: true, appointmentId: apt._id, reason: "", loading: false })}
                        >
                          <Trash2 className="h-4 w-4" /> Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cancel Dialog */}
      <Dialog open={cancelDialog.open} onOpenChange={(open) => setCancelDialog(prev => ({ ...prev, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Cancel Appointment
            </DialogTitle>
            <DialogDescription>
              Once cancelled, the doctor will be notified immediately. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <Alert className="border-red-200 bg-red-50">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <AlertDescription className="text-red-800">
              The doctor will receive a notification about your cancellation with the reason you provide.
            </AlertDescription>
          </Alert>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Cancellation Reason (Optional)</label>
              <Textarea
                placeholder="Tell the doctor why you're cancelling this appointment..."
                value={cancelDialog.reason}
                onChange={(e) => setCancelDialog(prev => ({ ...prev, reason: e.target.value }))}
                rows={4}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCancelDialog({ open: false, appointmentId: null, reason: "", loading: false })}>
              Keep Appointment
            </Button>
            <Button variant="destructive" onClick={handleCancelAppointment} disabled={cancelDialog.loading}>
              {cancelDialog.loading ? "Cancelling..." : "Confirm Cancellation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
};

export default PatientAppointments;
