import { NextResponse } from 'next/server';

const GONE = () =>
  NextResponse.json(
    { error: 'OTP and Google authentication are disabled. Use password login.' },
    { status: 410 }
  );

export async function GET() {
  return GONE();
}

export async function POST() {
  return GONE();
}
