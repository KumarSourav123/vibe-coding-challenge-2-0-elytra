import AuthCard, { AuthFooterLink } from "@/frontend/features/auth/components/AuthCard";
import RegisterForm from "@/frontend/features/auth/components/RegisterForm";

export const metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Get started"
      description="Coaches and scouts sign up with the access code the academy gave them. Players get their login from their coach."
      footer={<AuthFooterLink prompt="Already have an account?" href="/login" label="Sign in" />}
    >
      <RegisterForm />
    </AuthCard>
  );
}
