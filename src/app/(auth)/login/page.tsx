import { redirect } from 'next/navigation';

export default function LegacyLoginPage() {
  redirect('/student/login');
}
