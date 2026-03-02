import { Badge } from "@/components/ui/badge";
import { CheckCircle, Clock, XCircle, AlertCircle, PlayCircle, UserCheck, FileCheck, MessageSquare, Ban } from "lucide-react";

interface StatusBadgeProps {
  status: string;
  variant?: "default" | "outline";
  showIcon?: boolean;
}

const statusConfig: Record<string, { bg: string; text: string; label: string; icon: any }> = {
  // Appointment statuses
  booked: { bg: "bg-blue-50 border-blue-200", text: "text-blue-700", label: "Booked", icon: Clock },
  pending: { bg: "bg-amber-50 border-amber-200", text: "text-amber-700", label: "Pending", icon: AlertCircle },
  accepted: { bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-700", label: "Accepted", icon: UserCheck },
  "in-progress": { bg: "bg-violet-50 border-violet-200", text: "text-violet-700", label: "In Progress", icon: PlayCircle },
  "in progress": { bg: "bg-violet-50 border-violet-200", text: "text-violet-700", label: "In Progress", icon: PlayCircle },
  completed: { bg: "bg-slate-100 border-slate-200", text: "text-slate-700", label: "Completed", icon: FileCheck },
  cancelled: { bg: "bg-red-50 border-red-200", text: "text-red-700", label: "Cancelled", icon: XCircle },
  rejected: { bg: "bg-rose-50 border-rose-200", text: "text-rose-700", label: "Rejected", icon: Ban },

  // User statuses
  "pending-approval": { bg: "bg-orange-50 border-orange-200", text: "text-orange-700", label: "Pending Approval", icon: Clock },
  approved: { bg: "bg-green-50 border-green-200", text: "text-green-700", label: "Approved", icon: CheckCircle },
  suspended: { bg: "bg-gray-100 border-gray-300", text: "text-gray-700", label: "Suspended", icon: Ban },
  active: { bg: "bg-emerald-50 border-emerald-200", text: "text-emerald-700", label: "Active", icon: CheckCircle },
  locked: { bg: "bg-orange-50 border-orange-200", text: "text-orange-700", label: "Locked", icon: Ban },

  // Contact statuses
  open: { bg: "bg-sky-50 border-sky-200", text: "text-sky-700", label: "Open", icon: MessageSquare },
  resolved: { bg: "bg-teal-50 border-teal-200", text: "text-teal-700", label: "Resolved", icon: CheckCircle },
  closed: { bg: "bg-slate-100 border-slate-200", text: "text-slate-600", label: "Closed", icon: XCircle },
};

export const StatusBadge = ({ status, variant = "default", showIcon = true }: StatusBadgeProps) => {
  const config = statusConfig[status?.toLowerCase() || ""] || {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-800",
    label: status || "Unknown",
    icon: AlertCircle,
  };

  const Icon = config.icon;

  if (variant === "outline") {
    return (
      <Badge variant="outline" className={`border-current ${config.text} inline-flex items-center gap-1.5`}>
        {showIcon && <Icon className="h-3 w-3" />}
        {config.label}
      </Badge>
    );
  }

  return (
    <Badge className={`${config.bg} ${config.text} border shadow-sm hover:shadow transition-all duration-200 inline-flex items-center gap-1.5`}>
      {showIcon && <Icon className="h-3 w-3" />}
      {config.label}
    </Badge>
  );
};

export default StatusBadge;

