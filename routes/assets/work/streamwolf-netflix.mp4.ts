import { defineHandler } from "void";
import media from "../../../media-worker.js";
export const GET = defineHandler((c) => media.fetch(c.req.raw, c.env));
