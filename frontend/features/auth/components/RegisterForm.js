"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Alert from "@/frontend/components/ui/Alert";
import Button from "@/frontend/components/ui/Button";
import Input from "@/frontend/components/ui/Input";
import SegmentedControl from "@/frontend/components/ui/SegmentedControl";
import EvaluationPanel from "@/frontend/features/evaluation/components/EvaluationPanel";
import { register } from "../api/authApi";
import { useAuth } from "../context/AuthProvider";

const ROLE_OPTIONS = [
  { value: "COACH", label: "I'm a Coach" },
  { value: "SCOUT", label: "I'm a Scout" },
];

const EMPTY = { role: "COACH", accessCode: "", name: "", email: "", password: "", confirmPassword: "" };

/**
 * Coach / Scout sign-up, gated by the role's access code from the academy.
 * Players don't sign up here: a Coach creates their accounts.
 */
export default function RegisterForm() {
  const router = useRouter();
  const { applySession } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function setField(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError(null);

    if (values.password !== values.confirmPassword) {
      setFieldErrors({ confirmPassword: "Passwords do not match" });
      return;
    }

    setSubmitting(true);
    const { role, accessCode, name, email, password } = values;
    const result = await register({ role, accessCode, name, email, password });

    if (result.ok) {
      applySession(result);
      router.replace(result.homePath);
      return;
    }

    setSubmitting(false);
    setFieldErrors(result.fieldErrors);
    // Field errors (e.g. a wrong access code) show on the field; anything else as a banner.
    if (Object.keys(result.fieldErrors).length === 0) setFormError(result.message);
  }

  const field = (name, props) => ({
    name,
    value: values[name],
    onChange: (e) => setField(name, e.target.value),
    error: fieldErrors[name],
    disabled: submitting,
    ...props,
  });

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <SegmentedControl
        label="Account type"
        options={ROLE_OPTIONS}
        value={values.role}
        onChange={(role) => setField("role", role)}
        fullWidth
      />

      <p className="text-sm text-slate-500">
        {values.role === "COACH"
          ? "Coaches add players, run practice sessions and record matches."
          : "Scouts see only the players who are Ready for selection."}
      </p>

      {formError && <Alert tone="danger">{formError}</Alert>}

      <div className="space-y-2">
        <EvaluationPanel
          variant="signup"
          onUseCode={(role, code) => {
            setField("role", role);
            setField("accessCode", code);
          }}
        />
        <Input
          label="Access code"
          placeholder="Code from the academy"
          hint="The academy gives coaches and scouts their own access code."
          {...field("accessCode", { autoComplete: "off", spellCheck: false })}
        />
      </div>

      <Input label="Your full name" placeholder="e.g. Rahul Sharma" {...field("name", { autoComplete: "name" })} />
      <Input
        label="Email"
        type="email"
        placeholder="e.g. rahul@gmail.com"
        hint="Any valid email works. You'll sign in with it."
        {...field("email", { autoComplete: "email" })}
      />
      <Input
        label="Password"
        type="password"
        placeholder="Min. 8 characters"
        hint="At least 8 characters."
        {...field("password", { autoComplete: "new-password" })}
      />
      <Input label="Confirm password" type="password" placeholder="Re-enter your password" {...field("confirmPassword", { autoComplete: "new-password" })} />

      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
        {submitting ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}
