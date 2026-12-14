// ==============================================================================
// Reusable Password Field with Eye Toggle, Strength Meter & Live Checklist
// ==============================================================================
import { useState } from 'react';
import { Eye, EyeOff, Check, Circle } from 'lucide-react';
import { evaluatePasswordPolicy } from '../../utils/passwordPolicy';

export default function PasswordChecklist({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmChange,
  onPasswordBlur,
  onConfirmBlur,
  name = '',
  email = '',
  passwordPlaceholder = 'Password',
  confirmPlaceholder = 'Confirm Password',
  passwordError = '',
  confirmError = '',
}) {
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const { checks, strength } = evaluatePasswordPolicy(password, { name, email });
  const passwordsMatch = Boolean(password) && password === confirmPassword;

  const strengthColor =
    strength === 'Strong'
      ? 'bg-ghats-500 text-ghats-900'
      : strength === 'Medium'
      ? 'bg-mysore-400 text-hampi-900'
      : 'bg-red-500 text-red-700';

  const barWidth =
    strength === 'Strong' ? 'w-full' : strength === 'Medium' ? 'w-2/3' : password ? 'w-1/3' : 'w-0';

  const rules = [
    { ok: checks.length, label: '8 to 64 characters' },
    { ok: checks.uppercase, label: 'At least 1 uppercase letter (A–Z)' },
    { ok: checks.lowercase, label: 'At least 1 lowercase letter (a–z)' },
    { ok: checks.number, label: 'At least 1 number (0–9)' },
    { ok: checks.special, label: 'At least 1 special character (!@#$...)' },
    { ok: checks.noSpaces, label: 'No spaces allowed' },
    { ok: checks.noPersonalInfo, label: 'Does not contain your name or email prefix' },
    { ok: checks.notCommon, label: 'Not a common password' },
  ];

  return (
    <div className="space-y-3">
      {/* Password Input */}
      <div className="relative">
        <input
          type={showPwd ? 'text' : 'password'}
          name="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
          onBlur={onPasswordBlur}
          placeholder={passwordPlaceholder}
          className={`w-full rounded-xl border px-3.5 py-2.5 pr-10 text-sm ${
            passwordError ? 'border-red-400 bg-red-50/30' : 'border-hampi-200'
          }`}
        />
        <button
          type="button"
          onClick={() => setShowPwd((v) => !v)}
          aria-label={showPwd ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-2.5 text-hampi-500 hover:text-hampi-900"
        >
          {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {passwordError && (
        <p className="text-[11px] font-semibold text-red-600">{passwordError}</p>
      )}

      {/* Strength Meter */}
      {password && (
        <div>
          <div className="flex items-center justify-between text-[11px] font-bold mb-1">
            <span className="text-hampi-700">Password Strength:</span>
            <span
              className={
                strength === 'Strong'
                  ? 'text-ghats-700'
                  : strength === 'Medium'
                  ? 'text-mysore-700'
                  : 'text-red-600'
              }
            >
              {strength}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-hampi-100 overflow-hidden">
            <div className={`h-full transition-all duration-300 ${barWidth} ${strengthColor.split(' ')[0]}`} />
          </div>
        </div>
      )}

      {/* Live Rules Checklist */}
      <div className="rounded-xl bg-hampi-50 p-3 grid gap-1 text-[11px]">
        {rules.map((r) => (
          <div
            key={r.label}
            className={`flex items-center gap-1.5 ${
              r.ok ? 'text-ghats-700 font-semibold' : 'text-hampi-500'
            }`}
          >
            {r.ok ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3 w-3 shrink-0" />}
            <span>{r.label}</span>
          </div>
        ))}
      </div>

      {/* Confirm Password Input */}
      <div className="relative">
        <input
          type={showConfirm ? 'text' : 'password'}
          name="confirmPassword"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => onConfirmChange(e.target.value)}
          onBlur={onConfirmBlur}
          placeholder={confirmPlaceholder}
          className={`w-full rounded-xl border px-3.5 py-2.5 pr-10 text-sm ${
            confirmError || (confirmPassword && !passwordsMatch) ? 'border-red-400 bg-red-50/30' : 'border-hampi-200'
          }`}
        />
        <button
          type="button"
          onClick={() => setShowConfirm((v) => !v)}
          aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
          className="absolute right-3 top-2.5 text-hampi-500 hover:text-hampi-900"
        >
          {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {(confirmPassword || confirmError) && (
        <p className={`text-[11px] font-semibold ${passwordsMatch && !confirmError ? 'text-ghats-700' : 'text-red-600'}`}>
          {confirmError ? confirmError : passwordsMatch ? '✓ Passwords match' : '✗ Passwords do not match'}
        </p>
      )}
    </div>
  );
}
