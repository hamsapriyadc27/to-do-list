import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Loader2, X } from 'lucide-react';
import { Priority, Task, TaskEditDraft } from '../types/task';
import {
  formatFullWeekdayDate,
  getLocalTodayStr,
  getLocalTomorrowStr,
} from '../utils/dates';

interface TaskEditModalProps {
  task: Task | null;
  saving: boolean;
  errorMsg: string;
  onSave: (taskId: string, draft: TaskEditDraft) => void;
  onClose: () => void;
}

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export const TaskEditModal: React.FC<TaskEditModalProps> = ({
  task,
  saving,
  errorMsg,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [titleError, setTitleError] = useState('');

  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNotes(task.notes || '');
    setDueDate(task.due_date || '');
    setPriority(task.priority);
    setTitleError('');

    const frame = requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [task, saving, onClose]);

  if (!task) return null;

  const todayStr = getLocalTodayStr();
  const tomorrowStr = getLocalTomorrowStr();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError('Task title cannot be blank.');
      titleInputRef.current?.focus();
      return;
    }

    onSave(task.id, {
      title: trimmed,
      notes: notes.trim(),
      due_date: dueDate ? dueDate : null,
      priority,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B24]/40 backdrop-blur-[1.5px] p-0 sm:p-4"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-task-heading"
        className="paper-card-lg w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 id="edit-task-heading" className="text-lg font-bold text-[#1E1B24]">
            Edit task details
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close edit modal"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#524C5E] hover:text-[#1E1B24] hover:bg-[#EFEAE0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#231F2A]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="edit-task-title" className="block text-xs font-semibold text-[#1E1B24] mb-1">
              Title
            </label>
            <input
              ref={titleInputRef}
              id="edit-task-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError && e.target.value.trim()) setTitleError('');
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white border-[1.5px] border-[#231F2A] text-sm text-[#1E1B24] focus:outline-none focus:ring-2 focus:ring-[#9E84F7]"
            />
            {titleError && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#B91C1C]">
                {titleError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="edit-task-notes" className="block text-xs font-semibold text-[#1E1B24] mb-1">
              Notes <span className="font-normal text-[#524C5E]">(optional)</span>
            </label>
            <textarea
              id="edit-task-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes or reminders..."
              className="w-full px-3 py-2 rounded-xl bg-white border-[1.5px] border-[#231F2A] text-sm text-[#1E1B24] placeholder:text-[#7A7288] resize-y focus:outline-none focus:ring-2 focus:ring-[#9E84F7]"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="edit-task-date" className="text-xs font-semibold text-[#1E1B24]">
                Due date <span className="font-normal text-[#524C5E]">(optional)</span>
              </label>
              <span className="text-xs text-[#524C5E]">
                {dueDate ? formatFullWeekdayDate(dueDate) : 'No due date'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <button
                type="button"
                onClick={() => setDueDate(todayStr)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold border-[1.5px] border-[#231F2A] transition-colors ${
                  dueDate === todayStr ? 'bg-[#BDF3D8] text-[#1E1B24]' : 'bg-white text-[#443E50] hover:bg-[#F3EEF8]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDueDate(tomorrowStr)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold border-[1.5px] border-[#231F2A] transition-colors ${
                  dueDate === tomorrowStr ? 'bg-[#BDF3D8] text-[#1E1B24]' : 'bg-white text-[#443E50] hover:bg-[#F3EEF8]'
                }`}
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setDueDate('')}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold border-[1.5px] border-[#231F2A] transition-colors ${
                  dueDate === '' ? 'bg-[#DDD2FF] text-[#1E1B24]' : 'bg-white text-[#443E50] hover:bg-[#F3EEF8]'
                }`}
              >
                No date
              </button>
            </div>

            <div className="relative">
              <Calendar
                className="w-4 h-4 text-[#524C5E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="edit-task-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-white border-[1.5px] border-[#231F2A] text-sm text-[#1E1B24] focus:outline-none focus:ring-2 focus:ring-[#9E84F7]"
              />
            </div>
          </div>

          <div>
            <span id="edit-priority-label" className="block text-xs font-semibold text-[#1E1B24] mb-1.5">
              Priority
            </span>
            <div
              role="radiogroup"
              aria-labelledby="edit-priority-label"
              className="grid grid-cols-3 rounded-xl border-[1.5px] border-[#231F2A] overflow-hidden bg-[#F5F1E8]"
            >
              {PRIORITIES.map((item, idx) => {
                const selected = priority === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPriority(item.value)}
                    className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                      idx > 0 ? 'border-l-[1.5px] border-[#231F2A]' : ''
                    } ${
                      selected
                        ? 'bg-[#DDD2FF] text-[#1E1B24]'
                        : 'bg-white text-[#524C5E] hover:text-[#1E1B24]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg bg-[#FEE2E2] border border-[#B91C1C]/40 px-3 py-2 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border-[1.5px] border-[#231F2A] bg-white hover:bg-[#F5F1E8] text-xs sm:text-sm font-semibold text-[#1E1B24] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="paper-btn min-h-[44px] px-5 py-2 rounded-xl bg-[#DDD2FF] hover:bg-[#D0C1FF] text-[#1E1B24] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving...' : 'Save changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
