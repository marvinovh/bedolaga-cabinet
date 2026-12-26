import { safeSession } from './safeStorage';

const APP_SIGN_IN_PAGE = '/app-sign-in.html';
const RETURN_KEY = 'auth_return_url';
const ATTEMPT_KEY = 'richvpn-native-login-v1';
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/**
 * Return only to the same-origin, static native confirmation page, after a
 * successful cabinet sign-in. The page still checks the session and requires
 * explicit account confirmation before requesting the one-time app code.
 */
export function redirectPendingNativeCabinetLogin(
  replace: (path: string) => void = (path) => window.location.replace(path),
  now = Date.now(),
): boolean {
  if (safeSession.getItem(RETURN_KEY) !== APP_SIGN_IN_PAGE) return false;
  try {
    const attempt = JSON.parse(safeSession.getItem(ATTEMPT_KEY) || 'null');
    if (
      attempt?.returning !== true ||
      typeof attempt.state !== 'string' ||
      !TOKEN_FORMAT.test(attempt.state) ||
      typeof attempt.challenge !== 'string' ||
      !TOKEN_FORMAT.test(attempt.challenge) ||
      typeof attempt.expires !== 'number' ||
      !Number.isFinite(attempt.expires) ||
      attempt.expires <= now
    ) {
      return false;
    }
  } catch {
    return false;
  }

  // This is a separate HTML page, not a React Router route. A router navigation
  // would match the catch-all and send the user to the cabinet home instead.
  replace(APP_SIGN_IN_PAGE);
  return true;
}
