import {
    describeJobItem,
    jobCountsDescription,
    jobOutcome,
    jobProgress,
    jobStatusLabel,
    JobSummary,
} from "@/api/jobs/jobshelpers";

function job(partial: Partial<JobSummary>): JobSummary {
    return {
        uuid: "u",
        title: "t",
        status: "Finished",
        complete: 0,
        errors: 0,
        in_progress: 0,
        ...partial,
    };
}

describe("api/jobs/jobshelpers", () => {
    it("jobOutcome tells success, partial failure, total failure, cancel and running apart", () => {
        expect(jobOutcome(job({ complete: 3 }))).toBe("succeeded");
        expect(jobOutcome(job({ complete: 2, errors: 1 }))).toBe("partial");
        expect(jobOutcome(job({ errors: 14 }))).toBe("failed");
        expect(jobOutcome(job({ status: "Cancelled", errors: 1 }))).toBe(
            "cancelled",
        );
        expect(jobOutcome(job({ status: "Waiting", in_progress: 2 }))).toBe(
            "running",
        );
    });

    it("jobStatusLabel mentions failures instead of a plain Finished", () => {
        expect(jobStatusLabel(job({ complete: 3 }))).toBe("Finished");
        expect(jobStatusLabel(job({ complete: 2, errors: 1 }))).toBe(
            "Finished · 1 failed",
        );
        expect(jobStatusLabel(job({ errors: 14 }))).toBe("Failed");
        expect(jobStatusLabel(job({ status: "Cancelled" }))).toBe("Cancelled");
        expect(
            jobStatusLabel(
                job({ status: "Cancelled", complete: 1, errors: 2 }),
            ),
        ).toBe("Cancelled · 2 failed");
        expect(
            jobStatusLabel(
                job({ status: "Running", errors: 1, in_progress: 3 }),
            ),
        ).toBe("Running · 1 failed");
        expect(jobStatusLabel(job({ status: "Waiting", in_progress: 3 }))).toBe(
            "Waiting",
        );
    });

    it("jobProgress handles empty jobs without dividing by zero", () => {
        expect(
            jobProgress(job({ complete: 1, errors: 1, in_progress: 2 })),
        ).toBe(0.5);
        expect(jobProgress(job({}))).toBe(1);
        expect(jobProgress(job({ status: "Waiting" }))).toBe(0);
    });

    it("jobCountsDescription lists all counts", () => {
        expect(
            jobCountsDescription(
                job({ complete: 1, errors: 2, in_progress: 3 }),
            ),
        ).toBe("1 done, 2 failed, 3 remaining");
    });

    it("describeJobItem reads the shapes the backend sends", () => {
        expect(
            describeJobItem({
                input: {
                    name: "ram-tagger",
                    input: { id: 1, filename: "a.jpeg" },
                },
                reason: "plugin failed to launch",
            }),
        ).toBe("a.jpeg: plugin failed to launch");
        expect(
            describeJobItem({
                input: { name: "notes.jpg" },
                reason: "not an image",
            }),
        ).toBe("notes.jpg: not an image");
        expect(describeJobItem({ reason: "cancelled" })).toBe("cancelled");
        expect(describeJobItem({ id: 2, filename: "b.jpeg" })).toBe("b.jpeg");
        expect(describeJobItem({ id: 7 })).toBe("image 7");
        expect(describeJobItem({ skipped: true })).toBe("skipped");
        expect(describeJobItem({ id: 3, skipped: true })).toBe(
            "image 3: skipped",
        );
        expect(describeJobItem({ other: 1 })).toBe('{"other":1}');
        expect(describeJobItem("plain")).toBe('"plain"');
    });
});
