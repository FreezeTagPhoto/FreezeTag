"use client";
import { useContext, useEffect, useState } from "react";
import styles from "./page.module.css";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";
import { UserContext } from "@/components/Auth/AuthGate";
import { UserHasPerm } from "@/api/permissions/permshelpers";
import { Ban, Clipboard, Info, ReceiptText } from "lucide-react";
import {
    describeJobItem,
    JobDetails,
    jobCountsDescription,
    jobOutcome,
    JobOutcome,
    jobProgress,
    jobStatusLabel,
    JobSummary,
} from "@/api/jobs/jobshelpers";
import JobsLister from "@/api/jobs/jobslister";
import ProgressBar from "@/components/UI/ProgressBar/ProgressBar";
import JobsCanceller from "@/api/jobs/jobscanceller";
import JobsDetailer from "@/api/jobs/jobsdetailer";
import Dialog from "@/components/UI/Dialog/Dialog";

const POLLING_FREQUENCY = 500; // milliseconds

const OUTCOME_STATUS_CLASS: Record<JobOutcome, string> = {
    running: "",
    succeeded: "",
    partial: styles.job_status_partial,
    failed: styles.job_status_cancelled,
    cancelled: styles.job_status_cancelled,
};

const OUTCOME_BAR_COLOR: Record<
    JobOutcome,
    "red" | "green" | "yellow" | undefined
> = {
    running: undefined,
    succeeded: "green",
    partial: "yellow",
    failed: "red",
    cancelled: "red",
};

function JobItemSection({
    title,
    items,
    failed = false,
}: {
    title: string;
    items?: unknown[];
    failed?: boolean;
}) {
    const count = items?.length ?? 0;
    return (
        <>
            <h3
                className={`${styles.dialog_titles} ${failed && count > 0 ? styles.job_status_cancelled : ""}`}
            >
                {title} ({count})
            </h3>
            {items?.map((val, idx) => (
                <p
                    key={idx}
                    className={styles.dialogTagPill}
                    title={JSON.stringify(val)}
                >
                    {describeJobItem(val)}
                </p>
            ))}
        </>
    );
}

export default function Home() {
    const [jobs, setJobs] = useState<JobSummary[]>([]);

    const [loaded, setLoaded] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const currentUser = useContext(UserContext);
    const userCanCancelJobs = UserHasPerm(currentUser, "write:jobs");

    const [jobDetails, setJobDetails] = useState<JobDetails | undefined>(
        undefined,
    );

    const JobsComparator = (a: JobSummary, b: JobSummary) => {
        const a_finished = a.status === "Finished";
        const b_finished = b.status === "Finished";

        const a_cancelled = a.status === "Cancelled";
        const b_cancelled = b.status === "Cancelled";

        const a_done = a_finished || a_cancelled;
        const b_done = b_finished || b_cancelled;

        if (a_done && b_done) {
            if (a_finished && b_cancelled) {
                return 1;
            } else if (a_cancelled && b_finished) {
                return -1;
            }
        } else if (a_done) {
            return 1;
        } else if (b_done) {
            return -1;
        }

        return a.uuid.localeCompare(b.uuid);
    };

    useEffect(() => {
        const fetchJobs = async () => {
            const result = await JobsLister();
            if (result.ok) {
                setJobs(result.value.sort(JobsComparator));
                setError(null);
            } else {
                setError(`Couldn't load jobs: ${result.error.message}`);
            }
            setLoaded(true);
        };
        // fetch right away instead of waiting for the first poll
        void fetchJobs();
        const interval_id = setInterval(fetchJobs, POLLING_FREQUENCY);
        return () => {
            clearInterval(interval_id);
        };
    }, []);

    return (
        <main className={styles.main}>
            <h1 className={styles.h1}>Job Management</h1>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            {!loaded ? (
                <p>Loading jobs…</p>
            ) : jobs.length === 0 ? (
                <p>No jobs running</p>
            ) : (
                <div className={styles.job_container}>
                    {jobs.map((job) => {
                        const outcome = jobOutcome(job);
                        const statusClass = OUTCOME_STATUS_CLASS[outcome];
                        return (
                            <div key={job.uuid} className={styles.job_row}>
                                <div
                                    className={`${styles.job_item} ${styles.job_name}`}
                                    title={job.title}
                                >
                                    <p className={styles.job_preview}>
                                        {job.title}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    className={`${styles.job_item} ${styles.job_item_button}`}
                                    onClick={() =>
                                        navigator.clipboard.writeText(job.uuid)
                                    }
                                    title="Copy UUID"
                                >
                                    <Clipboard className={styles.icon} />
                                    <p className={styles.job_item_label}>
                                        UUID
                                    </p>
                                </button>
                                <div
                                    className={`${styles.job_item} ${styles.job_status}`}
                                    title={jobCountsDescription(job)}
                                >
                                    <Info
                                        className={`${styles.icon} ${statusClass}`}
                                    />
                                    <p
                                        className={`${styles.job_preview} ${statusClass}`}
                                    >
                                        {jobStatusLabel(job)}
                                    </p>
                                </div>
                                <div
                                    className={styles.job_item}
                                    title={jobCountsDescription(job)}
                                >
                                    <ProgressBar
                                        progress={jobProgress(job)}
                                        className={styles.job_progress}
                                        color={OUTCOME_BAR_COLOR[outcome]}
                                    />
                                </div>
                                <button
                                    type="button"
                                    className={`${styles.job_item} ${styles.job_item_button}`}
                                    onClick={() =>
                                        JobsDetailer(job.uuid).then(
                                            (details) => {
                                                if (details.ok) {
                                                    setJobDetails(
                                                        details.value,
                                                    );
                                                } else {
                                                    console.error(
                                                        "Issue with jobs detailer!",
                                                    );
                                                }
                                            },
                                        )
                                    }
                                    title="Job Details"
                                >
                                    <ReceiptText className={styles.icon} />
                                    <p className={styles.job_item_label}>
                                        Details
                                    </p>
                                </button>
                                <button
                                    type="button"
                                    className={`${styles.job_item} ${styles.job_item_button} ${styles.job_item_delete}`}
                                    onClick={() => JobsCanceller(job.uuid)}
                                    disabled={
                                        !userCanCancelJobs ||
                                        job.status === "Cancelled" ||
                                        job.status === "Finished"
                                    }
                                    title="Cancel Job"
                                >
                                    <Ban className={styles.icon} />
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
            <Dialog
                open={jobDetails !== undefined}
                onClose={() => setJobDetails(undefined)}
                ariaLabel="Viewing Job Details"
                title={`Viewing Job Details for ${jobDetails?.uuid}`}
                icon={<ReceiptText className={styles.dialogIcon} />}
                disableClose={false}
                size="lg"
            >
                <p className={styles.dialog_titles}>
                    Cancelled: {jobDetails?.cancelled ? "true" : "false"}
                </p>
                <h2 className={styles.dialog_header}>Job Components:</h2>
                <div className={styles.dialog_scrollable}>
                    <JobItemSection
                        title="Failed"
                        items={jobDetails?.failed}
                        failed
                    />
                    <JobItemSection
                        title="In-Progress"
                        items={jobDetails?.in_progress}
                    />
                    <JobItemSection
                        title="Completed"
                        items={jobDetails?.completed}
                    />
                </div>

                <div className={styles.dialogActions}>
                    <button
                        className={styles.button}
                        onClick={() => setJobDetails(undefined)}
                        disabled={false}
                    >
                        Close
                    </button>
                </div>
            </Dialog>
        </main>
    );
}
