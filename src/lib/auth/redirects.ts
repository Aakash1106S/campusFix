import type { UserRole } from '@/types/app.types';

const STUDENT_PATHS = ['/dashboard', '/report', '/my-reports', '/issues', '/profile'];

export function getSafeAuthRedirect(role: UserRole, requestedPath: string | null): string {
  if (
    !requestedPath ||
    !requestedPath.startsWith('/') ||
    requestedPath.startsWith('//') ||
    requestedPath.includes('\\')
  ) {
    return role === 'ADMIN' ? '/admin/dashboard' : '/dashboard';
  }

  if (
    requestedPath === '/reset-password' ||
    requestedPath === '/reset-password?portal=student' ||
    requestedPath === '/reset-password?portal=admin'
  ) {
    return requestedPath;
  }

  if (requestedPath === '/admin' || requestedPath.startsWith('/admin/')) {
    return role === 'ADMIN' ? requestedPath : '/dashboard';
  }

  if (STUDENT_PATHS.some((path) => requestedPath === path || requestedPath.startsWith(`${path}/`))) {
    return requestedPath;
  }

  return role === 'ADMIN' ? '/admin/dashboard' : '/dashboard';
}
