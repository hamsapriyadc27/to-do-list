import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Minus,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Priority, Task } from '../types/task';
import { formatFullWeekdayDate, isTaskOverdue } from '../utils/dates';

interface TaskCardProps {
  task: Task;
  todayStr: string;
  isAnimatingComplete: boolean;
  isBusy: boolean;
  onToggleComplete: (task: Task) => void;
  onEdit: (task: Task, triggerEl: HTMLElement | null) => void;
  onDelete: (task: Task) => void;
}

const PRIORITY_META: Record<
  Priority,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  high: {
    label: 'High priority',
    colorClass: 'text-[#B91C1C]',
    Icon: ArrowUp,
  },
  medium: {
    label: 'Medium priority',
    colorClass: 'text-[#92400E]',
    Icon: Minus,
  },
  low: {
    label: 'Low priority',
    colorClass: 'text-[#524C5E]',
    Icon: ArrowDown,
  },
};

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  todayStr,
  isAnimatingComplete,
  isBusy,
  onToggleComplete,
  onEdit,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const isCompleted = Boolean(task.completed_at);
  const isStruck = isCompleted || isAnimatingComplete;
  const isCheckedVisual = isCompleted || isAnimatingComplete;
  const overdue = isTaskOverdue(task.due_date, task.completed_at, todayStr);
  const priorityInfo = PRIORITY_META[task.priority];
  const PriorityIcon = priorityInfo.Icon;

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  return (
    <div
      className={`relative px-3.5 sm:px-5 py-3.5 border-b border-[#E5DFD3] last:border-b-0 transition-colors ${
        isCheckedVisual ? 'bg-[#ECFBF3]' : 'bg-[#FFFDF7] hover:bg-[#FAF6EC]'
      }`}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        {/* Left: Mint Checkbox */}
        <button
          type="button"
          role="checkbox"
          aria-checked={isCheckedVisual}
          disabled={isBusy}
          aria-label={
            isCompleted ? `Reopen task: ${task.title}` : `Complete task: ${task.title}`
          }
          onClick={() => onToggleComplete(task)}
          className="min-w-[44px] min-h-[44px] -ml-2 -mt-1.5 flex items-center justify-center rounded-lg shrink-0 group disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F2A]"
        >
          <span
            className={`w-6 h-6 rounded-md border-[1.5px] border-[#231F2A] flex items-center justify-center transition-colors duration-150 ${
              isCheckedVisual
                ? 'bg-[#98ECC5] text-[#1E1B24] shadow-[1.5px_1.5px_0px_#231F2A]'
                : 'bg-white group-hover:bg-[#F3EEF8]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-3.5 h-3.5"
              aria-hidden="true"
            >
              <path
                d="M5 12.5L9.5 17L19 7.5"
                className={`checkmark-path ${isCheckedVisual ? 'checkmark-path--checked' : ''}`}
              />
            </svg>
          </span>
        </button>

        {/* Middle: Title, optional notes, optional due date & priority, and uncrossed completion date */}
        <div className="flex-1 min-w-0 pt-0.5">
          <div
            className={`text-[15px] sm:text-[15.5px] font-medium leading-snug break-words transition-colors ${
              isStruck ? 'text-[#5A5466]' : 'text-[#1E1B24]'
            }`}
          >
            <span className={`strike-text ${isStruck ? 'strike-text--active' : ''}`}>
              {task.title}
            </span>
          </div>

          {task.notes && (
            <p
              className={`mt-1 text-xs sm:text-[13px] leading-relaxed break-words ${
                isStruck ? 'text-[#6A6475]' : 'text-[#524C5E]'
              }`}
            >
              {task.notes}
            </p>
          )}

          {(task.due_date || task.priority !== 'medium') && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              {task.due_date && (
                <span
                  className={`inline-flex flex-wrap items-center gap-1.5 ${
                    overdue && !isStruck
                      ? 'font-medium text-[#B91C1C]'
                      : isStruck
                      ? 'text-[#5A5466]'
                      : 'text-[#443E50]'
                  }`}
                >
                  {overdue && !isCompleted ? (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  {overdue && !isCompleted && (
                    <>
                      <span>Overdue</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span
                    className={`strike-text strike-text--due ${
                      isStruck ? 'strike-text--active' : ''
                    }`}
                  >
                    {formatFullWeekdayDate(task.due_date)}
                  </span>
                </span>
              )}

              {task.due_date && task.priority !== 'medium' && (
                <span aria-hidden="true" className="text-[#9E96AC]">
                  ·
                </span>
              )}

              {task.priority !== 'medium' && (
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    isStruck ? 'text-[#5A5466]' : priorityInfo.colorClass
                  }`}
                >
                  <PriorityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{priorityInfo.label}</span>
                </span>
              )}
            </div>
          )}

          {task.completed_at && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Completed on {formatFullWeekdayDate(task.completed_at)}</span>
            </p>
          )}
        </div>

        {/* Right: Three-dot Menu */}
        <div ref={menuContainerRef} className="relative shrink-0 -mr-2 -mt-1.5">
          <button
            ref={menuButtonRef}
            type="button"
            disabled={isBusy}
            aria-label={`Task options for ${task.title}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#524C5E] hover:text-[#1E1B24] hover:bg-[#EFEAE0] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F2A] transition-colors"
          >
            <MoreVertical className="w-4 h-4" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Task options"
              className="paper-card absolute right-0 top-10 z-30 w-44 rounded-xl py-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(task, menuButtonRef.current);
                }}
                className="w-full min-h-[40px] px-3 py-2 flex items-center gap-2 text-left text-xs sm:text-sm font-medium text-[#1E1B24] hover:bg-[#F3EEF8] focus-visible:outline-none focus-visible:bg-[#F3EEF8] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-[#524C5E]" aria-hidden="true" />
                <span>Edit details</span>
              </button>

              <div className="my-0.5 border-t border-[#E5DFD3]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(task);
                }}
                className="w-full min-h-[40px] px-3 py-2 flex items-center gap-2 text-left text-xs sm:text-sm font-medium text-[#B91C1C] hover:bg-[#FEE2E2]/60 focus-visible:outline-none focus-visible:bg-[#FEE2E2]/60 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete task</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
