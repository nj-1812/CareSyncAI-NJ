import React from "react";
import { 
  ClipboardList, 
  Clock, 
  AlertOctagon, 
  Sparkles, 
  CheckSquare, 
  Square,
  Users,
  Activity
} from "lucide-react";
import { CopilotRecommendation } from "../utils/nurseCopilot";

interface NurseCopilotCardProps {
  patientId: string;
  patientName: string;
  recommendation: CopilotRecommendation;
  completedTasks: Record<string, boolean>;
  onToggleTask: (taskId: string) => void;
}

export function NurseCopilotCard({
  patientId,
  patientName,
  recommendation,
  completedTasks,
  onToggleTask
}: NurseCopilotCardProps) {
  
  const { priority, urgency, reason, checklist } = recommendation;

  // Calculate task summary metrics
  const patientTasks = checklist || [];
  const completedCount = patientTasks.filter(item => completedTasks[item.id]).length;
  const totalCount = patientTasks.length;
  const completionPercentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Priority styling offsets
  let priorityBgColors = "bg-emerald-950/40 text-emerald-300 border-emerald-900/30";
  let priorityDotClass = "bg-emerald-400";
  if (priority === "HIGH") {
    priorityBgColors = "bg-rose-950/40 text-rose-300 border-rose-900/30";
    priorityDotClass = "bg-rose-400";
  } else if (priority === "MEDIUM") {
    priorityBgColors = "bg-amber-950/40 text-amber-300 border-amber-900/30";
    priorityDotClass = "bg-amber-400";
  }

  // Urgency styling offsets
  let urgencyTextColors = "text-slate-400";
  if (urgency.includes("STAT")) {
    urgencyTextColors = "text-rose-400 font-extrabold animate-pulse";
  } else if (urgency.includes("Urgent")) {
    urgencyTextColors = "text-amber-400 font-extrabold";
  } else if (urgency.includes("Standard")) {
    urgencyTextColors = "text-sky-400";
  }

  return (
    <div key={patientId} className="mt-3 bg-[#0C0B14] border border-violet-950/40 rounded-xl p-4.5 select-text text-white animate-fade-in shadow-lg">
      
      {/* Header frame */}
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-violet-400 animate-pulse" />
          <h4 className="text-xs uppercase tracking-wider font-bold text-slate-100 font-sans">
            AI Nurse Copilot & Workflow Navigator
          </h4>
        </div>
        <span className="text-[9px] font-mono font-bold text-violet-400 uppercase tracking-widest bg-violet-950/30 px-1.5 py-0.5 rounded border border-violet-500/10">
          SECURE PROTOCOL
        </span>
      </div>

      {/* Overview stats badge layer */}
      <div className="flex flex-wrap items-center gap-2 mb-3.5">
        {/* Priority Badge */}
        <span className={`inline-flex items-center gap-1.5 py-0.5 px-2.5 rounded-full text-[10px] font-bold border ${priorityBgColors}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${priorityDotClass} inline-block`} />
          {priority} PRIORITY
        </span>

        {/* Urgency Badge */}
        <span className="inline-flex items-center gap-1 bg-slate-900 py-0.5 px-2.5 rounded-full text-[10px] text-slate-300 border border-white/5 font-sans">
          <Clock className="w-3 h-3 text-slate-400" />
          Urgency: <span className={urgencyTextColors}>{urgency}</span>
        </span>
      </div>

      {/* Clinical Reason Box */}
      <div className="bg-[#12111E] rounded-lg p-3 border border-violet-500/5 mb-4 text-xs select-text leading-relaxed font-sans text-slate-200">
        <span className="text-[10px] text-violet-400 font-mono block mb-1 uppercase tracking-widest font-bold">
          Decisional Reason
        </span>
        <p>&ldquo;{reason}&rdquo;</p>
      </div>

      {/* Actionable checklist header with task count progress */}
      <div className="mb-3.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 font-sans mb-1.5">
          <span className="flex items-center gap-1">
            <CheckSquare className="w-3.5 h-3.5 text-violet-400" />
            Supportive Care Action Items
          </span>
          <span className="font-mono text-slate-400">
            {completedCount}/{totalCount} Completed ({completionPercentage}%)
          </span>
        </div>

        {/* Progress bar */}
        <div className="bg-slate-900 h-1.5 rounded-full overflow-hidden border border-white/5">
          <div 
            className="h-full bg-gradient-to-r from-violet-600 to-indigo-400 rounded-full transition-all duration-300"
            style={{ width: `${completionPercentage}%` }}
          />
        </div>
      </div>

      {/* Interactive task checklist cards */}
      <div className="flex flex-col gap-2">
        {patientTasks.map((task) => {
          const isCompleted = !!completedTasks[task.id];
          return (
            <button
              key={task.id}
              onClick={() => onToggleTask(task.id)}
              className={`w-full text-left p-2.5 rounded-lg border transition-all duration-150 flex items-start gap-2.5 cursor-pointer ${
                isCompleted
                  ? "bg-[#0B1510] border-emerald-500/20 text-slate-400"
                  : "bg-slate-950 hover:bg-[#12101E] border-white/5 text-slate-200 hover:border-violet-500/10"
              }`}
            >
              {isCompleted ? (
                <CheckSquare className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-500 hover:text-violet-400 mt-0.5 shrink-0" />
              )}
              <span className={`text-[11px] font-sans leading-normal ${isCompleted ? "line-through text-slate-500" : ""}`}>
                {task.text}
              </span>
            </button>
          );
        })}
      </div>

      {/* Guidance safe footer */}
      <div className="mt-3.5 pt-2.5 border-t border-white/5 flex items-center justify-between text-[9px] text-slate-400 font-sans">
        <span className="flex items-center gap-1">
          <AlertOctagon className="w-3 h-3 text-violet-400" />
          Clinical decision workflow support. No active diagnosing of disease pathways in memory.
        </span>
        <span className="font-mono">
          CO-DRIVE v1.4
        </span>
      </div>

    </div>
  );
}
