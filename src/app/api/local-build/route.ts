import { NextRequest } from "next/server";
import { handleLocalBuild } from "@/server/local-build/http";
export const GET = (request: NextRequest) => handleLocalBuild(request, []);
export const POST = (request: NextRequest) => handleLocalBuild(request, []);
