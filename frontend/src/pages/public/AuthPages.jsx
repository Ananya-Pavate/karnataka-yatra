// ==============================================================================
// Authentication Pages: Login, Unified Signup (/signup),
// Forgot Password, Reset Password, and Change Password.
// ==============================================================================
import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck, KeyRound } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { evaluatePasswordPolicy } from '../../utils/passwordPolicy';
import { validateEmailAddress } from '../../utils/emailValidator';
import PasswordChecklist from '../../components/common/PasswordChecklist';

const DISTRICTS = [
  'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar',
  'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada',
  'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar',
  'Koppal', 'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi',
  'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir',
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const emailCheck = validateEmailAddress(email);
  const showEmailError = email.length > 0 && !emailCheck.valid;
  const canLogin = emailCheck.valid && password.length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canLogin) return;
    setBusy(true);
    setError('');
    try {
      const { user, pendingApprovalNotice } = await login(emailCheck.email, password);
      if (user.role === 'admin') navigate('/dashboard/admin');
      else if (user.role === 'resort_owner') {
        navigate('/dashboard/owner', { state: { pendingApprovalNotice } });
      } else {
        navigate('/home');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-lg">
        <h1 className="font-serif text-3xl font-bold text-hampi-900">Sign In</h1>
        <p className="mt-1 text-xs text-hampi-700">Access your trips, wishlist, or resort partner portal.</p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4 text-sm">
          <div>
            <input
              type="text"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className={`w-full rounded-xl border px-3.5 py-2.5 ${
                showEmailError ? 'border-red-400 bg-red-50/30' : 'border-hampi-200'
              }`}
            />
            {showEmailError && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">{emailCheck.message}</p>
            )}
          </div>

          <div className="relative">
            <input
              type={showPwd ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-xl border border-hampi-200 px-3.5 py-2.5 pr-10"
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

          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-xs font-semibold text-ghats-700 hover:underline">
              Forgot password?
            </Link>
          </div>

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={!canLogin || busy}
            className="w-full rounded-xl bg-hampi-900 py-3 font-bold text-mysore-400 hover:bg-hampi-700 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs font-semibold text-ghats-700">
          New to One State Many Worlds?{' '}
          <Link to="/signup" className="underline hover:text-hampi-900">Create an account →</Link>
        </p>
      </div>
    </div>
  );
}

