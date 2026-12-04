import { AuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { OAuthConfig } from 'next-auth/providers/oauth';
import axios from 'axios';
import { environment } from '@/config/env';

// Generic OIDC provider (Keycloak, Auth0, Okta...). OIDC users have no per-user HawkBit
// credentials, so the HawkBit service account is carried in the JWT as `hawkbitAuth`.
const oidcEnabled =
  !!environment.oidcIssuerUrl &&
  !!environment.oidcClientId &&
  !!environment.oidcClientSecret &&
  !!environment.hawkbitServiceUsername &&
  !!environment.hawkbitServicePassword;

function createOidcProvider(): OAuthConfig<Record<string, unknown>> {
  return {
    id: 'oidc',
    name: process.env.OIDC_PROVIDER_NAME ?? 'OIDC',
    type: 'oauth',
    wellKnown: `${environment.oidcIssuerUrl}/.well-known/openid-configuration`,
    authorization: { params: { scope: 'openid email profile' } },
    idToken: true,
    checks: ['pkce', 'state'],
    clientId: environment.oidcClientId,
    clientSecret: environment.oidcClientSecret,
    profile(profile) {
      return {
        id: profile.sub as string,
        name: (profile.name ?? profile.preferred_username ?? profile.sub) as string,
        email: (profile.email ?? '') as string,
        tenant: '',
        username: (profile.preferred_username ?? profile.sub) as string,
        hawkbitAuth: Buffer.from(`${environment.hawkbitServiceUsername}:${environment.hawkbitServicePassword}`).toString('base64'),
      };
    },
  };
}

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        try {
          const response = await axios.get(`${environment.hawkbitApiUrl}/rest/v1/userinfo`, {
            headers: {
              Authorization: `Basic ${Buffer.from(`${credentials?.username}:${credentials?.password}`).toString('base64')}`,
              Accept: 'application/json, application/hal+json',
              'X-Requested-With': 'XMLHttpRequest',
            },
          });

          if (!response.data) {
            return null;
          }

          return {
            id: response.data.tenant + response.data.username,
            tenant: response.data.tenant,
            username: response.data.username,
            hawkbitAuth: Buffer.from(`${credentials?.username}:${credentials?.password}`).toString('base64'),
          };
        } catch (error) {
          console.error('Authentication failed');
          return null;
        }
      },
    }),
    ...(oidcEnabled ? [createOidcProvider()] : []),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 3600, // 1 hour
    updateAge: 300, // 5 minutes
  },
  jwt: {
    maxAge: 3600, // 1 hour
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.tenant = user.tenant;
        token.username = user.username;
        token.hawkbitAuth = user.hawkbitAuth;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.tenant = token.tenant;
        session.user.username = token.username;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  secret: process.env.NEXTAUTH_SECRET,
};
