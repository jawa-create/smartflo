import { cache } from "react";
import { prisma } from "./prisma";

// Deduplicate layout/page reads within one render; settings stay fresh on each request.
export const getShopSettings = cache(() => prisma.shopSettings.findUnique({ where: { id: "default" } }));
