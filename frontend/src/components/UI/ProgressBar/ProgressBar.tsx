import styles from "./ProgressBar.module.css";
export type ProgressBarColor = "red" | "green" | "yellow";

const COLOR_CLASS: Record<ProgressBarColor, string> = {
    red: styles.progressBarRed,
    green: styles.progressBarGreen,
    yellow: styles.progressBarYellow,
};

export type ProgressBarProps = {
    progress: number;
    className?: string;
    color?: ProgressBarColor;
};

export default function ProgressBar(props: ProgressBarProps) {
    const colorClassName = props.color ? COLOR_CLASS[props.color] : "";
    return (
        <div>
            <label htmlFor="job-progress" className={styles.hidden}>
                Job Progress:
            </label>
            <progress
                id="job-progress"
                value={props.progress}
                className={`${styles.progressBar} ${colorClassName} ${props.className ?? ""}`}
            >
                {props.progress * 100}%
            </progress>
        </div>
    );
}