export function SignupPage({ defaultRole = 'customer' }) {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryRole = searchParams.get('role');
  const initialRole = queryRole === 'resort_owner' ? 'resort_owner' : defaultRole;

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: initialRole,
    acceptTerms: false,
    businessName: '',
    district: 'Kodagu',
    gstNumber: '',
    address: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (queryRole === 'resort_owner' || queryRole === 'customer') {
      setForm((prev) => ({ ...prev, role: queryRole }));
    }
  }, [queryRole]);

  const pwdEval = evaluatePasswordPolicy(form.password, { name: form.name, email: form.email });
  const phoneValid = /^[6-9]\d{9}$/.test(form.phone.trim());
  const emailCheck = validateEmailAddress(form.email, { rejectDisposable: true });
  const showEmailError = form.email.length > 0 && !emailCheck.valid;
  const emailValid = emailCheck.valid;
  const nameValid = form.name.trim().length >= 2;
  const passwordsMatch = form.password && form.password === form.confirmPassword;

  const canSubmit =
    nameValid &&
    emailValid &&
    phoneValid &&
    pwdEval.valid &&
    passwordsMatch &&
    form.acceptTerms &&
    (form.role !== 'resort_owner' || form.businessName.trim().length >= 2);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const data = await signup({
        ...form,
        name: form.name.trim(),
        email: emailCheck.email,
        phone: form.phone.trim(),
      });
      const signedRole = data?.user?.role || form.role;
      if (signedRole === 'admin') navigate('/dashboard/admin');
      else if (signedRole === 'resort_owner') navigate('/dashboard/owner');
      else navigate('/destinations');
    } catch (err) {
      setError(err.response?.data?.message || 'Sign up failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-lg">
        <span className="rounded-full bg-mysore-100 px-3 py-0.5 text-xs font-bold text-hampi-900">
          Join One State Many Worlds
        </span>
        <h1 className="mt-2 font-serif text-3xl font-bold text-hampi-900">Create Account</h1>
        <p className="mt-1 text-xs text-hampi-700">
          Sign up as a Traveler or Resort Owner to explore Karnataka and book stays.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5 text-sm">
          {/* Role Selector (Customer or Resort Owner ONLY) */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'customer', label: 'Traveler / Customer' },
              { id: 'resort_owner', label: 'Resort Owner' },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setForm({ ...form, role: r.id })}
                className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                  form.role === r.id
                    ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                    : 'bg-hampi-50 text-hampi-700 border-hampi-200 hover:bg-hampi-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Full Name"
            className="w-full rounded-xl border border-hampi-200 px-3.5 py-2.5"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <input
                type="text"
                inputMode="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Email Address"
                className={`w-full rounded-xl border px-3.5 py-2.5 ${
                  showEmailError ? 'border-red-400 bg-red-50/30' : 'border-hampi-200'
                }`}
              />
              {showEmailError && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{emailCheck.message}</p>
              )}
            </div>
            <input
              type="tel"
              required
              pattern="[6-9][0-9]{9}"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="10-digit Indian Mobile"
              className="rounded-xl border border-hampi-200 px-3.5 py-2.5 h-fit"
            />
          </div>

          {form.role === 'resort_owner' && (
            <div className="rounded-2xl border border-ghats-100 bg-ghats-50/50 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-ghats-900">
                Resort Partner Details (Pending Admin Approval)
              </p>
              <input
                required
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="Resort / Hospitality Business Name"
                className="w-full rounded-xl border border-hampi-200 bg-white px-3.5 py-2 text-sm"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className="rounded-xl border border-hampi-200 bg-white px-3 py-2 text-sm"
                >
                  {DISTRICTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input
                  value={form.gstNumber}
                  onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
                  placeholder="GSTIN (Optional)"
                  className="rounded-xl border border-hampi-200 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <PasswordChecklist
            password={form.password}
            confirmPassword={form.confirmPassword}
            onPasswordChange={(val) => setForm({ ...form, password: val })}
            onConfirmChange={(val) => setForm({ ...form, confirmPassword: val })}
            name={form.name}
            email={form.email}
          />

          <label className="flex items-start gap-2.5 text-xs text-hampi-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.acceptTerms}
              onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })}
              className="mt-0.5 accent-ghats-700"
            />
            <span>
              I accept the{' '}
              <Link to="/contact" className="font-bold underline text-hampi-900">
                Terms of Service & Privacy Policy
              </Link>
              .
            </span>
          </label>

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={!canSubmit || busy}
            className="w-full rounded-xl bg-hampi-900 py-3 font-bold text-mysore-400 hover:bg-hampi-700 disabled:opacity-45 disabled:cursor-not-allowed transition"
          >
            {busy ? 'Creating Account...' : 'Sign Up'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-hampi-700">
          Already have an account?{' '}
          <Link to="/login" className="font-bold underline text-hampi-900">Sign In</Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const emailCheck = validateEmailAddress(email);
  const showEmailError = email.length > 0 && !emailCheck.valid;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!emailCheck.valid) return;
    setBusy(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: emailCheck.email });
      setMsg(data.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-lg">
        <KeyRound className="h-9 w-9 text-mysore-700" />
        <h1 className="mt-3 font-serif text-3xl font-bold text-hampi-900">Forgot Password</h1>
        <p className="mt-1 text-xs text-hampi-700">
          Enter your email to receive a single-use password reset link valid for 15 minutes.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4 text-sm">
          <div>
            <input
              type="text"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email address"
              className={`w-full rounded-xl border px-3.5 py-2.5 ${
                showEmailError ? 'border-red-400 bg-red-50/30' : 'border-hampi-200'
              }`}
            />
            {showEmailError && (
              <p className="mt-1 text-[11px] font-semibold text-red-600">{emailCheck.message}</p>
            )}
          </div>
          {msg && <p className="rounded-xl bg-ghats-50 p-3 text-xs font-semibold text-ghats-900">{msg}</p>}
          <button
            type="submit"
            disabled={!emailCheck.valid || busy}
            className="w-full rounded-xl bg-hampi-900 py-3 font-bold text-mysore-400 disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {busy ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const pwdEval = evaluatePasswordPolicy(newPassword);
  const canSubmit = token.trim() && pwdEval.valid && newPassword === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/auth/reset-password', {
        token: token.trim(),
        newPassword,
        confirmPassword,
      });
      setMsg(data.message);
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'Reset failed.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-lg">
        <h1 className="font-serif text-3xl font-bold text-hampi-900">Reset Password</h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-3 text-sm">
          <input
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Reset token"
            className="w-full rounded-xl border border-hampi-200 px-3.5 py-2.5 font-mono text-xs"
          />
          <PasswordChecklist
            password={newPassword}
            confirmPassword={confirmPassword}
            onPasswordChange={setNewPassword}
            onConfirmChange={setConfirmPassword}
            passwordPlaceholder="New Password"
            confirmPlaceholder="Confirm New Password"
          />
          {msg && <p className="rounded-xl bg-ghats-50 p-2.5 text-xs font-semibold text-ghats-900">{msg}</p>}
          {error && <p className="rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-xl bg-hampi-900 py-3 font-bold text-mysore-400 disabled:opacity-45"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}

export function ChangePasswordPage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const pwdEval = evaluatePasswordPolicy(newPassword, { name: user?.name || '', email: user?.email || '' });
  const canSubmit = currentPassword && pwdEval.valid && newPassword === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      const { data } = await api.patch('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (data.token) localStorage.setItem('ky_token', data.token);
      setMsg(data.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update password.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-hampi-200 bg-white p-6 sm:p-8 shadow-lg">
        <div className="flex items-center gap-2 text-ghats-700">
          <ShieldCheck className="h-6 w-6" />
          <h1 className="font-serif text-2xl font-bold text-hampi-900">Change Password</h1>
        </div>
        <p className="mt-1 text-xs text-hampi-700">
          Updating your password will log out any other active sessions.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3 text-sm">
          <div className="relative">
            <input
              type={showCurrent ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              className="w-full rounded-xl border border-hampi-200 px-3.5 py-2.5 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((v) => !v)}
              className="absolute right-3 top-2.5 text-hampi-500"
            >
              {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <PasswordChecklist
            password={newPassword}
            confirmPassword={confirmPassword}
            onPasswordChange={setNewPassword}
            onConfirmChange={setConfirmPassword}
            name={user?.name || ''}
            email={user?.email || ''}
            passwordPlaceholder="New Password"
            confirmPlaceholder="Confirm New Password"
          />

          {msg && <p className="rounded-xl bg-ghats-50 p-2.5 text-xs font-semibold text-ghats-900">{msg}</p>}
          {error && <p className="rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-xl bg-hampi-900 py-3 font-bold text-mysore-400 disabled:opacity-45"
          >
            Save New Password
          </button>
        </form>
      </div>
    </div>
  );
}
