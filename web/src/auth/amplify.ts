import { Amplify } from 'aws-amplify';

import { env } from '@/env';

let configured = false;

/** Google sign-in needs the Cognito hosted domain; it is never used in dev-auth mode. */
export const oauthEnabled = env.oauthDomain.length > 0 && !env.devAuth;

/**
 * Exactly one redirect URL, matching the Cognito app client's callback URL byte for byte.
 * Amplify picks the redirect from this list once when starting the flow (on /sign-in) and again
 * when finishing it (on /); listing both the slash and no-slash variants made it choose different
 * ones, and Cognito then rejected the token exchange with a 400 redirect mismatch.
 */
const redirectUrls = [env.webUrl];

/** Idempotent. No-op in dev-auth mode. */
export function configureAmplify(): void {
  if (configured || env.devAuth) return;
  configured = true;
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: env.userPoolId,
        userPoolClientId: env.userPoolClientId,
        ...(oauthEnabled
          ? {
              loginWith: {
                oauth: {
                  domain: env.oauthDomain,
                  scopes: ['openid', 'email', 'profile'],
                  redirectSignIn: redirectUrls,
                  redirectSignOut: redirectUrls,
                  responseType: 'code' as const,
                },
              },
            }
          : {}),
      },
    },
  });
}
