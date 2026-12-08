export type JobSummary = {
    in_progress: number;
    complete: number;
    errors: number;
    uuid: string;
    status: string;
    title: string;
};

export type JobDetails = {
    // The job details endpoint is allowed to return anything in these arrays,
    // so for now we just use any and rely on knowledge of our input data to get what we expect

    /* eslint-disable @typescript-eslint/no-explicit-any */
    in_progress?: any[];
    completed?: any[];
    failed?: any[];
    /* eslint-enable @typescript-eslint/no-explicit-any */

    uuid: string;
    cancelled: boolean;
};

// How a job turned out, as far as the summary counts tell us.
// "Finished" from the backend only means nothing is left to run, not that it worked.
export type JobOutcome =
    | "running"
    | "succeeded"
    | "partial"
    | "failed"
    | "cancelled";

export function jobOutcome(job: JobSummary): JobOutcome {
    if (job.status === "Cancelled") return "cancelled";
    if (job.status !== "Finished") return "running";
    if (job.errors === 0) return "succeeded";
    if (job.complete === 0) return "failed";
    return "partial";
}

export function jobProgress(job: JobSummary): number {
    const total = job.complete + job.errors + job.in_progress;
    if (total === 0) return job.status === "Finished" ? 1 : 0;
    return (job.complete + job.errors) / total;
}

export function jobStatusLabel(job: JobSummary): string {
    const failed = job.errors > 0 ? ` · ${job.errors} failed` : "";
    switch (jobOutcome(job)) {
        case "succeeded":
            return "Finished";
        case "partial":
            return `Finished${failed}`;
        case "failed":
            return "Failed";
        case "cancelled":
            return `Cancelled${failed}`;
        default:
            return `${job.status}${failed}`;
    }
}

export function jobCountsDescription(job: JobSummary): string {
    return `${job.complete} done, ${job.errors} failed, ${job.in_progress} remaining`;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// Finds the file a job entry is about. Completed uploads have `filename`;
// failed uploads have `input.name`; plugin runs nest the image under
// `input.input` next to the plugin's own `name`, so prefer going deeper.
export function jobItemFilename(val: any): string | undefined {
    if (!val || typeof val !== "object") return undefined;
    if (typeof val.filename === "string") return val.filename;
    if (val.input && typeof val.input === "object") {
        return jobItemFilename(val.input);
    }
    return typeof val.name === "string" ? val.name : undefined;
}

// Turns one entry from the job details arrays into a readable line.
// Entries are free-form, so fall back to JSON for shapes we don't recognize.
export function describeJobItem(val: any): string {
    if (val && typeof val === "object") {
        const name =
            jobItemFilename(val) ??
            (typeof val.id === "number" ? `image ${val.id}` : undefined);
        if (typeof val.reason === "string") {
            return name ? `${name}: ${val.reason}` : val.reason;
        }
        if (val.skipped === true) return name ? `${name}: skipped` : "skipped";
        if (name) return name;
    }
    return JSON.stringify(val);
}
/* eslint-enable @typescript-eslint/no-explicit-any */
