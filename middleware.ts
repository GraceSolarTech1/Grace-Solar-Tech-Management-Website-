import { NextResponse, type NextRequest } from 'next/server';
import {
  AUTH_SESSION_COOKIE,
  verifySignedTokenEdge,
  type PasswordSessionPayload,
} from '@/lib/auth/edge-token';

const PROTECTED_PREFIXES = [
  '/home',
  '/leads',
  '/projects',
  '/payments',
  '/inventory',
  '/marketing',
  '/employees',
  '/data-backup',
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname !== '/' &&
    !isProtectedPath(pathname) &&
    pathname !== '/verify-otp'
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_SESSION_COOKIE)?.value;
  const session = await verifySignedTokenEdge<PasswordSessionPayload>(token);
  const isAuthenticated = Boolean(
    session && session.email && session.expiresAt > Date.now()
  );

  // Instant Edge root redirect & retired OTP redirect
  if (pathname === '/' || pathname === '/verify-otp') {
    return NextResponse.redirect(
      new URL(isAuthenticated ? '/home' : '/login', request.url)
    );
  }

  if (!isAuthenticated) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/home/:path*',
    '/leads/:path*',
    '/projects/:path*',
    '/payments/:path*',
    '/inventory/:path*',
    '/marketing/:path*',
    '/employees/:path*',
    '/data-backup/:path*',
    '/verify-otp',
  ],
};
