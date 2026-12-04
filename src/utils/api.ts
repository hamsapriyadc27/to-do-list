import { Priority, Task } from '../types/task';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error
        ? payload.error
        : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export async function fetchTasks(accessToken: string): Promise<Task[]> {
  const data = await requestJson<{ tasks: Task[] }>('/api/tasks', accessToken, {
    method: 'GET',
  });
  return data.tasks;
}

export async function createTask(accessToken: string, title: string): Promise<Task> {
  const data = await requestJson<{ task: Task }>('/api/tasks', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  return data.task;
}

export interface UpdateTaskPayload {
  title?: string;
  notes?: string;
  due_date?: string | null;
  priority?: Priority;
  completed?: boolean;
}

export async function updateTask(
  accessToken: string,
  id: string,
  payload: UpdateTaskPayload
): Promise<Task> {
  const data = await requestJson<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.task;
}

export async function deleteTask(accessToken: string, id: string): Promise<Task> {
  const data = await requestJson<{ deleted: boolean; task: Task }>(
    `/api/tasks/${encodeURIComponent(id)}`,
    accessToken,
    {
      method: 'DELETE',
    }
  );
  return data.task;
}

export async function restoreTask(accessToken: string, id: string): Promise<Task> {
  const data = await requestJson<{ task: Task }>(
    `/api/tasks/${encodeURIComponent(id)}/restore`,
    accessToken,
    {
      method: 'POST',
    }
  );
  return data.task;
}
