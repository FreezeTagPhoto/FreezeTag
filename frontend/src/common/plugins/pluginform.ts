import PluginRunner, { PluginRunnerResult } from "@/api/plugins/pluginrunner";
import JobsDetailer, { JobsDetailResult } from "@/api/jobs/jobsdetailer";
import { describeJobItem } from "@/api/jobs/jobshelpers";
import { Err, Ok, Result } from "@/common/result";

export type PluginFormDeps = {
    run: (
        plugin: string,
        hook: string,
        imageIds: number | number[],
    ) => Promise<PluginRunnerResult>;
    getDetails: (uuid: string) => Promise<JobsDetailResult>;
    sleep: (ms: number) => Promise<void>;
};

const defaultDeps: PluginFormDeps = {
    run: PluginRunner,
    getDetails: JobsDetailer,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

const POLL_INTERVAL_MS = 1000;

// Batch hooks take every selected image; single-image hooks take the first.
export function pluginImageArg(
    hookSignature: string,
    imageIds: number[],
): number | number[] {
    return hookSignature === "image_batch" ? imageIds : imageIds[0];
}

/**
 * Runs a plugin's generate_form hook and waits for the job to produce its form.
 * Resolves to the form's HTML, or a message saying why there isn't one.
 */
export async function requestPluginForm(
    plugin: string,
    hook: string,
    imageIds: number | number[],
    deps: PluginFormDeps = defaultDeps,
): Promise<Result<string, string>> {
    const started = await deps.run(plugin, hook, imageIds);
    if (!started.ok) {
        return Err(`Couldn't start plugin: ${started.error.message}`);
    }

    const uuid = started.value;
    let details: JobsDetailResult;
    while (true) {
        details = await deps.getDetails(uuid);
        if (!details.ok) {
            return Err(`Couldn't check plugin job: ${details.error.message}`);
        }
        if (!details.value.in_progress?.length) break;
        await deps.sleep(POLL_INTERVAL_MS);
    }

    const job = details.value;
    if (job.failed?.length) {
        return Err(`Plugin failed: ${describeJobItem(job.failed[0])}`);
    }

    const form: unknown = job.completed?.[0]?.form;
    if (typeof form !== "string" || form === "") {
        return Err("The plugin didn't send back a form.");
    }
    if (!form.startsWith("<form>") || !form.endsWith("</form>")) {
        return Err("The plugin sent back a form that isn't valid.");
    }
    return Ok(form);
}
