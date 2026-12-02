import React from 'react';
import { Check, AlertTriangle, RotateCcw } from 'lucide-react';
import { getWorkflowStageIndex, WORKFLOW_STEPPER_STAGES } from '@/lib/workflow';
import type { IssueStatus } from '@/types/app.types';

interface LifecycleStepperProps {
  status: IssueStatus;
}

export function LifecycleStepper({ status }: LifecycleStepperProps) {
  if (status === 'REJECTED') {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-3 text-rose-800">
        <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
        <div className="text-sm">
          <span className="font-semibold">Report Rejected:</span> Closed by campus administration. Check the notes below for details.
        </div>
      </div>
    );
  }

  const activeIdx = getWorkflowStageIndex(status);

  return (
    <div className="space-y-3">
      {status === 'REOPENED' && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-orange-800">
          <RotateCcw className="h-4 w-4 text-orange-600 shrink-0" />
          <span>Ticket Reopened by Reporter — awaiting follow-up inspection and dispatch.</span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {WORKFLOW_STEPPER_STAGES.map((stage, idx) => {
          const isCompleted = idx < activeIdx || status === 'RESOLVED';
          const isCurrent = idx === activeIdx && status !== 'RESOLVED';

          return (
            <div key={stage.status} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold border transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-civic-blue border-civic-blue text-white ring-4 ring-blue-100'
                        : 'bg-white border-civic-border-strong text-civic-subtle'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                {idx < WORKFLOW_STEPPER_STAGES.length - 1 && (
                  <div
                    className={`hidden sm:block h-0.5 flex-1 ${
                      idx < activeIdx ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>
              <span
                className={`text-xs font-medium ${
                  isCurrent
                    ? 'text-civic-blue font-semibold'
                    : isCompleted
                      ? 'text-civic-heavy'
                      : 'text-civic-subtle'
                }`}
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
