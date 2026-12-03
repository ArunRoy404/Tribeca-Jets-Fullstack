import CommonInput from "@/components/common/CommonInput";

export const PASSWORD_GUIDANCE = "Use at least 10 characters with an uppercase letter, a lowercase letter and a number.";

/** Shared by reset, link activation and My Account. Uncontrolled by default. */
export default function NewPasswordFields({ form, onChange, error, disabled = false }) {
  return <>
    <CommonInput label="New Password" name="newPassword" type="password" autoComplete="new-password"
      placeholder="Enter your password" required minLength={10} maxLength={128} disabled={disabled}
      {...(form ? { value: form?.newPassword, onChange: onChange?.("newPassword") } : {})}
      error={error?.fieldErrors?.newPassword ?? error?.fieldErrors?.password} />
    <CommonInput label="Confirm Password" name="confirmPassword" type="password" autoComplete="new-password"
      placeholder="Confirm your password" required disabled={disabled}
      {...(form ? { value: form?.confirmPassword, onChange: onChange?.("confirmPassword") } : {})}
      error={error?.fieldErrors?.confirmPassword} />
  </>;
}
