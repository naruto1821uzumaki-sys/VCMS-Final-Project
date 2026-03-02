import { useState, useEffect, useCallback } from "react";
import { useClinic } from "@/contexts/ClinicContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, AlertCircle, CheckCircle2, XCircle, RefreshCw, CalendarDays } from "lucide-react";
import api from "@/services/api";
import { EmptyState } from "@/components/EmptyState";
import StatusBadge from "@/components/StatusBadge";
import { PatientMedicalHistoryButton } from "@/components/PatientMedicalHistoryButton";

const AdminAppointments = () => {
  const { cancelAppointment } = useClinic();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const initialFilter = searchParams.get("filter") || "all";

  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(initialFilter);
  const [warningDialog, setWarningDialog] = useState({
    open: false,
    doctorId: null as string | null,
    doctorName: "",
    reason: "",
    message: "",
    loading: false,
  });

  // Fetch appointments from API
  // Map DB lowercase status to UI capitalized status
  const mapDbStatus = (s: string): string => {
    const map: Record<string, string> = {
      pending: 'Booked',
      confirmed: 'Accepted',
      'in-progress': 'In Progress',
      completed: 'Completed',
      cancelled: 'Cancelled',
    };
    return map[s] || s;
  };

  const fetchAppointments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/appointments?limit=200');
      if (res.data?.success) {
        const appointmentsData = (res.data.appointments || []).map((apt: any) => ({
          _id: apt._id,
          id: apt._id,
          patientName: apt.patientId?.name || 'Unknown Patient',
          patientId: apt.patientId?._id || apt.patientId || '',
          doctorId: apt.doctorId?._id || apt.doctorId || '',
          doctorName: apt.doctorId?.name || 'Unknown Doctor',
          specialization: apt.doctorId?.specialization || 'N/A',
          date: apt.date || new Date().toISOString().split('T')[0],
          time: apt.time || '00:00',
          status: mapDbStatus(apt.status || 'pending'),
          reason: apt.cancellationReason || '',
          prescriptionGiven: apt.prescriptionGiven || false,
          prescription: apt.prescriptionId,
        }));
        setAppointments(appointmentsData);
      } else {
        console.warn("Unexpected response format");
        setAppointments([]);
      }
    } catch (error: any) {
      console.error("Error fetching appointments:", error);
      toast({
        title: "Error",
        description: "Failed to load appointments",
        variant: "destructive",
      });
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const filtered = appointments
    .filter((a) => statusFilter === "all" || a.status === statusFilter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

  // Calculate statistics
  const stats = {
    total: appointments.length,
    completed: appointments.filter(a => a.status === "Completed").length,
    cancelled: appointments.filter(a => a.status === "Cancelled").length,
    pending: appointments.filter(a => a.status === "Booked").length,
    accepted: appointments.filter(a => a.status === "Accepted").length,
    inProgress: appointments.filter(a => a.status === "In Progress").length,
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Completed": return <CheckCircle2 className="w-4 h-4 text-green-600" />;
      case "Cancelled": return <XCircle className="w-4 h-4 text-red-600" />;
      case "In Progress": return <AlertCircle className="w-4 h-4 text-yellow-600" />;
      default: return <AlertCircle className="w-4 h-4 text-blue-600" />;
    }
  };

  const handleSendWarningToDoctor = async () => {
    if (!warningDialog.doctorId || !warningDialog.reason) {
      toast({
        title: "Required",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      setWarningDialog(prev => ({ ...prev, loading: true }));
      
      const response = await api.post(
        `/appointments/admin/doctor/${warningDialog.doctorId}/warning`,
        {
          reason: warningDialog.reason,
          message: warningDialog.message,
        }
      );

      if (response.data?.success) {
        toast({
          title: "Success",
          description: `Warning sent to ${warningDialog.doctorName}`,
        });
        setWarningDialog({
          open: false,
          doctorId: null,
          doctorName: "",
          reason: "",
          message: "",
          loading: false,
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to send warning",
        variant: "destructive",
      });
    } finally {
      setWarningDialog(prev => ({ ...prev, loading: false }));
    }
  };

  const filters = ["all", "Booked", "Accepted", "In Progress", "Completed", "Cancelled"];

  return (
    <>
    <div className="container mx-auto px-4 py-8 space-y-6 max-w-7xl pb-12 bg-white min-h-screen">
      {/* Header */}
      <div className="rounded-xl bg-sky-500 p-6 text-white shadow-md border border-sky-300">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2"><CalendarDays className="h-6 w-6" /> All Appointments</h1>
            <p className="mt-1 text-sky-100 text-sm">Manage, track, and monitor all appointments in the system</p>
          </div>
          <Button variant="outline" size="sm" className="gap-2 bg-white/15 border-white/30 text-white hover:bg-white/25" onClick={() => fetchAppointments()}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Card className="border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-xs text-slate-600 mb-1">Total</p>
              <p className="text-2xl font-bold text-sky-600">{stats.total}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-xs text-slate-600 mb-1">Completed</p>
              <p className="text-2xl font-bold text-emerald-600">{stats.completed}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-xs text-slate-600 mb-1">Cancelled</p>
              <p className="text-2xl font-bold text-red-600">{stats.cancelled}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-xs text-slate-600 mb-1">Pending</p>
              <p className="text-2xl font-bold text-sky-600">{stats.pending}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-xs text-slate-600 mb-1">Accepted</p>
              <p className="text-2xl font-bold text-emerald-600">{stats.accepted}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-sm rounded-xl">
          <CardContent className="pt-6">
            <div className="text-center">
              <p className="text-xs text-slate-600 mb-1">In Progress</p>
              <p className="text-2xl font-bold text-amber-600">{stats.inProgress}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => setStatusFilter(f)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              statusFilter === f 
                ? "bg-sky-500 text-white" 
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}>
            {f === "all" ? "All" : f}
            {f !== "all" && (
              <span className="ml-2 text-xs">
                ({appointments.filter(a => a.status === f).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <Card className="border-slate-200 shadow-sm rounded-xl overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50 border-slate-200">
                  <TableHead className="text-slate-900">Patient</TableHead>
                  <TableHead className="text-slate-900">Doctor</TableHead>
                  <TableHead className="hidden sm:table-cell text-slate-900">Specialization</TableHead>
                  <TableHead className="text-slate-900">Date & Time</TableHead>
                  <TableHead className="text-slate-900">Status</TableHead>
                  <TableHead className="hidden md:table-cell text-slate-900">Reason (if cancelled)</TableHead>
                  <TableHead className="text-slate-900">Prescription</TableHead>
                  <TableHead className="text-slate-900">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((apt, index) => {
                  // Use the prescription field populated directly from DB (not ClinicContext which is user-scoped)
                  const rx = apt.prescription;
                  const rxId = rx ? (typeof rx === 'object' && rx !== null ? (rx as any)._id : rx) : null;
                  return (
                    <TableRow key={apt.id} className={`transition-colors hover:bg-sky-50 border-slate-200 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/30'}`}>
                      <TableCell className="font-medium text-slate-900">{apt.patientName}</TableCell>
                      <TableCell className="text-slate-700">{apt.doctorName}</TableCell>
                      <TableCell className="hidden sm:table-cell text-slate-600 text-sm">{apt.specialization}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        <div className="text-xs text-slate-600">{apt.date}</div>
                        <div className="text-xs font-medium text-slate-700">{apt.time}</div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={apt.status} />
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-slate-600 max-w-xs">
                        {apt.status === "Cancelled" && apt.cancelReason ? apt.cancelReason : "—"}
                      </TableCell>
                      <TableCell>
                        <span className={`text-xs font-medium ${rxId ? "text-emerald-600" : "text-orange-600"}`}>
                          {rxId ? "✓ Given" : "✗ Not Given"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {apt.patientId && (
                            <PatientMedicalHistoryButton
                              patientId={apt.patientId}
                              patientName={apt.patientName}
                              variant="ghost"
                              size="sm"
                              className="text-sky-600 hover:bg-sky-50 h-7"
                            />
                          )}
                          {(apt.status === "Booked" || apt.status === "Accepted") && (
                            <Button size="sm" variant="outline" className="text-destructive text-xs h-7" onClick={() => {
                              cancelAppointment(apt.id, "Cancelled by admin");
                              toast({ title: "Appointment cancelled" });
                            }}>
                              Cancel
                            </Button>
                          )}
                          {apt.status === "Cancelled" && (
                            <Button 
                              size="sm" 
                              variant="outline" 
                              className="text-warning text-xs h-7 border-yellow-500 hover:bg-yellow-50"
                              onClick={() => setWarningDialog({
                                ...warningDialog,
                                doctorId: apt.doctorId,
                                doctorName: apt.doctorName,
                                open: true
                              })}
                            >
                              <AlertTriangle className="w-3 h-3 mr-1" />
                              Warn
                            </Button>
                          )}
                          <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => navigate(rxId ? `/prescriptions/${rxId}` : `/prescriptions/appointment/${apt.id}`)}>
                            Rx
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12">
                      <EmptyState 
                        icon={CalendarDays}
                        title="No appointments found"
                        description="Try adjusting your filters or check back later"
                      />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>

    {/* Warning Dialog */}
    <Dialog open={warningDialog.open} onOpenChange={(openState) => setWarningDialog({ ...warningDialog, open: openState })}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-yellow-600" />
            Send Warning to Doctor
          </DialogTitle>
        </DialogHeader>

        <Alert className="bg-yellow-50 border-yellow-200">
          <AlertTriangle className="h-4 w-4 text-yellow-600" />
          <AlertDescription className="text-sm text-yellow-800">
            You are about to send a formal warning to <strong>{warningDialog.doctorName}</strong> regarding high cancellation rate.
          </AlertDescription>
        </Alert>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Warning Reason *</label>
            <select 
              className="w-full px-3 py-2 rounded-md border border-input text-sm"
              value={warningDialog.reason}
              onChange={(e) => setWarningDialog({ ...warningDialog, reason: e.target.value })}
            >
              <option value="">Select a reason...</option>
              <option value="high-cancellation">High Cancellation Rate</option>
              <option value="no-show">Frequent No-shows</option>
              <option value="poor-ratings">Poor Patient Ratings</option>
              <option value="violation">Policy Violation</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Additional Message</label>
            <Textarea 
              placeholder="Enter any additional message for the doctor..."
              value={warningDialog.message}
              onChange={(e) => setWarningDialog({ ...warningDialog, message: e.target.value })}
              className="text-sm resize-none"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button 
            variant="outline" 
            onClick={() => setWarningDialog({ ...warningDialog, open: false })}
          >
            Cancel
          </Button>
          <Button 
            variant="destructive"
            onClick={() => handleSendWarningToDoctor()}
            disabled={!warningDialog.reason || warningDialog.loading}
          >
            {warningDialog.loading ? "Sending..." : "Send Warning"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default AdminAppointments;
