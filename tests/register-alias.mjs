import { register } from "node:module"

register(new URL("./alias-resolve.mjs", import.meta.url), import.meta.url)
