import { NextResponse } from "next/server";

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8"
};

export function jsonWithCors(data: unknown, init?: { status?: number }) {
  return new NextResponse(JSON.stringify(data), {
    status: init?.status ?? 200,
    headers: CORS_HEADERS
  });
}

export function optionsWithCors() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
