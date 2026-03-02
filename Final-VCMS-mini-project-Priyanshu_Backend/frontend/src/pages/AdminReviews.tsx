import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, Star, RefreshCw, Trash2, Flag } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import api from "@/services/api";
import { EmptyState } from "@/components/EmptyState";

interface Review {
  _id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialization: string;
  rating: number;
  comment: string;
  createdAt: string;
  flagged?: boolean;
}

interface ReviewStats {
  totalReviews: number;
  averageRating: number;
  reviewsByRating: Record<number, number>;
  topRatedDoctors: Array<{ name: string; count: number; rating: number }>;
  bottomRatedDoctors: Array<{ name: string; count: number; rating: number }>;
}

const DEFAULT_STATS: ReviewStats = {
  totalReviews: 0,
  averageRating: 0,
  reviewsByRating: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  topRatedDoctors: [],
  bottomRatedDoctors: [],
};

const AdminReviews = () => {
  const { toast } = useToast();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<ReviewStats>(DEFAULT_STATS);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [ratingFilter, setRatingFilter] = useState<number | "all">("all");
  const [deletingReview, setDeletingReview] = useState<Review | null>(null);
  const [flaggingReview, setFlaggingReview] = useState<Review | null>(null);

  useEffect(() => {
    fetchReviews();
  }, []);

  const fetchReviews = async () => {
    try {
      setLoading(true);
      
      // Try multiple endpoints for reviews
      let reviewsData: Review[] = [];
      let statsData: ReviewStats = DEFAULT_STATS;
      
      try {
        const res = await api.get('/admin/reviews', { params: { limit: 500 } });
        reviewsData = res.data?.reviews || [];
      } catch {
        try {
          const res = await api.get('/public/reviews');
          reviewsData = res.data?.reviews || [];
        } catch {
          reviewsData = [];
        }
      }
      
      // Calculate stats from reviews
      if (reviewsData.length > 0) {
        const totalRating = reviewsData.reduce((sum, r) => sum + r.rating, 0);
        const avgRating = totalRating / reviewsData.length;
        const ratingCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        
        reviewsData.forEach(r => {
          ratingCounts[r.rating] = (ratingCounts[r.rating] || 0) + 1;
        });
        
        statsData = {
          totalReviews: reviewsData.length,
          averageRating: avgRating,
          reviewsByRating: ratingCounts,
          topRatedDoctors: [],
          bottomRatedDoctors: [],
        };
      }
      
      setReviews(reviewsData);
      setStats(statsData);
      
      if (reviewsData.length > 0) {
        toast({ title: "Reviews loaded", description: `${reviewsData.length} reviews found.` });
      }
    } catch (err: any) {
      console.error("Error fetching reviews:", err);
      toast({
        title: "Error",
        description: "Failed to fetch reviews",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!deletingReview) return;
    try {
      await api.delete(`/admin/reviews/${deletingReview._id}`);
      toast({ title: "Success", description: "Review deleted successfully." });
      setReviews(reviews.filter(r => r._id !== deletingReview._id));
      setDeletingReview(null);
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.message || "Failed to delete review",
        variant: "destructive",
      });
    }
  };

  const handleFlagReview = async () => {
    if (!flaggingReview) return;
    try {
      await api.put(`/admin/reviews/${flaggingReview._id}/flag`, { flagged: !flaggingReview.flagged });
      toast({ title: "Success", description: `Review ${flaggingReview.flagged ? "unflagged" : "flagged"} successfully.` });
      setReviews(reviews.map(r => r._id === flaggingReview._id ? { ...r, flagged: !r.flagged } : r));
      setFlaggingReview(null);
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.message || "Failed to flag review",
        variant: "destructive",
      });
    }
  };

  const filteredReviews = reviews.filter((r) => {
    const matchesSearch =
      r.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.doctorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.comment.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRating = ratingFilter === "all" || r.rating === ratingFilter;
    return matchesSearch && matchesRating;
  });

  const renderStars = (rating: number) => {
    return (
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`h-4 w-4 ${
              star <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300"
            }`}
          />
        ))}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-slate-600">Loading reviews...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-6 max-w-7xl pb-12">
      {/* Header */}
      <div className="rounded-xl bg-sky-500 p-6 text-white shadow-md border border-sky-300">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Star className="h-6 w-6 fill-white" /> Patient Reviews & Feedback
            </h1>
            <p className="mt-1 text-sky-100 text-sm">View and manage all doctor reviews and patient feedback</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 bg-white/15 border-white/30 text-white hover:bg-white/25"
            onClick={fetchReviews}
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-0 shadow-lg">
          <CardContent className="pt-6">
            <div>
              <p className="text-sm text-slate-600 font-medium">Total Reviews</p>
              <p className="text-3xl font-bold text-sky-600 mt-2">{stats?.totalReviews || 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-lg">
          <CardContent className="pt-6">
            <div>
              <p className="text-sm text-slate-600 font-medium">Average Rating</p>
              <div className="flex items-center gap-2 mt-2">
                <p className="text-3xl font-bold text-amber-600">{(stats?.averageRating || 0).toFixed(1)}</p>
                <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-lg">
          <CardContent className="pt-6">
            <div>
              <p className="text-sm text-slate-600 font-medium">5 Star Reviews</p>
              <p className="text-3xl font-bold text-green-600 mt-2">{stats?.reviewsByRating?.[5] || 0}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-lg">
          <CardContent className="pt-6">
            <div>
              <p className="text-sm text-slate-600 font-medium">Low Ratings (&lt;3)</p>
              <p className="text-3xl font-bold text-red-600 mt-2">
                {((stats?.reviewsByRating?.[1] || 0) + (stats?.reviewsByRating?.[2] || 0))}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex gap-4 flex-wrap items-end">
        <div className="relative flex-1 min-w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by patient, doctor, or comment..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-10 bg-white border-slate-200 focus:border-primary"
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant={ratingFilter === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setRatingFilter("all")}
          >
            All Ratings
          </Button>
          {[5, 4, 3].map((rating) => (
            <Button
              key={rating}
              variant={ratingFilter === rating ? "default" : "outline"}
              size="sm"
              onClick={() => setRatingFilter(rating)}
              className="gap-1"
            >
              {rating} <Star className="h-3 w-3 fill-current" />
            </Button>
          ))}
        </div>
      </div>

      {/* Reviews Table */}
      <Card className="border-0 shadow-lg overflow-hidden">
        <CardHeader className="border-b border-slate-200 pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">
              Reviews
              <span className="ml-2 inline-block bg-slate-100 text-slate-700 px-3 py-1 rounded-full text-sm font-semibold">
                {filteredReviews.length}
              </span>
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/50 border-b border-slate-200">
                  <TableHead className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Patient</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Doctor</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Rating</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Comment</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 uppercase tracking-wider">Date</TableHead>
                  <TableHead className="text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredReviews.map((review, index) => (
                  <TableRow
                    key={review._id}
                    className={`border-b border-slate-100 hover:bg-slate-50/50 transition-colors ${
                      index % 2 === 0 ? "bg-white" : "bg-slate-50/30"
                    } ${review.flagged ? "bg-red-50" : ""}`}
                  >
                    <TableCell className="font-medium text-slate-900">
                      {review.patientName}
                    </TableCell>
                    <TableCell className="text-slate-600">
                      <div>
                        <p className="font-medium">Dr. {review.doctorName}</p>
                        <p className="text-xs text-slate-500">{review.doctorSpecialization}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {renderStars(review.rating)}
                        <span className="text-sm font-semibold text-slate-700">{review.rating}/5</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-slate-600 max-w-xs truncate">
                      {review.comment || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-slate-500">
                      {new Date(review.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          className={`h-8 w-8 p-0 ${
                            review.flagged
                              ? "text-orange-600 hover:bg-orange-50"
                              : "text-slate-500 hover:bg-slate-100"
                          }`}
                          onClick={() => setFlaggingReview(review)}
                          title={review.flagged ? "Unflag" : "Flag"}
                        >
                          <Flag className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-red-600 hover:bg-red-50"
                          onClick={() => setDeletingReview(review)}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredReviews.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-12">
                      <EmptyState
                        icon={Star}
                        title="No reviews found"
                        description="Try adjusting your search or rating filters"
                      />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingReview} onOpenChange={() => setDeletingReview(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Review</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this review? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteReview} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Flag Confirmation */}
      <AlertDialog open={!!flaggingReview} onOpenChange={() => setFlaggingReview(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {flaggingReview?.flagged ? "Unflag Review" : "Flag Review"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {flaggingReview?.flagged
                ? "This review will be marked as normal."
                : "This review will be flagged for further review or removal."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleFlagReview} className="bg-warning text-warning-foreground hover:bg-warning/90">
              {flaggingReview?.flagged ? "Unflag" : "Flag"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminReviews;
