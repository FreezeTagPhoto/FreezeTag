"use client";
import { useContext, useEffect, useState } from "react";
import styles from "./page.module.css";
import ErrorMessage from "@/components/UI/ErrorMessage/ErrorMessage";
import UserLister, { User } from "@/api/users/userlister";
import { UserContext } from "@/components/Auth/AuthGate";
import CreateUser from "@/components/ManageUsers/CreateUser/CreateUser";
import {
    CakeSlice,
    SquarePen,
    Trash,
    UserPlus,
    BookCheck,
    BookLock,
    BookMinus,
} from "lucide-react";
import DeleteUser from "@/components/ManageUsers/DeleteUser/DeleteUser";
import ModifyPerms from "@/components/ManageUsers/ModifyPerms/ModifyPerms";
import { formatLongDate, formatShortDate } from "@/common/dateformat";
import { UserHasPerm } from "@/api/permissions/permshelpers";
import UserVisibilitySetter from "@/api/users/uservisibilitysetter";

export default function Home() {
    const [users, setUsers] = useState<User[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [userDigits, setUserDigits] = useState<number>(0);

    const [creatingUser, setCreatingUser] = useState<boolean>(false);
    const [modifyingPerms, setModifyingPerms] = useState<number>(-1);
    const [deletingUser, setDeletingUser] = useState<number>(-1);
    const [username, setUsername] = useState<string>("");
    const [togglingVisibility, setTogglingVisibility] = useState<number>(-1);

    const currentUser = useContext(UserContext);
    const isCurrent = (id: number) => id === currentUser?.user_id;

    useEffect(() => {
        (async () => {
            const result = await UserLister();
            if (result.ok) {
                setUsers(result.value);
                setUserDigits(
                    Math.max(...result.value.map((user) => user.id)).toString()
                        .length,
                );
            } else {
                setError(`Couldn't load accounts: ${result.error.message}`);
            }
        })();
    }, [creatingUser, modifyingPerms, deletingUser, togglingVisibility]);

    return (
        <main className={styles.main}>
            <h1 className={styles.h1}>Account Management</h1>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <div className={styles.user_container}>
                {users.map((user) => (
                    <div
                        key={user.id}
                        className={`${styles.account_row} ${isCurrent(user.id) ? styles.account_row_current : ""}`}
                    >
                        <p className={`${styles.account_item} `}>
                            {user.id.toString().padStart(userDigits, "0")}
                        </p>
                        <div
                            className={`${styles.account_item} ${styles.username}`}
                            title={user.username}
                        >
                            <p className={styles.username_preview}>
                                {user.username}
                            </p>
                        </div>
                        <p
                            className={`${styles.account_item} ${styles.date}`}
                            title={formatLongDate(user.created_at)}
                        >
                            <CakeSlice className={styles.icon} />
                            {formatShortDate(user.created_at)}
                        </p>
                        <button
                            type="button"
                            className={`${styles.account_item} ${styles.account_item_button}`}
                            disabled={
                                !UserHasPerm(currentUser, "read:permissions")
                            }
                            onClick={() => {
                                setModifyingPerms(user.id);
                                setUsername(user.username);
                            }}
                        >
                            <SquarePen className={styles.icon} />
                            <p className={styles.account_item_label}>Perms</p>
                        </button>

                        {/* visibility toggle */}

                        <button
                            type="button"
                            className={`${styles.account_item} ${styles.account_item_button}`}
                            disabled={
                                !UserHasPerm(currentUser, "write:user") ||
                                isCurrent(user.id)
                            }
                            onClick={async () => {
                                setTogglingVisibility(user.id);
                                const nextMode =
                                    ((user.visibility_mode ?? 1) + 1) % 3;
                                const result = await UserVisibilitySetter(
                                    user.id,
                                    nextMode,
                                );
                                if (result.ok) {
                                    setUsers((prev) =>
                                        prev.map((u) =>
                                            u.id === user.id
                                                ? {
                                                      ...u,
                                                      visibility_mode: nextMode,
                                                  }
                                                : u,
                                        ),
                                    );
                                    setError(null);
                                } else {
                                    setError(
                                        `Couldn't change visibility for ${user.username}: ${result.error.message}`,
                                    );
                                }
                                setTogglingVisibility(-1);
                            }}
                        >
                            {user.visibility_mode === 0 ? (
                                <BookLock className={styles.icon} />
                            ) : user.visibility_mode === 1 ? (
                                <BookMinus className={styles.icon} />
                            ) : (
                                <BookCheck className={styles.icon} />
                            )}
                            <p
                                className={`${styles.account_item_label} ${styles.visibility_label}`}
                            >
                                {user.visibility_mode === 0
                                    ? "Whitelisted"
                                    : user.visibility_mode === 1
                                      ? "Blacklisted"
                                      : "All"}
                            </p>
                        </button>
                        <button
                            type="button"
                            className={`${styles.account_item} ${styles.account_item_button} ${styles.account_item_delete}`}
                            disabled={
                                !UserHasPerm(currentUser, "write:user") ||
                                isCurrent(user.id)
                            }
                            onClick={() => {
                                setDeletingUser(user.id);
                                setUsername(user.username);
                            }}
                        >
                            <Trash className={styles.icon} />
                            <p className={styles.account_item_label}>Delete</p>
                        </button>
                    </div>
                ))}
            </div>
            <button
                type="button"
                className={styles.create_user}
                disabled={!UserHasPerm(currentUser, "write:user")}
                onClick={() => setCreatingUser(true)}
            >
                <UserPlus
                    className={styles.create_user_icon}
                    aria-hidden={true}
                ></UserPlus>
                Create User
            </button>
            {creatingUser && (
                <CreateUser onClose={() => setCreatingUser(false)} />
            )}
            {deletingUser !== -1 && (
                <DeleteUser
                    onClose={() => {
                        setDeletingUser(-1);
                        setUsername("");
                    }}
                    userId={deletingUser}
                    username={username}
                />
            )}
            {modifyingPerms !== -1 && (
                <ModifyPerms
                    onClose={() => setModifyingPerms(-1)}
                    userId={modifyingPerms}
                    username={username}
                />
            )}
        </main>
    );
}
