import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { AlertCircle, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { AuthPanel, SetupNotice } from './components/AuthPanel';
import { TaskCard } from './components/TaskCard';
import { TaskEditModal } from './components/TaskEditModal';
import { Toast, ToastData } from './components/Toast';
import { FilterTab, Task, TaskEditDraft } from './types/task';
import {
  ApiError,
  createTask,
  deleteTask,
  fetchTasks,
  restoreTask,
  updateTask,
} from './utils/api';
import { getLocalTodayStr } from './utils/dates';
import { getSupabaseClient, loadSupabaseConfig } from './utils/supabaseClient';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All' },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export default function App() {
  const [configLoading, setConfigLoading] = useState(true);
  const [supabaseClient, setSupabaseClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [filterTab, setFilterTab] = useState<FilterTab>('open');
  const [todayStr, setTodayStr] = useState(() => getLocalTodayStr());

  const [quickTitle, setQuickTitle] = useState('');
  const [quickAddError, setQuickAddError] = useState('');
  const [addingTask, setAddingTask] = useState(false);
  const quickInputRef = useRef<HTMLInputElement>(null);

  const [animatingIds, setAnimatingIds] = useState<Set<string>>(() => new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());

  const [actionError, setActionError] = useState<{
    message: string;
    onRetry?: () => void;
  } | null>(null);

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const editTriggerRef = useRef<HTMLElement | null>(null);

  const [toast, setToast] = useState<ToastData | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Keep local calendar date fresh across midnight
  useEffect(() => {
    const refreshToday = () => {
      const current = getLocalTodayStr();
      setTodayStr((prev) => (prev === current ? prev : current));
    };
    const interval = window.setInterval(refreshToday, 60_000);
    window.addEventListener('focus', refreshToday);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshToday);
    };
  }, []);

  // Load Supabase config and initialize Auth session listener
  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;

    (async () => {
      const config = await loadSupabaseConfig();
      if (!active) return;

      if (!config.configured || !config.supabaseUrl || !config.supabasePublishableKey) {
        setConfigLoading(false);
        setAuthReady(true);
        return;
      }

      const client = getSupabaseClient(config.supabaseUrl, config.supabasePublishableKey);
      setSupabaseClient(client);

      const { data } = await client.auth.getSession();
      if (!active) return;
      setSession(data.session ?? null);
      setConfigLoading(false);
      setAuthReady(true);

      const authListener = client.auth.onAuthStateChange((_event, nextSession) => {
        setSession(nextSession ?? null);
      });
      subscription = authListener.data.subscription;
    })();

    return () => {
      active = false;
      subscription?.unsubscribe();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const getValidAccessToken = useCallback(async (): Promise<string | null> => {
    if (!supabaseClient) return session?.access_token ?? null;
    const { data } = await supabaseClient.auth.getSession();
    return data.session?.access_token ?? session?.access_token ?? null;
  }, [supabaseClient, session]);

  const loadUserTasks = useCallback(async () => {
    const token = await getValidAccessToken();
    if (!token) {
      setTasks([]);
      return;
    }

    setLoadingTasks(true);
    setLoadError('');
    try {
      const data = await fetchTasks(token);
      setTasks(data);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not load your tasks. Please try again.';
      setLoadError(msg);
    } finally {
      setLoadingTasks(false);
    }
  }, [getValidAccessToken]);

  useEffect(() => {
    if (!authReady) return;
    if (session?.access_token) {
      void loadUserTasks();
    } else {
      setTasks([]);
      setLoadError('');
      setActionError(null);
    }
  }, [authReady, session?.user?.id, session?.access_token, loadUserTasks]);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((nextToast: Omit<ToastData, 'id'>, duration = 6500) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ ...nextToast, id });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
      toastTimerRef.current = null;
    }, duration);
  }, []);

  const handleSignOut = async () => {
    if (!supabaseClient) return;
    dismissToast();
    setActionError(null);
    await supabaseClient.auth.signOut();
    setTasks([]);
    setSession(null);
  };

  const handleQuickAdd = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) {
      setQuickAddError('Please enter a task title.');
      quickInputRef.current?.focus();
      return;
    }

    const token = await getValidAccessToken();
    if (!token) {
      setQuickAddError('Your session expired. Please sign in again.');
      return;
    }

    setQuickAddError('');
    setAddingTask(true);
    try {
      const created = await createTask(token, trimmed);
      setTasks((prev) => [created, ...prev]);
      setQuickTitle('');
      if (filterTab === 'completed') {
        setFilterTab('open');
      }
      requestAnimationFrame(() => {
        quickInputRef.current?.focus();
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Failed to save task. Your text was kept—please retry.';
      setQuickAddError(msg);
      quickInputRef.current?.focus();
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleComplete = async (task: Task) => {
    const token = await getValidAccessToken();
    if (!token) {
      setActionError({ message: 'Your session expired. Please sign in again.' });
      return;
    }

    const willComplete = !task.completed_at;
    setActionError(null);

    if (!willComplete) {
      // Reopen task
      setBusyIds((prev) => new Set(prev).add(task.id));
      try {
        const updated = await updateTask(token, task.id, { completed: false });
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Could not reopen task. Please try again.';
        setActionError({
          message: msg,
          onRetry: () => void handleToggleComplete(task),
        });
      } finally {
        setBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(task.id);
          return next;
        });
      }
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setBusyIds((prev) => new Set(prev).add(task.id));
    if (!prefersReducedMotion) {
      setAnimatingIds((prev) => new Set(prev).add(task.id));
    }

    try {
      const [updated] = await Promise.all([
        updateTask(token, task.id, { completed: true }),
        prefersReducedMotion ? Promise.resolve() : sleep(520),
      ]);
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not mark task complete. Restored previous state.';
      setActionError({
        message: msg,
        onRetry: () => void handleToggleComplete(task),
      });
    } finally {
      setAnimatingIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  };

  const handleOpenEdit = (task: Task, triggerEl: HTMLElement | null) => {
    editTriggerRef.current = triggerEl;
    setEditError('');
    setEditingTask(task);
  };

  const handleCloseEdit = useCallback(() => {
    setEditingTask(null);
    setEditError('');
    const target = editTriggerRef.current;
    editTriggerRef.current = null;
    if (target && document.contains(target)) {
      requestAnimationFrame(() => target.focus());
    }
  }, []);

  const handleSaveEdit = async (taskId: string, draft: TaskEditDraft) => {
    const token = await getValidAccessToken();
    if (!token) {
      setEditError('Your session expired. Please sign in again.');
      return;
    }

    setSavingEdit(true);
    setEditError('');
    try {
      const updated = await updateTask(token, taskId, {
        title: draft.title,
        notes: draft.notes,
        due_date: draft.due_date,
        priority: draft.priority,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      setSavingEdit(false);
      handleCloseEdit();
    } catch (err) {
      setSavingEdit(false);
      setEditError(
        err instanceof ApiError ? err.message : 'Failed to save changes. Please retry.'
      );
    }
  };

  const handleUndoDelete = useCallback(
    async (taskToRestore: Task) => {
      const token = await getValidAccessToken();
      if (!token) {
        setActionError({ message: 'Your session expired. Please sign in again.' });
        return;
      }

      setToast((curr) => (curr ? { ...curr, actionBusy: true } : null));
      try {
        const restored = await restoreTask(token, taskToRestore.id);
        setTasks((prev) => {
          if (prev.some((t) => t.id === restored.id)) return prev;
          return [restored, ...prev].sort((a, b) =>
            b.created_at.localeCompare(a.created_at)
          );
        });
        dismissToast();
      } catch (err) {
        dismissToast();
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Could not restore deleted task. Please retry.';
        setActionError({
          message: msg,
          onRetry: () => void handleUndoDelete(taskToRestore),
        });
      }
    },
    [getValidAccessToken, dismissToast]
  );

  const handleDeleteTask = async (task: Task) => {
    const token = await getValidAccessToken();
    if (!token) {
      setActionError({ message: 'Your session expired. Please sign in again.' });
      return;
    }

    setActionError(null);
    setBusyIds((prev) => new Set(prev).add(task.id));
    try {
      const deletedRow = await deleteTask(token, task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast({
        message: 'Task deleted',
        actionLabel: 'Undo',
        onAction: () => void handleUndoDelete(deletedRow),
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not delete task. Please try again.';
      setActionError({
        message: msg,
        onRetry: () => void handleDeleteTask(task),
      });
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  };

  const openCount = useMemo(
    () => tasks.filter((t) => !t.completed_at).length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((t) => Boolean(t.completed_at)).length,
    [tasks]
  );

  const visibleTasks = useMemo(() => {
    if (filterTab === 'open') {
      return tasks.filter((t) => !t.completed_at);
    }
    if (filterTab === 'completed') {
      return tasks.filter((t) => Boolean(t.completed_at));
    }
    return tasks;
  }, [tasks, filterTab]);

  const anySaving = addingTask || busyIds.size > 0 || savingEdit;

  return (
    <div className="min-h-screen flex flex-col px-4 py-4 sm:px-6 sm:py-6">
      {/* Compact Top Account Bar */}
      <div className="max-w-[660px] w-full mx-auto flex items-center justify-end min-h-[36px] mb-2">
        {session?.user && (
          <div className="inline-flex items-center gap-2 text-xs text-[#4D4759] bg-[#FFFDF7] border-[1.5px] border-[#231F2A] rounded-full px-3 py-1 shadow-[2px_2px_0px_#231F2A] max-w-full">
            <span className="truncate max-w-[180px] sm:max-w-[260px] font-medium text-[#1E1B24]">
              {session.user.email}
            </span>
            <span aria-hidden="true" className="text-[#9E96AC]">
              ·
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1 font-semibold text-[#1E1B24] hover:text-[#6D28D9] focus-visible:outline-none focus-visible:underline whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3 h-3" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Centered Stationery Column */}
      <main className="max-w-[660px] w-full mx-auto flex-1 flex flex-col items-stretch pt-2 sm:pt-4 pb-16">
        {/* Centered Playful Wordmark */}
        <header className="text-center mb-6 sm:mb-7 select-none">
          <div className="inline-flex items-center justify-center gap-2.5 sm:gap-3">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0 -mt-1"
            >
              <path
                d="M12 3L15.2 12L12 21L8.8 12L12 3Z"
                fill="#DDD2FF"
                stroke="#231F2A"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
            <h1 className="wordmark-ink text-3xl sm:text-4xl font-extrabold tracking-tight leading-none">
              Done by Day
            </h1>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0 mt-1"
            >
              <circle
                cx="12"
                cy="12"
                r="6.5"
                fill="#98ECC5"
                stroke="#231F2A"
                strokeWidth="1.6"
              />
              <path
                d="M9.5 12.2L11.2 14L14.8 10.2"
                stroke="#231F2A"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </header>

        {/* Loading Config */}
        {configLoading && (
          <div className="paper-card-lg rounded-2xl p-8 flex items-center justify-center gap-2.5 text-sm font-medium text-[#4D4759]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading Done by Day…</span>
          </div>
        )}

        {/* Missing Supabase Configuration Setup Message */}
        {!configLoading && !supabaseClient && <SetupNotice />}

        {/* Signed-out Auth Panel */}
        {!configLoading && supabaseClient && !session && (
          <AuthPanel supabase={supabaseClient} />
        )}

        {/* Authenticated Checklist Workspace */}
        {!configLoading && supabaseClient && session && (
          <div className="space-y-4">
            {/* Wide Quick-Add Bar */}
            <div>
              <form
                onSubmit={(e) => void handleQuickAdd(e)}
                noValidate
                className="paper-card rounded-xl overflow-hidden flex items-stretch bg-[#FFFDF7]"
              >
                <input
                  ref={quickInputRef}
                  type="text"
                  value={quickTitle}
                  onChange={(e) => {
                    setQuickTitle(e.target.value);
                    if (quickAddError && e.target.value.trim()) {
                      setQuickAddError('');
                    }
                  }}
                  placeholder="Add a task…"
                  aria-label="Add a task"
                  aria-invalid={quickAddError ? 'true' : 'false'}
                  aria-describedby={quickAddError ? 'quick-add-error' : undefined}
                  disabled={addingTask}
                  className="flex-1 min-w-0 min-h-[48px] px-4 py-3 bg-transparent text-[15px] text-[#1E1B24] placeholder:text-[#7A7288] focus:outline-none disabled:opacity-70"
                />
                <button
                  type="submit"
                  disabled={addingTask}
                  className="min-w-[82px] sm:min-w-[96px] min-h-[48px] px-4 sm:px-6 bg-[#DDD2FF] hover:bg-[#CFC0FF] active:bg-[#C3B1FF] border-l-[1.5px] border-[#231F2A] text-sm font-bold text-[#1E1B24] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#231F2A] whitespace-nowrap shrink-0"
                >
                  {addingTask ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>{addingTask ? 'Adding' : 'Add'}</span>
                </button>
              </form>

              {quickAddError && (
                <div
                  id="quick-add-error"
                  role="alert"
                  className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#FEE2E2] border border-[#B91C1C]/40 px-3 py-2 text-xs font-medium text-[#991B1B]"
                >
                  <span>{quickAddError}</span>
                  {quickTitle.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleQuickAdd()}
                      className="font-bold underline hover:no-underline shrink-0"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Action Error Banner with Retry */}
            {actionError && (
              <div
                role="alert"
                className="paper-card rounded-xl bg-[#FEE2E2] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm text-[#991B1B]"
              >
                <span className="inline-flex items-center gap-2 font-medium min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="break-words">{actionError.message}</span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {actionError.onRetry && (
                    <button
                      type="button"
                      onClick={() => {
                        const retry = actionError.onRetry;
                        setActionError(null);
                        retry?.();
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[#231F2A] bg-white text-[#1E1B24] text-xs font-semibold hover:bg-[#FAF6EC]"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    className="text-xs font-semibold underline hover:no-underline"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* One Compact Checklist Panel */}
            <section
              aria-label="Checklist"
              className="paper-card-lg rounded-2xl overflow-hidden flex flex-col"
            >
              {/* Checklist Header with Open / Completed / All filter tabs */}
              <div className="px-4 sm:px-5 py-3 border-b-[1.5px] border-[#231F2A] bg-[#FAF6EC] flex flex-wrap items-center justify-between gap-2.5">
                <span className="font-[family-name:var(--font-display)] text-sm sm:text-base font-bold text-[#1E1B24]">
                  Checklist
                </span>

                <div
                  role="tablist"
                  aria-label="Filter tasks"
                  className="inline-flex items-center rounded-lg border-[1.5px] border-[#231F2A] bg-white overflow-hidden"
                >
                  {FILTER_TABS.map((tab, index) => {
                    const active = filterTab === tab.id;
                    const activeBg =
                      tab.id === 'all' ? 'bg-[#DDD2FF]' : 'bg-[#BDF3D8]';
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilterTab(tab.id)}
                        className={`min-h-[34px] px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#231F2A] ${
                          index > 0 ? 'border-l-[1.5px] border-[#231F2A]' : ''
                        } ${
                          active
                            ? `${activeBg} text-[#1E1B24]`
                            : 'text-[#524C5E] hover:text-[#1E1B24] hover:bg-[#F5F1E8]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Checklist Body */}
              <div className="min-h-[220px] flex flex-col">
                {loadingTasks ? (
                  <div className="divide-y divide-[#E5DFD3]" aria-label="Loading tasks">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="px-4 sm:px-5 py-4 flex items-center gap-3">
                        <div className="w-6 h-6 rounded-md bg-[#EAE5DA] animate-pulse shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-3/5 rounded bg-[#EAE5DA] animate-pulse" />
                          <div className="h-3 w-2/5 rounded bg-[#F1ECE2] animate-pulse" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : loadError ? (
                  <div className="flex-1 px-6 py-12 text-center flex flex-col items-center justify-center">
                    <p className="text-sm font-medium text-[#991B1B] max-w-md">{loadError}</p>
                    <button
                      type="button"
                      onClick={() => void loadUserTasks()}
                      className="paper-btn mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-[#DDD2FF] text-xs sm:text-sm font-semibold text-[#1E1B24] inline-flex items-center gap-2"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  </div>
                ) : visibleTasks.length === 0 ? (
                  <div className="flex-1 px-6 py-14 text-center flex flex-col items-center justify-center">
                    <p className="text-sm sm:text-base font-medium text-[#524C5E]">
                      {filterTab === 'completed'
                        ? 'No completed tasks yet.'
                        : 'Add your first task above.'}
                    </p>
                  </div>
                ) : (
                  <div>
                    {visibleTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        todayStr={todayStr}
                        isAnimatingComplete={animatingIds.has(task.id)}
                        isBusy={busyIds.has(task.id)}
                        onToggleComplete={(item) => void handleToggleComplete(item)}
                        onEdit={handleOpenEdit}
                        onDelete={(item) => void handleDeleteTask(item)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Slim Footer */}
              <footer className="px-4 sm:px-5 py-2.5 border-t-[1.5px] border-[#231F2A] bg-[#FAF6EC] flex items-center justify-between gap-3 text-xs font-medium text-[#524C5E]">
                <span className="tabular-nums">
                  {openCount} open · {completedCount} completed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {anySaving ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span className="tabular-nums">{visibleTasks.length} shown</span>
                  )}
                </span>
              </footer>
            </section>
          </div>
        )}
      </main>

      {/* Edit Task Modal */}
      <TaskEditModal
        task={editingTask}
        saving={savingEdit}
        errorMsg={editError}
        onSave={(taskId, draft) => void handleSaveEdit(taskId, draft)}
        onClose={handleCloseEdit}
      />

      {/* Undo Toast */}
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
