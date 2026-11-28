export interface Job {
  id: number;
  customerName: string;
  material: string;
  createdDate: string;
  /** 'rectangle', 'l' or 'u'. Empty until a design has been saved. */
  shape: string;
  /** Measurements in inches as JSON, e.g. {"width":96,"depth":24}. Empty until saved. */
  dimensionsJson: string;
  /** Ids of the edges chosen for finishing as JSON, e.g. ["top","left"]. Empty until saved. */
  finishedEdgesJson: string;
  /** 'eased', 'bevel' or 'bullnose'. Empty for jobs saved before profiles existed. */
  edgeProfile: string;
  /** Sink and hob cutout records as JSON array. Empty until cutouts are added. */
  cutoutsJson: string;
  /** Number of convex outside corners receiving special treatment. */
  treatedOutsideCorners: number;
}

export type NewJob = Pick<Job, 'customerName' | 'material'>;

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const reasons = problem?.errors ? Object.values(problem.errors).flat().join(' ') : '';
    throw new Error(reasons || `Request failed (${response.status})`);
  }
  return response.json();
}

export const getJobs = () => request<Job[]>('/api/jobs');
export const getJob = (id: number) => request<Job>(`/api/jobs/${id}`);
export const createJob = (job: NewJob) => request<Job>('/api/jobs', 'POST', job);
export const updateJob = (job: Job) => request<Job>(`/api/jobs/${job.id}`, 'PUT', job);
