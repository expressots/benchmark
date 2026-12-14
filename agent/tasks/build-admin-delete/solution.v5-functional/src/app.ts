import { createApp } from "expressots-v5-functional";
import { deps } from "./deps";
import { createUser, health, listUsers, removeUser } from "./users/user.routes";

export const app = createApp({
    prefix: "/api",
    deps,
    routes: [listUsers, createUser, removeUser, health],
});
