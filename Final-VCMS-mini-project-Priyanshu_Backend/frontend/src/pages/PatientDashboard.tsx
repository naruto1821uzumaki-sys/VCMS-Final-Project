import { useState, useMemo, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useClinic } from "@/contexts/ClinicContext";
import { useSocket } from "@/hooks/useSocket";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  CalendarDays, Clock, FileText, Activity, IndianRupee, Stethoscope, 
  MapPin, Search, Video, Grid, List, Calendar as CalendarIcon, CheckCircle, XCircle, AlertCircle,
  ClipboardList, ScanLine, Pill, ChevronRight, Sparkles, X, Trash2, Star, RefreshCw, type LucideIcon
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import api from "@/services/api";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatLocation } from "@/utils/formatLocation";
import { format } from "date-fns";
import DoctorCard from "@/components/DoctorCard";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const SYMPTOM_CARDS = [
  { name: "Fever",        icon: "🤒", keywords: ["fever", "cold", "cough"],                       bg: "bg-amber-50",   activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Headache",    icon: "🤕", keywords: ["headache"],                                    bg: "bg-violet-50",  activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Chest Pain",  icon: "💔", keywords: ["chest pain", "heart palpitations"],            bg: "bg-rose-50",    activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Skin Rash",   icon: "🩹", keywords: ["skin rash", "eczema"],                         bg: "bg-pink-50",    activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Joint Pain",  icon: "🦴", keywords: ["joint pain", "knee pain"],                   bg: "bg-blue-50",    activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Back Pain",   icon: "🔙", keywords: ["back pain"],                                   bg: "bg-indigo-50",  activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Stomach Pain",icon: "🤢", keywords: ["stomach pain"],                                bg: "bg-orange-50",  activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Acne",        icon: "😣", keywords: ["acne"],                                        bg: "bg-fuchsia-50", activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "Hair Loss",   icon: "💇", keywords: ["hair loss"],                                   bg: "bg-yellow-50",  activeBg: "bg-primary/10",  label: "text-primary" },
  { name: "High BP",     icon: "❤️‍🩹", keywords: ["high blood pressure", "shortness of breath"], bg: "bg-red-50",     activeBg: "bg-primary/10",  label: "text-primary" },
];

const SYMPTOM_TO_SPECIALIZATION: Record<string, string[]> = {
  "fever": ["General Medicine", "Infectious Disease"],
  "headache": ["Neurology", "General Medicine"],
  "chest pain": ["Cardiology"],
  "skin rash": ["Dermatology"],
  "joint pain": ["Orthopedics", "Rheumatology"],
  "back pain": ["Orthopedics", "Physiotherapy"],
  "stomach pain": ["Gastroenterology", "General Medicine"],
  "acne": ["Dermatology"],
  "hair loss": ["Dermatology"],
  "high blood pressure": ["Cardiology"],
};

const PatientDashboard = () => {
  const { user } = useAuth();
  const { appointments, bookAppointment, getPrescriptionByAppointment, cancelAppointment, clearCancelledAppointments, isSlotBooked, fetchAppointments } = useClinic();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Doctors state
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [specializationsList, setSpecializationsList] = useState<string[]>([]);

  // Filter & search state
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [filterSpec, setFilterSpec] = useState("");
  const [filterLocation, setFilterLocation] = useState("");
  const [filterName, setFilterName] = useState("");
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);
  const [viewMode, setViewMode] = useState<"card" | "table">("card");

  // Booking state
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<any>(null);
  const [bookDate, setBookDate] = useState<Date | undefined>();
  const [bookTime, setBookTime] = useState("");

  // Appointments tab
  const [appointmentTab, setAppointmentTab] = useState<"upcoming" | "past" | "cancelled">("upcoming");

  // Cancel confirmation dialog
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [appointmentToCancel, setAppointmentToCancel] = useState<string | null>(null);
  const [showClearCancelledDialog, setShowClearCancelledDialog] = useState(false);
  const [showReviewDialog, setShowReviewDialog] = useState(false);
  const [reviewAppointment, setReviewAppointment] = useState<any | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // My appointments filtered
  const myAppointments = appointments.filter((a) => a.patientId === user?._id);
  const upcomingAppointments = myAppointments.filter((a) => ["Booked", "Accepted", "In Progress"].includes(a.status));
  const pastAppointments = myAppointments.filter((a) => a.status === "Completed");
  const cancelledAppointments = myAppointments.filter((a) => a.status === "Cancelled");

  // Auto-fetch appointments on mount
  useEffect(() => {
    fetchAppointments();
  }, []);

  // Real-time socket updates for appointments
  useEffect(() => {
    if (!socket || !user) return;

    const handleStatusChanged = (data: any) => {
      console.log("Patient received appointment status change:", data);
      fetchAppointments(); // Refresh appointments list
      
      // Show toast notification for important status changes
      if (data.status === "accepted" || data.status === "Accepted") {
        toast({
          title: "Appointment Accepted!",
          description: "Doctor has accepted your appointment. You can now join video call.",
        });
      } else if (data.status === "in-progress" || data.status === "In Progress") {
        toast({
          title: "Doctor is ready!",
          description: "Your consultation is starting. Join the video call now.",
        });
      } else if (data.status === "completed" || data.status === "Completed") {
        toast({
          title: "Consultation Completed",
          description: "Your consultation has been completed. Check your prescriptions.",
        });
      }
    };

    const handleAppointmentUpdate = () => {
      console.log("Patient received appointment update signal");
      fetchAppointments();
    };

    socket.on("appointment-status-changed", handleStatusChanged);
    socket.on("appointment:updated", handleAppointmentUpdate);
    socket.on("appointment:accepted", handleAppointmentUpdate);
    socket.on("appointment:rejected", handleAppointmentUpdate);

    return () => {
      socket.off("appointment-status-changed", handleStatusChanged);
      socket.off("appointment:updated", handleAppointmentUpdate);
      socket.off("appointment:accepted", handleAppointmentUpdate);
      socket.off("appointment:rejected", handleAppointmentUpdate);
    };
  }, [socket, user, fetchAppointments, toast]);

  const loadDoctors = useCallback(async (showErrorToast = true) => {
    setLoadingDoctors(true);
    try {
      const [doctorsRes, specsRes] = await Promise.all([
        api.get('/public/doctors', { params: { limit: 500 } }),
        api.get('/public/specializations'),
      ]);

      if (doctorsRes.data?.doctors) {
        setDoctors(doctorsRes.data.doctors);
      }

      if (specsRes.data?.specializations) {
        const specs = specsRes.data.specializations
          .map((s: any) => s.specialization)
          .filter(Boolean);
        setSpecializationsList(specs);
      }
    } catch (err) {
      console.error('Error fetching doctors:', err);
      if (showErrorToast) {
        toast({
          title: "Error",
          description: "Failed to load doctors. Please refresh the page.",
          variant: "destructive",
        });
      }
    } finally {
      setLoadingDoctors(false);
    }
  }, [toast]);

  // Fetch doctors and specializations on mount + auto-refresh every 20 seconds
  useEffect(() => {
    loadDoctors();

    // Auto-refresh doctors list every 20 seconds
    const refreshInterval = window.setInterval(() => {
      loadDoctors(false); // silent refresh
    }, 20000);

    // Also refresh when tab becomes visible
    const handleVisibilityRefresh = () => {
      if (!document.hidden) {
        loadDoctors(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    return () => {
      window.clearInterval(refreshInterval);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [loadDoctors]);

  // Specializations list from server
  const specializations = useMemo(() => {
    if (specializationsList.length > 0) return specializationsList;
    const specs = new Set(doctors.map((d) => d.specialization).filter(Boolean));
    return Array.from(specs) as string[];
  }, [doctors, specializationsList]);

  // Name autocomplete suggestions
  const nameSuggestions = useMemo(() => {
    if (!filterName.trim()) return [];
    const lower = filterName.toLowerCase();
    return doctors
      .filter((d) => (d.name || '').toLowerCase().includes(lower))
      .map((d) => `Dr. ${d.name}`)
      .slice(0, 5);
  }, [doctors, filterName]);

  // Filter doctors
  const filteredDoctors = useMemo(() => {
    // "*" means user explicitly clicked "All" — show all doctors
    const allSpecsSelected = filterSpec === "*";
    // If no filters at all, show empty prompt (but filterSpec="*" is still a filter)
    if (selectedSymptoms.length === 0 && !filterName.trim() && !filterSpec && !filterLocation.trim()) {
      return [];
    }
    // If only filterSpec="*" is selected (all specializations), show all doctors
    if (allSpecsSelected && selectedSymptoms.length === 0 && !filterName.trim() && !filterLocation.trim()) {
      return doctors;
    }

    return doctors.filter((doc) => {
      // Symptom filter
      if (selectedSymptoms.length > 0) {
        const matchesSymptom = selectedSymptoms.some((symptomName) => {
          const card = SYMPTOM_CARDS.find((c) => c.name === symptomName);
          if (!card) return false;
          const specs = card.keywords.reduce((acc: string[], kw) => {
            const relatedSpecs = SYMPTOM_TO_SPECIALIZATION[kw.toLowerCase()] || [];
            return [...acc, ...relatedSpecs];
          }, []);
          return specs.some((sp) => doc.specialization?.toLowerCase().includes(sp.toLowerCase()));
        });
        if (!matchesSymptom) return false;
      }

      // Name filter
      if (filterName.trim()) {
        const searchName = filterName.replace(/^Dr\.\s*/i, "").trim().toLowerCase();
        if (!doc.name?.toLowerCase().includes(searchName)) return false;
      }

      // Specialization filter — "*" = all, anything else = exact match
      if (filterSpec && !allSpecsSelected) {
        if (doc.specialization !== filterSpec) return false;
      }

      // Location filter
      if (filterLocation.trim()) {
        const loc = doc.location?.toLowerCase() || "";
        if (!loc.includes(filterLocation.toLowerCase())) return false;
      }

      return true;
    });
  }, [doctors, selectedSymptoms, filterName, filterSpec, filterLocation]);

  // Handle symptom card click - toggle symptom
  const handleSymptomClick = (symptom: string) => {
    setSelectedSymptoms((prev) => {
      if (prev.includes(symptom)) {
        return prev.filter((s) => s !== symptom);
      } else {
        return [...prev, symptom];
      }
    });
  };

  // Clear all filters
  const clearFilters = () => {
    setSelectedSymptoms([]);
    setFilterName("");
    setFilterSpec("");
    setFilterLocation("");
  };

  // Open booking modal
  const openBooking = (doctor: any) => {
    setSelectedDoctor(doctor);
    setBookDate(undefined);
    setBookTime("");
    setShowBookingModal(true);
  };

  // Check if day is available
  const isDayAvailable = (date: Date) => {
    if (!selectedDoctor) return false;
    const dayName = DAYS[date.getDay()];
    return selectedDoctor.availability?.some((av: any) => av.day === dayName) || false;
  };

  // Generate time slots from start/end time (30-minute intervals)
  const generateTimeSlots = (startTime: string, endTime: string): string[] => {
    const slots: string[] = [];
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);
    
    let currentHour = startHour;
    let currentMin = startMin;
    
    while (currentHour < endHour || (currentHour === endHour && currentMin < endMin)) {
      const timeStr = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
      slots.push(timeStr);
      
      // Add 30 minutes
      currentMin += 30;
      if (currentMin >= 60) {
        currentMin = 0;
        currentHour += 1;
      }
    }
    
    return slots;
  };

  // Get available time slots for selected date
  const availableTimeSlots = useMemo(() => {
    if (!selectedDoctor || !bookDate) return [];
    const dayName = DAYS[bookDate.getDay()];
    const dayAvail = selectedDoctor.availability?.find((av: any) => av.day === dayName);
    
    if (!dayAvail) return [];
    
    // If slots array exists (old format), use it
    if (dayAvail.slots && Array.isArray(dayAvail.slots)) {
      return dayAvail.slots;
    }
    
    // Otherwise generate slots from startTime/endTime
    if (dayAvail.startTime && dayAvail.endTime) {
      return generateTimeSlots(dayAvail.startTime, dayAvail.endTime);
    }
    
    return [];
  }, [selectedDoctor, bookDate]);

  // Confirm booking
  const handleConfirmBooking = async () => {
    if (!user || !selectedDoctor || !bookDate || !bookTime) {
      toast({
        title: "Error",
        description: "Please select date and time",
        variant: "destructive",
      });
      return;
    }

    const dateStr = format(bookDate, "yyyy-MM-dd");
    
    // Check if slot is already booked
    const slotTaken = isSlotBooked(selectedDoctor._id, dateStr, bookTime);
    if (slotTaken) {
      toast({
        title: "Slot Unavailable",
        description: "This time slot is already booked. Please choose another.",
        variant: "destructive",
      });
      return;
    }

    try {
      const result = await bookAppointment({
        patientId: user._id,
        patientName: user.name,
        patientAge: user.age || 25,
        patientMedicalHistory: user.medicalHistory || "",
        doctorId: selectedDoctor._id,
        doctorName: `Dr. ${selectedDoctor.name}`,
        specialization: selectedDoctor.specialization || "",
        location: selectedDoctor.location || "",
        date: dateStr,
        time: bookTime,
        consultationFee: selectedDoctor.consultationFee || 500,
      });

      if (result.success) {
        toast({
          title: "Success!",
          description: "Appointment booked successfully. The doctor will confirm shortly.",
        });
        setShowBookingModal(false);
        setSelectedDoctor(null);
      } else {
        toast({
          title: "Booking Failed",
          description: result.message || "Unable to book appointment",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Booking error:", error);
      toast({
        title: "Error",
        description: "Failed to book appointment. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Show cancel confirmation dialog
  const handleCancelClick = (appointmentId: string) => {
    setAppointmentToCancel(appointmentId);
    setShowCancelDialog(true);
  };

  // Cancel appointment
  const handleCancelAppointment = async () => {
    if (!appointmentToCancel) return;

    try {
      const result = await cancelAppointment(appointmentToCancel);
      if (result.success) {
        toast({
          title: "Cancelled",
          description: "Appointment cancelled successfully",
        });
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to cancel appointment",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Cancel error:", error);
      toast({
        title: "Error",
        description: "Failed to cancel appointment",
        variant: "destructive",
      });
    }
  };

  const handleClearCancelledAppointments = async () => {
    try {
      const result = await clearCancelledAppointments();
      if (result.success) {
        toast({
          title: "Cancelled history cleared",
          description: result.message,
        });
      } else {
        toast({
          title: "Error",
          description: result.message || "Failed to clear cancelled appointments",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to clear cancelled appointments",
        variant: "destructive",
      });
    }
  };

  const openReviewDialog = (appointment: any) => {
    setReviewAppointment(appointment);
    setReviewRating(5);
    setReviewComment("");
    setShowReviewDialog(true);
  };

  const handleSubmitReview = async () => {
    if (!reviewAppointment?._id || !reviewAppointment?.doctorId) return;

    try {
      setSubmittingReview(true);
      const doctorId = String(reviewAppointment.doctorId);
      const result = await api.post('/public/reviews', {
        appointmentId: reviewAppointment._id,
        doctorId,
        rating: reviewRating,
        comment: reviewComment,
      });

      if (result.data?.success) {
        toast({ title: "Thank you!", description: "Your rating was submitted successfully." });
        setShowReviewDialog(false);
        setReviewAppointment(null);
        await fetchAppointments();
      } else {
        toast({ title: "Error", description: result.data?.message || "Could not submit rating", variant: "destructive" });
      }
    } catch (error: any) {
      toast({ title: "Error", description: error?.response?.data?.message || "Could not submit rating", variant: "destructive" });
    } finally {
      setSubmittingReview(false);
    }
  };

  // Get status badge
  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string; dot: string; icon: LucideIcon }> = {
      "Booked":      { bg: "bg-amber-50 border border-amber-200",    text: "text-amber-700",  dot: "bg-amber-400",  icon: AlertCircle },
      "Accepted":    { bg: "bg-emerald-50 border border-emerald-200",text: "text-emerald-700",dot: "bg-emerald-500",icon: CheckCircle },
      "In Progress": { bg: "bg-blue-50 border border-blue-200",      text: "text-blue-700",   dot: "bg-blue-500",   icon: Activity },
      "Completed":   { bg: "bg-slate-50 border border-slate-200",    text: "text-slate-600",  dot: "bg-slate-400",  icon: CheckCircle },
      "Cancelled":   { bg: "bg-red-50 border border-red-200",        text: "text-red-600",    dot: "bg-red-400",    icon: XCircle },
    };
    const c = config[status] || config["Booked"];
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${c.bg} ${c.text}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${c.dot} flex-shrink-0`} />
        {status}
      </span>
    );
  };

  // Avatar color palette for doctors
  const AVATAR_COLORS = [
    "from-sky-500 to-sky-600",
    "from-sky-500 to-sky-600",
    "from-sky-500 to-sky-600",
    "from-sky-500 to-sky-600",
    "from-sky-500 to-sky-600",
    "from-sky-500 to-sky-600",
  ];
  const getDoctorAvatarColor = (name: string) => {
    const idx = name ? name.charCodeAt(0) % AVATAR_COLORS.length : 0;
    return AVATAR_COLORS[idx];
  };

  const firstName = user?.name?.split(" ")[0] || "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good Morning" : hour < 18 ? "Good Afternoon" : "Good Evening";

  const statCards = [
    {
      label: "Upcoming",
      value: upcomingAppointments.length,
      icon: CalendarDays,
      card: "bg-gradient-to-br from-sky-50 to-cyan-50 border-sky-200",
      iconWrap: "bg-white text-sky-600",
    },
    {
      label: "Completed",
      value: pastAppointments.length,
      icon: CheckCircle,
      card: "bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200",
      iconWrap: "bg-white text-emerald-600",
    },
    {
      label: "Prescriptions",
      value: myAppointments.filter((a) => getPrescriptionByAppointment(a._id)).length,
      icon: FileText,
      card: "bg-gradient-to-br from-violet-50 to-fuchsia-50 border-violet-200",
      iconWrap: "bg-white text-violet-600",
    },
    {
      label: "Doctors",
      value: doctors.length,
      icon: Stethoscope,
      card: "bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200",
      iconWrap: "bg-white text-amber-600",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-white via-slate-50/50 to-sky-50/30">
      <div className="container mx-auto px-4 py-6 space-y-6 max-w-7xl pb-12">

      {/* ── Hero Header ─────────────────────────────────────────────── */}
      <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm">
        <div className="px-6 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 bg-gradient-to-r from-white via-sky-50/40 to-cyan-50/50">
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-sky-600 uppercase tracking-widest">Patient Portal</p>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
              {greeting}, {firstName} 👋
            </h1>
            <p className="text-slate-600 text-sm">Book appointments, view records, and stay on top of your health journey.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 text-sky-700 border border-sky-200 px-3 py-1 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5" /> Personalized Care
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1 text-xs font-semibold">
                <CheckCircle className="h-3.5 w-3.5" /> Health Records Ready
              </span>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => navigate("/patient/appointments")}
              className="flex items-center gap-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-all shadow-sm"
            >
              <CalendarDays className="h-4 w-4" /> My Appointments
            </button>
          </div>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {statCards.map(({ label, value, icon: Icon, card, iconWrap }) => (
          <div key={label} className={`rounded-2xl border p-4 shadow-sm hover:shadow-md transition-all ${card}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xl font-bold leading-none text-slate-900">{value}</p>
                <p className="text-slate-600 text-[11px] mt-1 font-semibold uppercase tracking-wide">{label}</p>
              </div>
              <div className={`h-9 w-9 rounded-xl flex items-center justify-center shadow-sm ${iconWrap}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Quick Access Cards ───────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { 
            icon: ClipboardList, 
            title: "Medical History", 
            desc: "View your complete medical timeline",
            badge: "Track Records",
            gradient: "from-emerald-500 to-teal-600",
            accentGradient: "from-emerald-500 to-teal-600",
            bgGradient: "from-emerald-50 to-teal-50",
            path: "/patient/medical-history" 
          },
          { 
            icon: ScanLine, 
            title: "AI Report Analyzer", 
            desc: "Get AI-powered insights from reports",
            badge: "Smart Analysis",
            gradient: "from-violet-500 to-fuchsia-600",
            accentGradient: "from-violet-500 to-fuchsia-600",
            bgGradient: "from-violet-50 to-fuchsia-50",
            path: "/patient/ai-analyzer" 
          },
          { 
            icon: Pill, 
            title: "My Prescriptions", 
            desc: "Access prescriptions with AI summaries",
            badge: "Smart Rx",
            gradient: "from-sky-500 to-cyan-600",
            accentGradient: "from-sky-500 to-cyan-600",
            bgGradient: "from-sky-50 to-cyan-50",
            path: "/patient/prescriptions" 
          },
        ].map(({ icon: Icon, title, desc, badge, gradient, accentGradient, bgGradient, path }) => (
          <button
            key={path}
            onClick={() => navigate(path)}
            className="group relative overflow-hidden rounded-xl border-2 border-slate-100 bg-white shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1 hover:border-slate-200"
          >
            {/* Bottom Accent Bar */}
            <div className={`absolute bottom-0 left-0 right-0 h-1.5 bg-gradient-to-r ${accentGradient} transform scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left`} />
            
            {/* Background Glow on Hover */}
            <div className={`absolute -inset-0.5 bg-gradient-to-br ${bgGradient} opacity-0 group-hover:opacity-30 transition-opacity duration-300 blur-lg pointer-events-none`} />
            
            {/* Content */}
            <div className="relative p-4 space-y-2.5">
              {/* Icon and Badge Row */}
              <div className="flex items-start justify-between gap-2">
                <div className={`h-12 w-12 rounded-lg bg-gradient-to-br ${gradient} flex items-center justify-center shadow-md transform group-hover:scale-105 transition-transform duration-300`}>
                  <Icon className="h-5.5 w-5.5 text-white" />
                </div>
                <span className="text-[8px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 group-hover:bg-slate-200 transition-colors whitespace-nowrap flex-shrink-0">
                  {badge}
                </span>
              </div>
              
              {/* Title */}
              <div>
                <h3 className="font-bold text-slate-900 text-sm leading-snug">{title}</h3>
              </div>
              
              {/* Description */}
              <p className="text-xs text-slate-600 leading-tight line-clamp-2">{desc}</p>
              
              {/* CTA Button */}
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white bg-gradient-to-r from-slate-500 to-slate-600 group-hover:from-slate-600 group-hover:to-slate-700 px-2.5 py-1 rounded-md transition-all w-fit mt-1">
                <span>Open</span>
                <ChevronRight className="h-3 w-3 transform group-hover:translate-x-0.5 transition-transform" />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* ── Find Doctors ─────────────────────────────────────────────── */}
      <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">

        {/* Section Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-sky-50 flex items-center justify-center flex-shrink-0">
              <Search className="h-4 w-4 text-sky-500" />
            </div>
            <div>
              <h2 className="text-slate-900 font-bold text-sm leading-none">Find Doctors</h2>
              <p className="text-slate-600 text-xs mt-0.5">Search by symptom, name, specialization or location</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => loadDoctors(true)}
              disabled={loadingDoctors}
              className="rounded-xl text-xs border-sky-200 text-sky-600 hover:bg-sky-50 font-semibold gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDoctors ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {(filterName || filterSpec || filterLocation || selectedSymptoms.length > 0) && (
              <button
                onClick={clearFilters}
                className="text-sm font-semibold text-red-600 bg-red-50 hover:bg-red-100 px-4 py-2 rounded-xl border border-red-200 transition-all flex items-center gap-1.5"
              >
                <X className="h-3.5 w-3.5" /> Clear Filters
              </button>
            )}
          </div>
        </div>

        <div className="p-6 space-y-6">

          {/* Symptom Cards - 5 per row Grid */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                🏥 Quick select by symptom
              </p>
              {selectedSymptoms.length > 0 && (
                <span className="text-xs bg-sky-100 text-sky-700 px-2.5 py-1 rounded-full font-semibold border border-sky-200">
                  {selectedSymptoms.length} selected
                </span>
              )}
            </div>
            <div className="px-4 py-2 -mx-4">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {SYMPTOM_CARDS.map((card) => {
                  const active = selectedSymptoms.includes(card.name);
                  return (
                    <button
                      key={card.name}
                      onClick={() => handleSymptomClick(card.name)}
                      className={`flex flex-col items-center justify-center p-4 rounded-lg border-2 text-sm font-semibold transition-all duration-200 hover:scale-105 hover:shadow-md ${
                        active
                          ? "bg-gradient-to-br from-sky-500 to-sky-600 border-sky-500 text-white shadow-sm"
                          : "bg-white border-slate-200 text-slate-600 hover:border-sky-300 hover:text-sky-600 hover:bg-sky-50/50"
                      }`}
                    >
                      <span className="text-3xl mb-2 leading-none">{card.icon}</span>
                      <span className="text-xs leading-tight text-center line-clamp-2">{card.name}</span>
                      {active && (
                        <span className="mt-1 h-1.5 w-1.5 rounded-full bg-white shadow-sm" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Search Filters Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Doctor Name */}
            <div className="relative group">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 pl-1">
                Doctor Name
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <input
                  placeholder="Search by name..."
                  value={filterName}
                  onChange={(e) => { setFilterName(e.target.value); setShowNameSuggestions(e.target.value.length > 0); }}
                  onFocus={() => setShowNameSuggestions(filterName.length > 0)}
                  className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 rounded-xl border-2 border-slate-200 bg-white focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-50 transition-all"
                />
              </div>
              {showNameSuggestions && nameSuggestions.length > 0 && (
                <div className="absolute z-10 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-40 overflow-auto">
                  {nameSuggestions.map((name) => (
                    <button key={name} className="w-full text-left px-3 py-2 hover:bg-sky-50 text-sm text-slate-700 transition-colors" onClick={() => { setFilterName(name); setShowNameSuggestions(false); }}>
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Location */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 pl-1">
                Location
              </label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <input
                  placeholder="City or area..."
                  value={filterLocation}
                  onChange={(e) => setFilterLocation(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 rounded-xl border-2 border-slate-200 bg-white focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-50 transition-all"
                />
              </div>
            </div>

            {/* Specialization */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 pl-1">
                Specialization
              </label>
              <div className="relative">
                <Stethoscope className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                <select
                  value={filterSpec}
                  onChange={(e) => setFilterSpec(e.target.value)}
                  className="w-full h-10 pl-9 pr-8 text-sm text-slate-900 rounded-xl border-2 border-slate-200 bg-white focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-50 transition-all appearance-none cursor-pointer"
                >
                  <option value="*">All Specializations</option>
                  {specializations.map((spec) => (
                    <option key={spec} value={spec}>{spec}</option>
                  ))}
                </select>
                <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs">▾</span>
              </div>
            </div>
          </div>

          {/* Results bar */}
          <div className="flex items-center justify-between">
            {selectedSymptoms.length === 0 && !filterName.trim() && !filterSpec && !filterLocation.trim() ? (
              <p className="text-sm font-medium text-slate-600">Select a symptom or use filters to discover doctors</p>
            ) : (
              <p className="text-sm text-slate-600">
                {loadingDoctors ? (
                  <span className="flex items-center gap-2"><span className="h-3 w-3 border-2 border-sky-500 border-t-transparent rounded-full animate-spin inline-block" />Searching...</span>
                ) : (
                  <><span className="text-sky-600 font-bold text-base">{filteredDoctors.length}</span> doctor{filteredDoctors.length !== 1 ? "s" : ""} found</>
                )}
              </p>
            )}
            <div className="flex gap-0.5 bg-slate-100 border border-slate-200 rounded-xl p-0.5">
              <button
                onClick={() => setViewMode("card")}
                className={`h-8 w-8 rounded-lg flex items-center justify-center transition-all ${viewMode === "card" ? "bg-white text-sky-600 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
              >
                <Grid className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setViewMode("table")}
                className={`h-8 w-8 rounded-lg flex items-center justify-center transition-all ${viewMode === "table" ? "bg-white text-sky-600 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Doctors — Card View */}
          {viewMode === "card" && (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">{/* Multi-column doctor cards matching guest page */}
              {loadingDoctors ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-16 rounded-2xl bg-slate-200 flex-shrink-0" />
                      <div className="space-y-2 flex-1">
                        <div className="h-4 bg-slate-200 rounded-lg w-1/3" />
                        <div className="h-3 bg-slate-200 rounded-lg w-1/4" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 bg-slate-200 rounded-lg w-2/3" />
                      <div className="h-3 bg-slate-200 rounded-lg w-1/2" />
                    </div>
                    <div className="h-9 bg-slate-200 rounded-xl" />
                  </div>
                ))
              ) : selectedSymptoms.length === 0 && !filterName.trim() && !filterSpec && !filterLocation.trim() ? (
                <div className="col-span-full">
                  <div className="flex flex-col items-center justify-center py-16 px-6 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-sky-50/30 border-2 border-dashed border-slate-200">
                    <div className="relative mb-6">
                      <div className="h-24 w-24 rounded-2xl bg-gradient-to-br from-sky-500 via-sky-600 to-blue-600 flex items-center justify-center shadow-xl shadow-sky-300/50">
                        <Stethoscope className="h-12 w-12 text-white" />
                      </div>
                      <div className="absolute -top-2 -right-2 h-9 w-9 rounded-full bg-white border-2 border-sky-200 flex items-center justify-center shadow-md">
                        <Search className="h-5 w-5 text-sky-600" />
                      </div>
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mb-2">Find Your Perfect Doctor</h3>
                    <p className="text-sm text-slate-600 text-center max-w-md mb-8 leading-relaxed">
                      Select a symptom below or use the search filters above to discover qualified doctors available for consultation.
                    </p>
                    <div className="px-4 py-2 -mx-4">
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        {SYMPTOM_CARDS.slice(0, 5).map((s) => (
                          <button
                            key={s.name}
                            onClick={() => handleSymptomClick(s.name)}
                            className="flex flex-col items-center justify-center p-4 rounded-lg border-2 border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:border-sky-400 hover:text-sky-600 hover:bg-sky-50 hover:scale-105 hover:shadow-lg transition-all duration-200"
                          >
                            <span className="text-3xl mb-2">{s.icon}</span>
                            <span className="text-xs text-center leading-tight">{s.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : filteredDoctors.length === 0 ? (
                <div className="col-span-full">
                  <div className="flex flex-col items-center justify-center py-16 px-6 rounded-2xl bg-gradient-to-br from-slate-50 to-white border-2 border-dashed border-slate-200">
                    <div className="h-20 w-20 rounded-2xl bg-slate-100 flex items-center justify-center mb-5 shadow-sm">
                      <Search className="h-9 w-9 text-slate-400" />
                    </div>
                    <h3 className="font-bold text-slate-900 mb-2 text-lg">No Doctors Found</h3>
                    <p className="text-sm text-slate-600 text-center mb-6 max-w-sm leading-relaxed">
                      We couldn't find any doctors matching your criteria. Try adjusting your filters or selecting different symptoms.
                    </p>
                    <Button variant="outline" size="sm" onClick={clearFilters} className="rounded-xl border-sky-300 text-sky-600 hover:bg-sky-50 font-semibold">
                      <X className="h-3.5 w-3.5 mr-1.5" /> Clear All Filters
                    </Button>
                  </div>
                </div>
              ) : (
                filteredDoctors.map((doc) => (
                  <DoctorCard
                    key={doc._id}
                    doctor={doc}
                    onBookClick={() => openBooking(doc)}
                  />
                ))
              )}
            </div>
          )}

          {/* Doctors — Table View */}
          {viewMode === "table" && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 hover:bg-slate-50">
                    <TableHead className="font-bold text-slate-600">Doctor</TableHead>
                    <TableHead className="font-bold text-slate-600">Specialization</TableHead>
                    <TableHead className="font-bold text-slate-600">Location</TableHead>
                    <TableHead className="font-bold text-slate-600">Experience</TableHead>
                    <TableHead className="font-bold text-slate-600">Fee</TableHead>
                    <TableHead className="text-right font-bold text-slate-600">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingDoctors ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-slate-500">Loading doctors...</TableCell>
                    </TableRow>
                  ) : filteredDoctors.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-slate-500">No doctors found. Try adjusting your filters.</TableCell>
                    </TableRow>
                  ) : (
                    filteredDoctors.map((doc) => (
                      <TableRow key={doc._id} className="hover:bg-slate-50/80 transition-colors">
                        <TableCell className="font-semibold text-slate-900">Dr. {doc.name}</TableCell>
                        <TableCell>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-100">{doc.specialization}</span>
                        </TableCell>
                        <TableCell className="text-slate-600">{formatLocation(doc.location)}</TableCell>
                        <TableCell className="text-slate-600">{doc.experience || 5} yrs</TableCell>
                        <TableCell className="font-bold text-slate-900">₹{doc.consultationFee || 500}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" onClick={() => openBooking(doc)} className="rounded-xl bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 text-white shadow-md shadow-sky-200">Book</Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      {/* ── My Appointments ──────────────────────────────────────────── */}
      <div className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
        {/* Section Header */}
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-sky-50 flex items-center justify-center flex-shrink-0">
              <CalendarDays className="h-4 w-4 text-sky-500" />
            </div>
            <div>
              <h2 className="text-slate-900 font-bold text-sm leading-none">My Appointments</h2>
              <p className="text-slate-600 text-xs mt-0.5">Track and manage all your appointments</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => fetchAppointments()}
            className="rounded-xl text-xs border-sky-200 text-sky-600 hover:bg-sky-50 font-semibold gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>

        <div className="p-6 space-y-5">
          {/* Tabs */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex gap-1 bg-slate-100 p-1 rounded-2xl w-fit">
            {[
              { key: "upcoming",  label: "Upcoming",  count: upcomingAppointments.length },
              { key: "past",      label: "Completed", count: pastAppointments.length },
              { key: "cancelled", label: "Cancelled", count: cancelledAppointments.length },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setAppointmentTab(tab.key as typeof appointmentTab)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  appointmentTab === tab.key ? "bg-white text-sky-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${
                  appointmentTab === tab.key ? "bg-slate-100 text-slate-600" : "bg-slate-200/70 text-slate-500"
                }`}>{tab.count}</span>
              </button>
            ))}
          </div>
          {appointmentTab === "cancelled" && cancelledAppointments.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-xl text-xs border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300 font-semibold"
              onClick={() => setShowClearCancelledDialog(true)}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Clear All Cancelled
            </Button>
          )}
          </div>

          {/* Appointments List */}
          <div className="space-y-3">

            {/* Empty states */}
            {appointmentTab === "upcoming" && upcomingAppointments.length === 0 && (
              <div className="flex flex-col items-center justify-center py-14 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200">
                <div className="h-14 w-14 rounded-xl bg-sky-50 flex items-center justify-center mb-4">
                  <CalendarDays className="h-7 w-7 text-sky-500" />
                </div>
                <p className="font-semibold text-slate-900">No upcoming appointments</p>
                <p className="text-sm text-slate-600 mt-1">Use "Find Doctors" above to book one.</p>
              </div>
            )}
            {appointmentTab === "past" && pastAppointments.length === 0 && (
              <div className="flex flex-col items-center justify-center py-14 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200">
                <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                  <CheckCircle className="h-7 w-7 text-slate-300" />
                </div>
                <p className="font-semibold text-slate-600">No completed appointments yet</p>
              </div>
            )}
            {appointmentTab === "cancelled" && cancelledAppointments.length === 0 && (
              <div className="flex flex-col items-center justify-center py-14 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200">
                <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                  <XCircle className="h-7 w-7 text-slate-300" />
                </div>
                <p className="font-semibold text-slate-600">No cancelled appointments</p>
              </div>
            )}

            {/* Upcoming */}
            {appointmentTab === "upcoming" && upcomingAppointments.map((apt) => {
              return (
                <div key={apt._id} className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 bg-white hover:shadow-md hover:shadow-slate-100 transition-all duration-200">
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-sky-500 to-sky-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-sky-200">
                    <Stethoscope className="h-6 w-6 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-900">{apt.doctorName}</h3>
                      {getStatusBadge(apt.status)}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{apt.specialization}</p>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                        <CalendarIcon className="h-3 w-3" />{apt.date}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                        <Clock className="h-3 w-3" />{apt.time}
                      </span>
                      {apt.location && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                          <MapPin className="h-3 w-3" />{formatLocation(apt.location)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    {(apt.status === "Accepted" || apt.status === "In Progress") && (
                      <Button size="sm" className="rounded-xl text-xs gap-1.5 bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 shadow-md shadow-sky-200 font-semibold" onClick={() => navigate(`/video/${apt._id}`)}>
                        <Video className="h-3.5 w-3.5" /> Join Video
                      </Button>
                    )}
                    {(apt.status === "Booked" || apt.status === "Accepted") && (
                      <Button size="sm" variant="outline" className="rounded-xl text-xs border-red-200 text-red-500 hover:bg-red-50 hover:border-red-300 font-medium" onClick={() => handleCancelClick(apt._id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Completed */}
            {appointmentTab === "past" && pastAppointments.map((apt: any) => (
              <div key={apt._id} className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 bg-white hover:shadow-md hover:shadow-slate-100 transition-all duration-200">
                <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-sky-500 to-sky-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-sky-200">
                  <CheckCircle className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900">{apt.doctorName}</h3>
                    {getStatusBadge(apt.status)}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{apt.specialization}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                      <CalendarIcon className="h-3 w-3" />{apt.date}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                      <Clock className="h-3 w-3" />{apt.time}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Button size="sm" variant="outline" className="flex-shrink-0 rounded-xl text-xs border-slate-200 hover:bg-slate-50 font-medium gap-1.5"
                    onClick={() => navigate(`/prescriptions/appointment/${apt._id}`)}
                  >
                    <FileText className="h-3.5 w-3.5" /> Prescription
                  </Button>
                  {!apt.reviewSubmitted && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-shrink-0 rounded-xl text-xs border-amber-200 text-amber-700 hover:bg-amber-50 font-medium gap-1.5"
                      onClick={() => openReviewDialog(apt)}
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Rate Doctor
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {/* Cancelled */}
            {appointmentTab === "cancelled" && cancelledAppointments.map((apt) => (
              <div key={apt._id} className="flex items-center gap-4 p-4 rounded-2xl border border-slate-200 border-l-4 border-l-slate-300 bg-slate-50 opacity-80">
                <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-slate-400 to-slate-500 flex items-center justify-center flex-shrink-0">
                  <XCircle className="h-6 w-6 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900">{apt.doctorName}</h3>
                    {getStatusBadge(apt.status)}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{apt.specialization}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                      <CalendarIcon className="h-3 w-3" />{apt.date}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                      <Clock className="h-3 w-3" />{apt.time}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Booking Modal ────────────────────────────────────────────── */}
      <Dialog open={showBookingModal} onOpenChange={setShowBookingModal}>
        <DialogContent className="max-w-lg rounded-2xl border border-slate-200 shadow-xl shadow-slate-300/40 p-0 overflow-hidden bg-white">
          {/* Modal header */}
          <div className="bg-white border-b border-slate-200 px-6 py-5">
            <DialogTitle className="text-slate-900 font-bold text-lg">Book Appointment</DialogTitle>
            <DialogDescription className="text-slate-600 text-sm mt-0.5">
              {selectedDoctor ? `Scheduling with Dr. ${selectedDoctor.name}` : "Select your preferred date and time"}
            </DialogDescription>
          </div>

          {selectedDoctor && (
            <div className="p-6 space-y-5">
              {/* Doctor info strip */}
              <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className={`h-14 w-14 rounded-xl bg-gradient-to-br ${getDoctorAvatarColor(selectedDoctor.name || "")} flex items-center justify-center flex-shrink-0 shadow-md`}>
                  <span className="text-white font-bold text-lg">{(selectedDoctor.name || "?").slice(0, 2).toUpperCase()}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-slate-900">Dr. {selectedDoctor.name}</h3>
                  <p className="text-sm text-slate-600">{selectedDoctor.specialization}</p>
                  <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-600"><MapPin className="h-3 w-3" />{formatLocation(selectedDoctor.location)}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-100">
                      <IndianRupee className="h-3 w-3" />₹{selectedDoctor.consultationFee || 500}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Date picker */}
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 block">Select Date</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal rounded-xl border-2 border-slate-200 hover:border-sky-400 h-10">
                        <CalendarIcon className="mr-2 h-4 w-4 text-sky-500" />
                        {bookDate ? format(bookDate, "PPP") : <span className="text-slate-400">Pick a date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded-xl border border-slate-200 shadow-lg">
                      <Calendar
                        mode="single"
                        selected={bookDate}
                        onSelect={setBookDate}
                        disabled={(date) => date < new Date() || !isDayAvailable(date)}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Time picker */}
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 block">Select Time</Label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                    <select
                      value={bookTime}
                      onChange={(e) => setBookTime(e.target.value)}
                      disabled={!bookDate}
                      className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 rounded-xl border-2 border-slate-200 bg-white focus:outline-none focus:border-sky-400 disabled:opacity-50 disabled:cursor-not-allowed appearance-none"
                    >
                      <option value="">Choose time...</option>
                      {availableTimeSlots.map((slot: string) => (
                        <option key={slot} value={slot}>{slot}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {bookDate && availableTimeSlots.length === 0 && (
                <p className="text-sm text-red-500 bg-red-50 border border-red-200 rounded-xl px-3 py-2">No slots available on this day. Please try another date.</p>
              )}
            </div>
          )}

          <DialogFooter className="px-6 pb-6 pt-0 gap-2">
            <Button variant="outline" onClick={() => setShowBookingModal(false)} className="rounded-xl border-slate-200 flex-1">
              Cancel
            </Button>
            <Button
              onClick={handleConfirmBooking}
              disabled={!bookDate || !bookTime}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 text-white font-semibold shadow-md shadow-sky-200 flex-1"
            >
              Confirm Booking
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Appointment Confirmation Dialog */}
      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent className="sm:max-w-[425px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-slate-900">Cancel Appointment</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              Are you sure you want to cancel this appointment? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel 
              className="rounded-xl border-slate-200"
              onClick={() => setAppointmentToCancel(null)}
            >
              No, Keep It
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-semibold"
              onClick={() => {
                handleCancelAppointment();
                setShowCancelDialog(false);
              }}
            >
              Yes, Cancel
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showClearCancelledDialog} onOpenChange={setShowClearCancelledDialog}>
        <AlertDialogContent className="sm:max-w-[425px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-slate-900">Clear Cancelled Appointments</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              This will permanently delete all cancelled appointments from your history. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel className="rounded-xl border-slate-200">No, Keep</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-semibold"
              onClick={() => {
                handleClearCancelledAppointments();
                setShowClearCancelledDialog(false);
              }}
            >
              Yes, Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showReviewDialog} onOpenChange={setShowReviewDialog}>
        <DialogContent className="max-w-md rounded-2xl border border-slate-200 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 font-bold">Rate Your Consultation</DialogTitle>
            <DialogDescription className="text-slate-600">
              Your rating helps other patients choose doctors confidently.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-700 mb-2">Star Rating</p>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="h-9 w-9 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-amber-50"
                  >
                    <Star className={`h-4 w-4 ${star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-sm font-semibold text-slate-700">Comment (optional)</Label>
              <Input
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share your consultation experience"
                className="mt-2"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowReviewDialog(false)} className="rounded-xl border-slate-200">Cancel</Button>
            <Button onClick={handleSubmitReview} disabled={submittingReview} className="rounded-xl bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700">
              {submittingReview ? 'Submitting...' : 'Submit Rating'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
};

export default PatientDashboard;
