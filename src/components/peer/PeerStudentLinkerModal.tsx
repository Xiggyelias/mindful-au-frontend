import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  Radio,
  Search,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Shield,
  Clock,
  ArrowRight,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export interface AssignedStudentItem {
  session_id: number;
  student_id: number;
  student_name: string;
  is_anonymous: boolean;
  status: string;
  spatial_lounge_active: boolean;
  requested_at?: string | null;
  updated_at?: string | null;
  last_seen_at?: string | null;
}

interface PeerStudentLinkerModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignedStudents: AssignedStudentItem[];
  currentSessionId: string | null;
  isLoading: boolean;
  onSelectStudent: (student: AssignedStudentItem) => void;
  onRefresh: () => void;
}

export const PeerStudentLinkerModal: React.FC<PeerStudentLinkerModalProps> = ({
  isOpen,
  onClose,
  assignedStudents,
  currentSessionId,
  isLoading,
  onSelectStudent,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState("");

  const filtered = assignedStudents.filter((s) =>
    s.student_name.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[540px] bg-background border border-success/30 text-foreground shadow-2xl">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-success">
              <Users className="w-5 h-5 text-success" />
              Link Assigned Student to Meadow
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              onClick={onRefresh}
              disabled={isLoading}
              title="Refresh assigned students list"
              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-card"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-success" : ""}`} />
            </Button>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Choose which assigned student you want to talk with in the private 1-on-1 Spatial Audio Meadow.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Search bar */}
          {assignedStudents.length > 3 && (
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                placeholder="Search assigned students..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-9 bg-card border-border text-foreground text-xs placeholder:text-muted-foreground rounded-xl"
              />
            </div>
          )}

          {/* Student List */}
          <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
            {isLoading && assignedStudents.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <RefreshCw className="w-6 h-6 animate-spin text-success mx-auto" />
                <p className="text-xs text-muted-foreground">Fetching your assigned students...</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center rounded-2xl border border-dashed border-border bg-card/40 p-6 space-y-2">
                <Users className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-sm font-semibold text-muted-foreground">
                  {assignedStudents.length === 0 ? "No Active Assignments Found" : "No Matching Students"}
                </p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  {assignedStudents.length === 0
                    ? "Once a student is assigned to you in Peer Support, they will appear here so you can invite them into the Heart-to-Heart Meadow."
                    : "Try a different search query to find your student."}
                </p>
              </div>
            ) : (
              filtered.map((student) => {
                const isSelected = String(student.session_id) === String(currentSessionId);

                return (
                  <div
                    key={student.session_id}
                    className={`rounded-xl border p-3 transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? "bg-success/40 border-success/50 shadow-md "
                        : "bg-card/60 border-border hover:bg-card hover:border-border"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 border ${
                          isSelected
                            ? "bg-success/20 border-success/50 text-success"
                            : "bg-muted border-border text-muted-foreground"
                        }`}
                      >
                        {student.student_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {student.student_name}
                          </p>
                          {student.is_anonymous && (
                            <span className="text-[10px] font-medium bg-muted text-muted-foreground border border-border px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <Shield className="w-2.5 h-2.5" /> Anon
                            </span>
                          )}
                          {student.spatial_lounge_active && (
                            <span className="text-[10px] font-semibold bg-success/20 text-success border border-success/30 px-1.5 py-0.2 rounded-full flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                              Meadow Open
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                          <span className="capitalize">{student.status}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {student.updated_at
                              ? formatDistanceToNow(new Date(student.updated_at), { addSuffix: true })
                              : "Recently"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div>
                      {isSelected ? (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-success bg-success/10 border border-success/20 px-3 py-1.5 rounded-xl">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Linked</span>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => {
                            onSelectStudent(student);
                            onClose();
                          }}
                          className="bg-success hover:bg-success/90 text-foreground text-xs h-8 px-3 rounded-xl gap-1 shadow-sm font-semibold"
                        >
                          <span>Connect</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer info */}
        <div className="pt-2 border-t border-border/80 flex items-center justify-between text-[11px] text-muted-foreground">
          <div className="flex items-center gap-1 text-success">
            <Sparkles className="w-3.5 h-3.5" />
            <span>1-on-1 Proximity Audio Lounge</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
