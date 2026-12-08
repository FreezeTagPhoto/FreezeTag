import {
    pluginImageArg,
    requestPluginForm,
    PluginFormDeps,
} from "@/common/plugins/pluginform";
import { Err, Ok } from "@/common/result";
import { JobDetails } from "@/api/jobs/jobshelpers";

const job = (over: Partial<JobDetails>): JobDetails => ({
    uuid: "job-1",
    cancelled: false,
    ...over,
});

function deps(details: JobDetails[], over: Partial<PluginFormDeps> = {}) {
    const queue = [...details];
    return {
        run: jest.fn().mockResolvedValue(Ok("job-1")),
        getDetails: jest.fn(async () => Ok(queue.shift()!)),
        sleep: jest.fn().mockResolvedValue(undefined),
        ...over,
    } satisfies PluginFormDeps;
}

describe("pluginImageArg", () => {
    it("passes every image to batch hooks and the first to single hooks", () => {
        expect(pluginImageArg("image_batch", [1, 2])).toEqual([1, 2]);
        expect(pluginImageArg("single_image", [1, 2])).toBe(1);
    });
});

describe("requestPluginForm", () => {
    it("polls until the job finishes and returns the form", async () => {
        const d = deps([
            job({ in_progress: [{}] }),
            job({ completed: [{ form: "<form><input/></form>" }] }),
        ]);
        const res = await requestPluginForm("p", "h", 3, d);
        expect(res).toEqual(Ok("<form><input/></form>"));
        expect(d.run).toHaveBeenCalledWith("p", "h", 3);
        expect(d.getDetails).toHaveBeenCalledTimes(2);
        expect(d.sleep).toHaveBeenCalledTimes(1);
    });

    it("reports when the plugin can't start", async () => {
        const d = deps([], {
            run: jest
                .fn()
                .mockResolvedValue(Err({ status: 500, message: "down" })),
        });
        expect(await requestPluginForm("p", "h", 1, d)).toEqual(
            Err("Couldn't start plugin: down"),
        );
    });

    it("reports when the job can't be checked", async () => {
        const d = deps([], {
            getDetails: jest
                .fn()
                .mockResolvedValue(Err({ status: 404, message: "gone" })),
        });
        expect(await requestPluginForm("p", "h", 1, d)).toEqual(
            Err("Couldn't check plugin job: gone"),
        );
    });

    it("reports the failure reason", async () => {
        const d = deps([job({ failed: [{ id: 4, reason: "no faces" }] })]);
        expect(await requestPluginForm("p", "h", 4, d)).toEqual(
            Err("Plugin failed: image 4: no faces"),
        );
    });

    it("reports a missing or malformed form", async () => {
        expect(
            await requestPluginForm(
                "p",
                "h",
                1,
                deps([job({ completed: [{}] })]),
            ),
        ).toEqual(Err("The plugin didn't send back a form."));
        expect(await requestPluginForm("p", "h", 1, deps([job({})]))).toEqual(
            Err("The plugin didn't send back a form."),
        );
        expect(
            await requestPluginForm(
                "p",
                "h",
                1,
                deps([job({ completed: [{ form: "<div></div>" }] })]),
            ),
        ).toEqual(Err("The plugin sent back a form that isn't valid."));
    });
});
