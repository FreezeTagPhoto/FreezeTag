import type React from "react";
import styles from "./ErrorMessage.module.css";

type ErrorMessageVariant = "banner" | "inline";

export default function ErrorMessage({
    children,
    variant = "banner",
    className = "",
}: {
    children: React.ReactNode;
    variant?: ErrorMessageVariant;
    className?: string;
}) {
    const variantClass = variant === "banner" ? styles.banner : styles.inline;
    return (
        <p role="alert" className={`${variantClass} ${className}`.trim()}>
            {children}
        </p>
    );
}
