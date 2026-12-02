import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'OTP authentication has been removed. Use email and password login.' },
    { status: 410 }
  );
}
