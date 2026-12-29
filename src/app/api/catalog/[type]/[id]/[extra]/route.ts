import { NextRequest } from "next/server";
import { handleCatalogRequest } from "@/lib/catalog";
import { optionsWithCors } from "@/lib/cors";

export async function GET(req: NextRequest, { params }: { params: { type: string; id: string; extra: string } }) {
  return handleCatalogRequest(req, params);
}

export async function OPTIONS() {
  return optionsWithCors();
}
