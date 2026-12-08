import { useState } from "react";
import { useRouter } from "next/navigation";
import ManualRunMenu from "@/components/Plugins/ManualRunMenu/ManualRunMenu";
import FormPanel from "@/components/Plugins/FormPanel/FormPanel";
import PluginRunner from "@/api/plugins/pluginrunner";
import { pluginImageArg, requestPluginForm } from "@/common/plugins/pluginform";

type FormState =
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "ready"; form: string; plugin: string; hook: string };

export type PluginRunFlowProps = {
    // Whether the "pick a plugin" menu is showing
    open: boolean;
    onClose: () => void;
    imageIds: number[];
};

/**
 * The whole "run a plugin on these images" flow: pick a plugin, then either
 * start it and go to the jobs page, or wait for its form and show it.
 */
export default function PluginRunFlow({
    open,
    onClose,
    imageIds,
}: PluginRunFlowProps) {
    const router = useRouter();
    const [formState, setFormState] = useState<FormState | null>(null);

    const onPluginChosen = async (
        plugin: string,
        hook: string,
        hookSignature: string,
        hookType: string,
        formReceiveHook?: string,
    ) => {
        onClose();
        const imageArg = pluginImageArg(hookSignature, imageIds);

        if (hookType !== "generate_form") {
            const res = await PluginRunner(plugin, hook, imageArg);
            if (res.ok) {
                router.replace("/jobs");
            } else {
                setFormState({
                    kind: "error",
                    message: `Couldn't start plugin: ${res.error.message}`,
                });
            }
            return;
        }

        if (!formReceiveHook) {
            setFormState({
                kind: "error",
                message: "This plugin has no hook to send the form to.",
            });
            return;
        }

        setFormState({ kind: "loading" });
        const res = await requestPluginForm(plugin, hook, imageArg);
        setFormState(
            res.ok
                ? {
                      kind: "ready",
                      form: res.value,
                      plugin,
                      hook: formReceiveHook,
                  }
                : { kind: "error", message: res.error },
        );
    };

    return (
        <>
            {open && (
                <ManualRunMenu
                    onClose={onClose}
                    onPluginChosen={onPluginChosen}
                    multipleImages={imageIds.length > 1}
                />
            )}
            {formState && (
                <FormPanel
                    onClose={() => setFormState(null)}
                    onFormSubmit={() => {
                        setFormState(null);
                        router.replace("/jobs");
                    }}
                    loading={formState.kind === "loading"}
                    error={
                        formState.kind === "error" ? formState.message : null
                    }
                    formString={
                        formState.kind === "ready" ? formState.form : ""
                    }
                    plugin={formState.kind === "ready" ? formState.plugin : ""}
                    hook={formState.kind === "ready" ? formState.hook : ""}
                />
            )}
        </>
    );
}
