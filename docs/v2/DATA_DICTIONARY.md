# Database data dictionary

Generated from the populated PostgreSQL upgrade rehearsal using [catalog.sql](architecture/catalog.sql). It covers the public application schema, internal application schema and Supabase Auth tables installed in this fixture. Provider-owned schema changes follow Supabase upgrades. The rights column lists direct authenticated column privileges; RLS and the applicable RPC still determine which rows and operations are available. Blank grants mean no direct authenticated column access. No record values were exported.

## auth.audit_log_entries

Auth: Audit trail for user actions.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| instance_id | Instance id | uuid | Yes |  |  |
| id | Row identifier | uuid | No |  |  |
| payload | Payload | json | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| ip_address | Ip address | character varying(64) | No | ''::character varying |  |

Constraints and relationships

- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX audit_log_entries_pkey ON auth.audit_log_entries USING btree (id)`
- `CREATE INDEX audit_logs_instance_id_idx ON auth.audit_log_entries USING btree (instance_id)`

## auth.custom_oauth_providers

Supabase Auth provider storage for custom oauth providers.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() |  |
| provider_type | Provider type | text | No |  |  |
| identifier | Identifier | text | No |  |  |
| name | Name | text | No |  |  |
| client_id | Client id | text | No |  |  |
| client_secret | Client secret | text | No |  |  |
| acceptable_client_ids | Acceptable client ids | text[] | No | '{}'::text[] |  |
| scopes | Scopes | text[] | No | '{}'::text[] |  |
| pkce_enabled | Pkce enabled | boolean | No | true |  |
| attribute_mapping | Attribute mapping | jsonb | No | '{}'::jsonb |  |
| authorization_params | Authorization params | jsonb | No | '{}'::jsonb |  |
| enabled | Enabled | boolean | No | true |  |
| email_optional | Email optional | boolean | No | false |  |
| issuer | Issuer | text | Yes |  |  |
| discovery_url | Discovery url | text | Yes |  |  |
| skip_nonce_check | Skip nonce check | boolean | No | false |  |
| cached_discovery | Cached discovery | jsonb | Yes |  |  |
| discovery_cached_at | Discovery cached at | timestamp with time zone | Yes |  |  |
| authorization_url | Authorization url | text | Yes |  |  |
| token_url | Token url | text | Yes |  |  |
| userinfo_url | Userinfo url | text | Yes |  |  |
| jwks_uri | Jwks uri | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | No | now() |  |
| updated_at | Updated at | timestamp with time zone | No | now() |  |
| custom_claims_allowlist | Custom claims allowlist | text[] | No | '{}'::text[] |  |

Constraints and relationships

- `CHECK (((authorization_url IS NULL) OR (authorization_url ~~ 'https://%'::text)))`
- `CHECK (((authorization_url IS NULL) OR (char_length(authorization_url) <= 2048)))`
- `CHECK (((char_length(client_id) >= 1) AND (char_length(client_id) <= 512)))`
- `CHECK (((discovery_url IS NULL) OR (char_length(discovery_url) <= 2048)))`
- `CHECK ((identifier ~ '^[a-z0-9][a-z0-9:-]{0,48}[a-z0-9]$'::text))`
- `UNIQUE (identifier)`
- `CHECK (((issuer IS NULL) OR ((char_length(issuer) >= 1) AND (char_length(issuer) <= 2048))))`
- `CHECK (((jwks_uri IS NULL) OR (jwks_uri ~~ 'https://%'::text)))`
- `CHECK (((jwks_uri IS NULL) OR (char_length(jwks_uri) <= 2048)))`
- `CHECK (((char_length(name) >= 1) AND (char_length(name) <= 100)))`
- `CHECK (((provider_type <> 'oauth2'::text) OR ((authorization_url IS NOT NULL) AND (token_url IS NOT NULL) AND (userinfo_url IS NOT NULL))))`
- `CHECK (((provider_type <> 'oidc'::text) OR (discovery_url IS NULL) OR (discovery_url ~~ 'https://%'::text)))`
- `CHECK (((provider_type <> 'oidc'::text) OR (issuer IS NULL) OR (issuer ~~ 'https://%'::text)))`
- `CHECK (((provider_type <> 'oidc'::text) OR (issuer IS NOT NULL)))`
- `PRIMARY KEY (id)`
- `CHECK ((provider_type = ANY (ARRAY['oauth2'::text, 'oidc'::text])))`
- `CHECK (((token_url IS NULL) OR (token_url ~~ 'https://%'::text)))`
- `CHECK (((token_url IS NULL) OR (char_length(token_url) <= 2048)))`
- `CHECK (((userinfo_url IS NULL) OR (userinfo_url ~~ 'https://%'::text)))`
- `CHECK (((userinfo_url IS NULL) OR (char_length(userinfo_url) <= 2048)))`

Indexes

- `CREATE INDEX custom_oauth_providers_created_at_idx ON auth.custom_oauth_providers USING btree (created_at)`
- `CREATE INDEX custom_oauth_providers_enabled_idx ON auth.custom_oauth_providers USING btree (enabled)`
- `CREATE INDEX custom_oauth_providers_identifier_idx ON auth.custom_oauth_providers USING btree (identifier)`
- `CREATE UNIQUE INDEX custom_oauth_providers_identifier_key ON auth.custom_oauth_providers USING btree (identifier)`
- `CREATE UNIQUE INDEX custom_oauth_providers_pkey ON auth.custom_oauth_providers USING btree (id)`
- `CREATE INDEX custom_oauth_providers_provider_type_idx ON auth.custom_oauth_providers USING btree (provider_type)`

## auth.flow_state

Stores metadata for all OAuth/SSO login flows

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| user_id | User id | uuid | Yes |  |  |
| auth_code | Auth code | text | Yes |  |  |
| code_challenge_method | Code challenge method | auth.code_challenge_method | Yes |  |  |
| code_challenge | Code challenge | text | Yes |  |  |
| provider_type | Provider type | text | No |  |  |
| provider_access_token | Provider access token | text | Yes |  |  |
| provider_refresh_token | Provider refresh token | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| authentication_method | Authentication method | text | No |  |  |
| auth_code_issued_at | Auth code issued at | timestamp with time zone | Yes |  |  |
| invite_token | Invite token | text | Yes |  |  |
| referrer | Referrer | text | Yes |  |  |
| oauth_client_state_id | Oauth client state id | uuid | Yes |  |  |
| linking_target_id | Linking target id | uuid | Yes |  |  |
| email_optional | Email optional | boolean | No | false |  |

Constraints and relationships

- `PRIMARY KEY (id)`

Indexes

- `CREATE INDEX flow_state_created_at_idx ON auth.flow_state USING btree (created_at DESC)`
- `CREATE UNIQUE INDEX flow_state_pkey ON auth.flow_state USING btree (id)`
- `CREATE INDEX idx_auth_code ON auth.flow_state USING btree (auth_code)`
- `CREATE INDEX idx_user_id_auth_method ON auth.flow_state USING btree (user_id, authentication_method)`

## auth.identities

Auth: Stores identities associated to a user.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| provider_id | Provider id | text | No |  |  |
| user_id | User id | uuid | No |  |  |
| identity_data | Identity data | jsonb | No |  |  |
| provider | Provider | text | No |  |  |
| last_sign_in_at | Last sign in at | timestamp with time zone | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| email | Auth: Email is a generated column that references the optional email property in the identity_data | text | Yes | Generated lower((identity_data ->> 'email'::text)) |  |
| id | Row identifier | uuid | No | gen_random_uuid() |  |

Constraints and relationships

- `PRIMARY KEY (id)`
- `UNIQUE (provider_id, provider)`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX identities_email_idx ON auth.identities USING btree (email text_pattern_ops)`
- `CREATE UNIQUE INDEX identities_pkey ON auth.identities USING btree (id)`
- `CREATE UNIQUE INDEX identities_provider_id_provider_unique ON auth.identities USING btree (provider_id, provider)`
- `CREATE INDEX identities_user_id_idx ON auth.identities USING btree (user_id)`

## auth.instances

Auth: Manages users across multiple sites.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| uuid | Uuid | uuid | Yes |  |  |
| raw_base_config | Raw base config | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |

Constraints and relationships

- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX instances_pkey ON auth.instances USING btree (id)`

## auth.mfa_amr_claims

auth: stores authenticator method reference claims for multi factor authentication

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| session_id | Session id | uuid | No |  |  |
| created_at | Created at | timestamp with time zone | No |  |  |
| updated_at | Updated at | timestamp with time zone | No |  |  |
| authentication_method | Authentication method | text | No |  |  |
| id | Row identifier | uuid | No |  |  |

Constraints and relationships

- `PRIMARY KEY (id)`
- `UNIQUE (session_id, authentication_method)`
- `FOREIGN KEY (session_id) REFERENCES auth.sessions(id) ON DELETE CASCADE`

Indexes

- `CREATE UNIQUE INDEX amr_id_pk ON auth.mfa_amr_claims USING btree (id)`
- `CREATE UNIQUE INDEX mfa_amr_claims_session_id_authentication_method_pkey ON auth.mfa_amr_claims USING btree (session_id, authentication_method)`

## auth.mfa_challenges

auth: stores metadata about challenge requests made

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| factor_id | Factor id | uuid | No |  |  |
| created_at | Created at | timestamp with time zone | No |  |  |
| verified_at | Verified at | timestamp with time zone | Yes |  |  |
| ip_address | Ip address | inet | No |  |  |
| otp_code | Otp code | text | Yes |  |  |
| web_authn_session_data | Web authn session data | jsonb | Yes |  |  |

Constraints and relationships

- `FOREIGN KEY (factor_id) REFERENCES auth.mfa_factors(id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`

Indexes

- `CREATE INDEX mfa_challenge_created_at_idx ON auth.mfa_challenges USING btree (created_at DESC)`
- `CREATE UNIQUE INDEX mfa_challenges_pkey ON auth.mfa_challenges USING btree (id)`

## auth.mfa_factors

auth: stores metadata about factors

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| user_id | User id | uuid | No |  |  |
| friendly_name | Friendly name | text | Yes |  |  |
| factor_type | Factor type | auth.factor_type | No |  |  |
| status | Status | auth.factor_status | No |  |  |
| created_at | Created at | timestamp with time zone | No |  |  |
| updated_at | Updated at | timestamp with time zone | No |  |  |
| secret | Secret | text | Yes |  |  |
| phone | Phone | text | Yes |  |  |
| last_challenged_at | Last challenged at | timestamp with time zone | Yes |  |  |
| web_authn_credential | Web authn credential | jsonb | Yes |  |  |
| web_authn_aaguid | Web authn aaguid | uuid | Yes |  |  |
| last_webauthn_challenge_data | Stores the latest WebAuthn challenge data including attestation/assertion for customer verification | jsonb | Yes |  |  |

Constraints and relationships

- `UNIQUE (last_challenged_at)`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX factor_id_created_at_idx ON auth.mfa_factors USING btree (user_id, created_at)`
- `CREATE UNIQUE INDEX mfa_factors_last_challenged_at_key ON auth.mfa_factors USING btree (last_challenged_at)`
- `CREATE UNIQUE INDEX mfa_factors_pkey ON auth.mfa_factors USING btree (id)`
- `CREATE UNIQUE INDEX mfa_factors_user_friendly_name_unique ON auth.mfa_factors USING btree (friendly_name, user_id) WHERE (TRIM(BOTH FROM friendly_name) <> ''::text)`
- `CREATE INDEX mfa_factors_user_id_idx ON auth.mfa_factors USING btree (user_id)`
- `CREATE UNIQUE INDEX unique_phone_factor_per_user ON auth.mfa_factors USING btree (user_id, phone)`

## auth.oauth_authorizations

Supabase Auth provider storage for oauth authorizations.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| authorization_id | Authorization id | text | No |  |  |
| client_id | Client id | uuid | No |  |  |
| user_id | User id | uuid | Yes |  |  |
| redirect_uri | Redirect uri | text | No |  |  |
| scope | Scope | text | No |  |  |
| state | State | text | Yes |  |  |
| resource | Resource | text | Yes |  |  |
| code_challenge | Code challenge | text | Yes |  |  |
| code_challenge_method | Code challenge method | auth.code_challenge_method | Yes |  |  |
| response_type | Response type | auth.oauth_response_type | No | 'code'::auth.oauth_response_type |  |
| status | Status | auth.oauth_authorization_status | No | 'pending'::auth.oauth_authorization_status |  |
| authorization_code | Authorization code | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | No | now() |  |
| expires_at | Expires at | timestamp with time zone | No | (now() + '00:03:00'::interval) |  |
| approved_at | Approved at | timestamp with time zone | Yes |  |  |
| nonce | Nonce | text | Yes |  |  |

Constraints and relationships

- `UNIQUE (authorization_code)`
- `CHECK ((char_length(authorization_code) <= 255))`
- `UNIQUE (authorization_id)`
- `FOREIGN KEY (client_id) REFERENCES auth.oauth_clients(id) ON DELETE CASCADE`
- `CHECK ((char_length(code_challenge) <= 128))`
- `CHECK ((expires_at > created_at))`
- `CHECK ((char_length(nonce) <= 255))`
- `PRIMARY KEY (id)`
- `CHECK ((char_length(redirect_uri) <= 2048))`
- `CHECK ((char_length(resource) <= 2048))`
- `CHECK ((char_length(scope) <= 4096))`
- `CHECK ((char_length(state) <= 4096))`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX oauth_auth_pending_exp_idx ON auth.oauth_authorizations USING btree (expires_at) WHERE (status = 'pending'::auth.oauth_authorization_status)`
- `CREATE UNIQUE INDEX oauth_authorizations_authorization_code_key ON auth.oauth_authorizations USING btree (authorization_code)`
- `CREATE UNIQUE INDEX oauth_authorizations_authorization_id_key ON auth.oauth_authorizations USING btree (authorization_id)`
- `CREATE UNIQUE INDEX oauth_authorizations_pkey ON auth.oauth_authorizations USING btree (id)`

## auth.oauth_client_states

Stores OAuth states for third-party provider authentication flows where Supabase acts as the OAuth client.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| provider_type | Provider type | text | No |  |  |
| code_verifier | Code verifier | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | No |  |  |

Constraints and relationships

- `PRIMARY KEY (id)`

Indexes

- `CREATE INDEX idx_oauth_client_states_created_at ON auth.oauth_client_states USING btree (created_at)`
- `CREATE UNIQUE INDEX oauth_client_states_pkey ON auth.oauth_client_states USING btree (id)`

## auth.oauth_clients

Supabase Auth provider storage for oauth clients.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| client_secret_hash | Client secret hash | text | Yes |  |  |
| registration_type | Registration type | auth.oauth_registration_type | No |  |  |
| redirect_uris | Redirect uris | text | No |  |  |
| grant_types | Grant types | text | No |  |  |
| client_name | Client name | text | Yes |  |  |
| client_uri | Client uri | text | Yes |  |  |
| logo_uri | Logo uri | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | No | now() |  |
| updated_at | Updated at | timestamp with time zone | No | now() |  |
| deleted_at | Deleted at | timestamp with time zone | Yes |  |  |
| client_type | Client type | auth.oauth_client_type | No | 'confidential'::auth.oauth_client_type |  |
| token_endpoint_auth_method | Token endpoint auth method | text | No |  |  |

Constraints and relationships

- `CHECK ((char_length(client_name) <= 1024))`
- `CHECK ((char_length(client_uri) <= 2048))`
- `CHECK ((char_length(logo_uri) <= 2048))`
- `PRIMARY KEY (id)`
- `CHECK ((token_endpoint_auth_method = ANY (ARRAY['client_secret_basic'::text, 'client_secret_post'::text, 'none'::text])))`

Indexes

- `CREATE INDEX oauth_clients_deleted_at_idx ON auth.oauth_clients USING btree (deleted_at)`
- `CREATE UNIQUE INDEX oauth_clients_pkey ON auth.oauth_clients USING btree (id)`

## auth.oauth_consents

Supabase Auth provider storage for oauth consents.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| user_id | User id | uuid | No |  |  |
| client_id | Client id | uuid | No |  |  |
| scopes | Scopes | text | No |  |  |
| granted_at | Granted at | timestamp with time zone | No | now() |  |
| revoked_at | Explicit revocation timestamp | timestamp with time zone | Yes |  |  |

Constraints and relationships

- `FOREIGN KEY (client_id) REFERENCES auth.oauth_clients(id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`
- `CHECK (((revoked_at IS NULL) OR (revoked_at >= granted_at)))`
- `CHECK ((char_length(scopes) <= 2048))`
- `CHECK ((char_length(TRIM(BOTH FROM scopes)) > 0))`
- `UNIQUE (user_id, client_id)`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX oauth_consents_active_client_idx ON auth.oauth_consents USING btree (client_id) WHERE (revoked_at IS NULL)`
- `CREATE INDEX oauth_consents_active_user_client_idx ON auth.oauth_consents USING btree (user_id, client_id) WHERE (revoked_at IS NULL)`
- `CREATE UNIQUE INDEX oauth_consents_pkey ON auth.oauth_consents USING btree (id)`
- `CREATE UNIQUE INDEX oauth_consents_user_client_unique ON auth.oauth_consents USING btree (user_id, client_id)`
- `CREATE INDEX oauth_consents_user_order_idx ON auth.oauth_consents USING btree (user_id, granted_at DESC)`

## auth.one_time_tokens

Supabase Auth provider storage for one time tokens.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| user_id | User id | uuid | No |  |  |
| token_type | Token type | auth.one_time_token_type | No |  |  |
| token_hash | Token hash | text | No |  |  |
| relates_to | Relates to | text | No |  |  |
| created_at | Created at | timestamp without time zone | No | now() |  |
| updated_at | Updated at | timestamp without time zone | No | now() |  |

Constraints and relationships

- `PRIMARY KEY (id)`
- `CHECK ((char_length(token_hash) > 0))`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE UNIQUE INDEX one_time_tokens_pkey ON auth.one_time_tokens USING btree (id)`
- `CREATE INDEX one_time_tokens_relates_to_hash_idx ON auth.one_time_tokens USING hash (relates_to)`
- `CREATE INDEX one_time_tokens_token_hash_hash_idx ON auth.one_time_tokens USING hash (token_hash)`
- `CREATE UNIQUE INDEX one_time_tokens_user_id_token_type_key ON auth.one_time_tokens USING btree (user_id, token_type)`

## auth.refresh_tokens

Auth: Store of tokens used to refresh JWT tokens once they expire.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| instance_id | Instance id | uuid | Yes |  |  |
| id | Row identifier | bigint | No | nextval('auth.refresh_tokens_id_seq'::regclass) |  |
| token | Token | character varying(255) | Yes |  |  |
| user_id | User id | character varying(255) | Yes |  |  |
| revoked | Revoked | boolean | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| parent | Parent | character varying(255) | Yes |  |  |
| session_id | Session id | uuid | Yes |  |  |

Constraints and relationships

- `PRIMARY KEY (id)`
- `FOREIGN KEY (session_id) REFERENCES auth.sessions(id) ON DELETE CASCADE`
- `UNIQUE (token)`

Indexes

- `CREATE INDEX refresh_tokens_instance_id_idx ON auth.refresh_tokens USING btree (instance_id)`
- `CREATE INDEX refresh_tokens_instance_id_user_id_idx ON auth.refresh_tokens USING btree (instance_id, user_id)`
- `CREATE INDEX refresh_tokens_parent_idx ON auth.refresh_tokens USING btree (parent)`
- `CREATE UNIQUE INDEX refresh_tokens_pkey ON auth.refresh_tokens USING btree (id)`
- `CREATE INDEX refresh_tokens_session_id_revoked_idx ON auth.refresh_tokens USING btree (session_id, revoked)`
- `CREATE UNIQUE INDEX refresh_tokens_token_unique ON auth.refresh_tokens USING btree (token)`
- `CREATE INDEX refresh_tokens_updated_at_idx ON auth.refresh_tokens USING btree (updated_at DESC)`

## auth.saml_providers

Auth: Manages SAML Identity Provider connections.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| sso_provider_id | Sso provider id | uuid | No |  |  |
| entity_id | Entity id | text | No |  |  |
| metadata_xml | Metadata xml | text | No |  |  |
| metadata_url | Metadata url | text | Yes |  |  |
| attribute_mapping | Attribute mapping | jsonb | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| name_id_format | Name id format | text | Yes |  |  |

Constraints and relationships

- `CHECK ((char_length(entity_id) > 0))`
- `CHECK (((metadata_url = NULL::text) OR (char_length(metadata_url) > 0)))`
- `CHECK ((char_length(metadata_xml) > 0))`
- `UNIQUE (entity_id)`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (sso_provider_id) REFERENCES auth.sso_providers(id) ON DELETE CASCADE`

Indexes

- `CREATE UNIQUE INDEX saml_providers_entity_id_key ON auth.saml_providers USING btree (entity_id)`
- `CREATE UNIQUE INDEX saml_providers_pkey ON auth.saml_providers USING btree (id)`
- `CREATE INDEX saml_providers_sso_provider_id_idx ON auth.saml_providers USING btree (sso_provider_id)`

## auth.saml_relay_states

Auth: Contains SAML Relay State information for each Service Provider initiated login.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| sso_provider_id | Sso provider id | uuid | No |  |  |
| request_id | Request id | text | No |  |  |
| for_email | For email | text | Yes |  |  |
| redirect_to | Redirect to | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| flow_state_id | Flow state id | uuid | Yes |  |  |

Constraints and relationships

- `CHECK ((char_length(request_id) > 0))`
- `FOREIGN KEY (flow_state_id) REFERENCES auth.flow_state(id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (sso_provider_id) REFERENCES auth.sso_providers(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX saml_relay_states_created_at_idx ON auth.saml_relay_states USING btree (created_at DESC)`
- `CREATE INDEX saml_relay_states_for_email_idx ON auth.saml_relay_states USING btree (for_email)`
- `CREATE UNIQUE INDEX saml_relay_states_pkey ON auth.saml_relay_states USING btree (id)`
- `CREATE INDEX saml_relay_states_sso_provider_id_idx ON auth.saml_relay_states USING btree (sso_provider_id)`

## auth.schema_migrations

Auth: Manages updates to the auth system.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| version | Optimistic concurrency or history version | character varying(255) | No |  |  |

Constraints and relationships

- `PRIMARY KEY (version)`

Indexes

- `CREATE UNIQUE INDEX schema_migrations_pkey ON auth.schema_migrations USING btree (version)`

## auth.sessions

Auth: Stores session data associated to a user.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| user_id | User id | uuid | No |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| factor_id | Factor id | uuid | Yes |  |  |
| aal | Aal | auth.aal_level | Yes |  |  |
| not_after | Auth: Not after is a nullable column that contains a timestamp after which the session should be regarded as expired. | timestamp with time zone | Yes |  |  |
| refreshed_at | Refreshed at | timestamp without time zone | Yes |  |  |
| user_agent | User agent | text | Yes |  |  |
| ip | Ip | inet | Yes |  |  |
| tag | Tag | text | Yes |  |  |
| oauth_client_id | Oauth client id | uuid | Yes |  |  |
| refresh_token_hmac_key | Holds a HMAC-SHA256 key used to sign refresh tokens for this session. | text | Yes |  |  |
| refresh_token_counter | Holds the ID (counter) of the last issued refresh token. | bigint | Yes |  |  |
| scopes | Scopes | text | Yes |  |  |

Constraints and relationships

- `FOREIGN KEY (oauth_client_id) REFERENCES auth.oauth_clients(id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`
- `CHECK ((char_length(scopes) <= 4096))`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX sessions_not_after_idx ON auth.sessions USING btree (not_after DESC)`
- `CREATE INDEX sessions_oauth_client_id_idx ON auth.sessions USING btree (oauth_client_id)`
- `CREATE UNIQUE INDEX sessions_pkey ON auth.sessions USING btree (id)`
- `CREATE INDEX sessions_user_id_idx ON auth.sessions USING btree (user_id)`
- `CREATE INDEX user_id_created_at_idx ON auth.sessions USING btree (user_id, created_at)`

## auth.sso_domains

Auth: Manages SSO email address domain mapping to an SSO Identity Provider.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| sso_provider_id | Sso provider id | uuid | No |  |  |
| domain | Domain | text | No |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |

Constraints and relationships

- `CHECK ((char_length(domain) > 0))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (sso_provider_id) REFERENCES auth.sso_providers(id) ON DELETE CASCADE`

Indexes

- `CREATE UNIQUE INDEX sso_domains_domain_idx ON auth.sso_domains USING btree (lower(domain))`
- `CREATE UNIQUE INDEX sso_domains_pkey ON auth.sso_domains USING btree (id)`
- `CREATE INDEX sso_domains_sso_provider_id_idx ON auth.sso_domains USING btree (sso_provider_id)`

## auth.sso_providers

Auth: Manages SSO identity provider information; see saml_providers for SAML.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| resource_id | Auth: Uniquely identifies a SSO provider according to a user-chosen resource ID (case insensitive), useful in infrastructure as code. | text | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| disabled | Disabled | boolean | Yes |  |  |

Constraints and relationships

- `CHECK (((resource_id = NULL::text) OR (char_length(resource_id) > 0)))`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX sso_providers_pkey ON auth.sso_providers USING btree (id)`
- `CREATE UNIQUE INDEX sso_providers_resource_id_idx ON auth.sso_providers USING btree (lower(resource_id))`
- `CREATE INDEX sso_providers_resource_id_pattern_idx ON auth.sso_providers USING btree (resource_id text_pattern_ops)`

## auth.users

Auth: Stores user login data within a secure schema.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| instance_id | Instance id | uuid | Yes |  |  |
| id | Row identifier | uuid | No |  |  |
| aud | Aud | character varying(255) | Yes |  |  |
| role | Primary profile role | character varying(255) | Yes |  |  |
| email | Email | character varying(255) | Yes |  |  |
| encrypted_password | Encrypted password | character varying(255) | Yes |  |  |
| email_confirmed_at | Email confirmed at | timestamp with time zone | Yes |  |  |
| invited_at | Invited at | timestamp with time zone | Yes |  |  |
| confirmation_token | Confirmation token | character varying(255) | Yes |  |  |
| confirmation_sent_at | Confirmation sent at | timestamp with time zone | Yes |  |  |
| recovery_token | Recovery token | character varying(255) | Yes |  |  |
| recovery_sent_at | Recovery sent at | timestamp with time zone | Yes |  |  |
| email_change_token_new | Email change token new | character varying(255) | Yes |  |  |
| email_change | Email change | character varying(255) | Yes |  |  |
| email_change_sent_at | Email change sent at | timestamp with time zone | Yes |  |  |
| last_sign_in_at | Last sign in at | timestamp with time zone | Yes |  |  |
| raw_app_meta_data | Raw app meta data | jsonb | Yes |  |  |
| raw_user_meta_data | Raw user meta data | jsonb | Yes |  |  |
| is_super_admin | Is super admin | boolean | Yes |  |  |
| created_at | Created at | timestamp with time zone | Yes |  |  |
| updated_at | Updated at | timestamp with time zone | Yes |  |  |
| phone | Phone | text | Yes | NULL::character varying |  |
| phone_confirmed_at | Phone confirmed at | timestamp with time zone | Yes |  |  |
| phone_change | Phone change | text | Yes | ''::character varying |  |
| phone_change_token | Phone change token | character varying(255) | Yes | ''::character varying |  |
| phone_change_sent_at | Phone change sent at | timestamp with time zone | Yes |  |  |
| confirmed_at | Confirmed at | timestamp with time zone | Yes | Generated LEAST(email_confirmed_at, phone_confirmed_at) |  |
| email_change_token_current | Email change token current | character varying(255) | Yes | ''::character varying |  |
| email_change_confirm_status | Email change confirm status | smallint | Yes | 0 |  |
| banned_until | Banned until | timestamp with time zone | Yes |  |  |
| reauthentication_token | Reauthentication token | character varying(255) | Yes | ''::character varying |  |
| reauthentication_sent_at | Reauthentication sent at | timestamp with time zone | Yes |  |  |
| is_sso_user | Auth: Set this column to true when the account comes from SSO. These accounts can have duplicate emails. | boolean | No | false |  |
| deleted_at | Deleted at | timestamp with time zone | Yes |  |  |
| is_anonymous | Is anonymous | boolean | No | false |  |

Constraints and relationships

- `CHECK (((email_change_confirm_status >= 0) AND (email_change_confirm_status <= 2)))`
- `UNIQUE (phone)`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX confirmation_token_idx ON auth.users USING btree (confirmation_token) WHERE ((confirmation_token)::text !~ '^[0-9 ]*$'::text)`
- `CREATE UNIQUE INDEX email_change_token_current_idx ON auth.users USING btree (email_change_token_current) WHERE ((email_change_token_current)::text !~ '^[0-9 ]*$'::text)`
- `CREATE UNIQUE INDEX email_change_token_new_idx ON auth.users USING btree (email_change_token_new) WHERE ((email_change_token_new)::text !~ '^[0-9 ]*$'::text)`
- `CREATE UNIQUE INDEX reauthentication_token_idx ON auth.users USING btree (reauthentication_token) WHERE ((reauthentication_token)::text !~ '^[0-9 ]*$'::text)`
- `CREATE UNIQUE INDEX recovery_token_idx ON auth.users USING btree (recovery_token) WHERE ((recovery_token)::text !~ '^[0-9 ]*$'::text)`
- `CREATE UNIQUE INDEX users_email_partial_key ON auth.users USING btree (email) WHERE (is_sso_user = false)`
- `CREATE INDEX users_instance_id_email_idx ON auth.users USING btree (instance_id, lower((email)::text))`
- `CREATE INDEX users_instance_id_idx ON auth.users USING btree (instance_id)`
- `CREATE INDEX users_is_anonymous_idx ON auth.users USING btree (is_anonymous)`
- `CREATE UNIQUE INDEX users_phone_key ON auth.users USING btree (phone)`
- `CREATE UNIQUE INDEX users_pkey ON auth.users USING btree (id)`

## auth.webauthn_challenges

Supabase Auth provider storage for webauthn challenges.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() |  |
| user_id | User id | uuid | Yes |  |  |
| challenge_type | Challenge type | text | No |  |  |
| session_data | Session data | jsonb | No |  |  |
| created_at | Created at | timestamp with time zone | No | now() |  |
| expires_at | Expires at | timestamp with time zone | No |  |  |

Constraints and relationships

- `CHECK ((challenge_type = ANY (ARRAY['signup'::text, 'registration'::text, 'authentication'::text])))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE INDEX webauthn_challenges_expires_at_idx ON auth.webauthn_challenges USING btree (expires_at)`
- `CREATE UNIQUE INDEX webauthn_challenges_pkey ON auth.webauthn_challenges USING btree (id)`
- `CREATE INDEX webauthn_challenges_user_id_idx ON auth.webauthn_challenges USING btree (user_id)`

## auth.webauthn_credentials

Supabase Auth provider storage for webauthn credentials.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() |  |
| user_id | User id | uuid | No |  |  |
| credential_id | Credential id | bytea | No |  |  |
| public_key | Public key | bytea | No |  |  |
| attestation_type | Attestation type | text | No | ''::text |  |
| aaguid | Aaguid | uuid | Yes |  |  |
| sign_count | Sign count | bigint | No | 0 |  |
| transports | Transports | jsonb | No | '[]'::jsonb |  |
| backup_eligible | Backup eligible | boolean | No | false |  |
| backed_up | Backed up | boolean | No | false |  |
| friendly_name | Friendly name | text | No | ''::text |  |
| created_at | Created at | timestamp with time zone | No | now() |  |
| updated_at | Updated at | timestamp with time zone | No | now() |  |
| last_used_at | Last used at | timestamp with time zone | Yes |  |  |

Constraints and relationships

- `PRIMARY KEY (id)`
- `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`

Indexes

- `CREATE UNIQUE INDEX webauthn_credentials_credential_id_key ON auth.webauthn_credentials USING btree (credential_id)`
- `CREATE UNIQUE INDEX webauthn_credentials_pkey ON auth.webauthn_credentials USING btree (id)`
- `CREATE INDEX webauthn_credentials_user_id_idx ON auth.webauthn_credentials USING btree (user_id)`

## internal.denied_sessions

Revocation ledger for invalidated Auth sessions.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  |  |
| person | Associated profile identity | uuid | No |  |  |
| revoked_at | Explicit revocation timestamp | timestamp with time zone | No | now() |  |

Constraints and relationships

- `FOREIGN KEY (person) REFERENCES profiles(id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX denied_sessions_pkey ON internal.denied_sessions USING btree (id)`

## internal.widget_access

Hash of independently revocable, expiring agenda pairing credential.

Row-level security disabled; schema and grants control direct access.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| person | Associated profile identity | uuid | No |  |  |
| fingerprint | Hash used for token lookup | bytea | No |  |  |
| expires | Expires | timestamp with time zone | No |  |  |

Constraints and relationships

- `UNIQUE (fingerprint)`
- `FOREIGN KEY (person) REFERENCES profiles(id) ON DELETE CASCADE`
- `PRIMARY KEY (person)`

Indexes

- `CREATE UNIQUE INDEX widget_access_fingerprint_key ON internal.widget_access USING btree (fingerprint)`
- `CREATE UNIQUE INDEX widget_access_pkey ON internal.widget_access USING btree (person)`

## public.admin_records

Versioned generic administrative document with an independent owner/reviewer workflow.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read |
| org | Owning organization | uuid | No |  | read |
| category | Category | uuid | No |  | read |
| creator | Original creating profile | uuid | No | auth.uid() | read |
| reviewer | Reviewer | uuid | Yes |  | read |
| requires_review | Whether publishing requires an independent reviewer | boolean | No |  | read |
| title | Title | text | No |  | read |
| body | Body | text | No | ''::text | read |
| state | State | text | No | 'Draft'::text | read |
| version | Optimistic concurrency or history version | integer | No | 1 | read |
| updated_at | Updated at | timestamp with time zone | No | now() | read |

Constraints and relationships

- `CHECK ((length(body) <= 16000))`
- `CHECK ((creator IS DISTINCT FROM reviewer))`
- `CHECK ((requires_review = (reviewer IS NOT NULL)))`
- `FOREIGN KEY (org, category) REFERENCES record_categories(org, id)`
- `FOREIGN KEY (org, creator) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `UNIQUE (org, id)`
- `FOREIGN KEY (org, reviewer) REFERENCES profiles(org, id)`
- `PRIMARY KEY (id)`
- `CHECK ((state = ANY (ARRAY['Draft'::text, 'Review'::text, 'Published'::text, 'Archived'::text])))`
- `CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 180)))`

Indexes

- `CREATE INDEX admin_record_page ON public.admin_records USING btree (org, updated_at DESC, id)`
- `CREATE UNIQUE INDEX admin_records_org_id_key ON public.admin_records USING btree (org, id)`
- `CREATE UNIQUE INDEX admin_records_pkey ON public.admin_records USING btree (id)`

Row policies

- record_read (SELECT) (((creator = (internal.me()).id) AND internal.right_at('records.write'::text, org)) OR ((reviewer = (internal.me()).id) AND (state <> 'Draft'::text) AND internal.right_at('records.review'::text, org)))

## public.admin_records_history

Creator-restricted business revisions for admin_records.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| parent_id | Identifier of the versioned parent | uuid | No |  | read |
| version | Optimistic concurrency or history version | integer | No |  | read |
| actor | Profile responsible for the recorded action when known | uuid | Yes |  | read |
| observed_at | Time the revision was recorded | timestamp with time zone | No | now() | read |
| snapshot | Allowlisted historical business fields | jsonb | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, parent_id) REFERENCES admin_records(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (parent_id, version)`

Indexes

- `CREATE UNIQUE INDEX admin_records_history_pkey ON public.admin_records_history USING btree (parent_id, version)`

Row policies

- creator_history (SELECT) (EXISTS ( SELECT    FROM admin_records p   WHERE ((p.id = admin_records_history.parent_id) AND (p.creator = (internal.me()).id))))

## public.app_permissions

Capability vocabulary consumed by the central decision function.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| code | Catalog key | text | No |  | read |

Constraints and relationships

- `PRIMARY KEY (code)`

Indexes

- `CREATE UNIQUE INDEX app_permissions_pkey ON public.app_permissions USING btree (code)`

Row policies

- permissions_read (SELECT) ((internal.me()).id IS NOT NULL)

## public.app_role_permissions

Capabilities granted by each role.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| role_code | Role catalog identifier | text | No |  | read |
| permission | Capability catalog key | text | No |  | read |

Constraints and relationships

- `FOREIGN KEY (permission) REFERENCES app_permissions(code)`
- `PRIMARY KEY (role_code, permission)`
- `FOREIGN KEY (role_code) REFERENCES app_roles(code)`

Indexes

- `CREATE UNIQUE INDEX app_role_permissions_pkey ON public.app_role_permissions USING btree (role_code, permission)`

Row policies

- mappings_read (SELECT) ((internal.me()).id IS NOT NULL)

## public.app_roles

Catalog of primary compatibility roles and separately assignable roles.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| code | Catalog key | text | No |  | read |
| label | Label | text | No |  | read |
| branch_required | Branch required | boolean | No |  | read |
| assignable | Whether the role can be granted through scoped assignment management | boolean | No | true | read |

Constraints and relationships

- `PRIMARY KEY (code)`

Indexes

- `CREATE UNIQUE INDEX app_roles_pkey ON public.app_roles USING btree (code)`

Row policies

- roles_read (SELECT) ((internal.me()).id IS NOT NULL)

## public.audit_logs

Append-only application accountability metadata, including changed fields.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | bigint | No | Identity sequence | read |
| org | Owning organization | uuid | No |  | read |
| actor | Profile responsible for the recorded action when known | uuid | Yes |  | read |
| action | Action | text | No |  | read |
| entity | Entity | text | No |  | read |
| record_id | Record id | text | Yes |  | read |
| occurred | Occurred | timestamp with time zone | No | now() | read |
| changed_fields | Names of business fields modified | text[] | No | '{}'::text[] | read |

Constraints and relationships

- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)`

Row policies

- audit_read (SELECT) internal.right_at('audit.view'::text, org)

## public.branch_membership_history

Observed branch tenure. Backfill time is the first observation, not an inferred historical appointment date.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | bigint | No | Identity sequence | read |
| org | Owning organization | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |
| branch | Owning or assigned branch | uuid | No |  | read |
| observed_from | Earliest recorded observation | timestamp with time zone | No | now() | read |
| ended_at | Ended at | timestamp with time zone | Yes |  | read |

Constraints and relationships

- `FOREIGN KEY (org, branch) REFERENCES branches(org, id)`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX branch_membership_history_pkey ON public.branch_membership_history USING btree (id)`
- `CREATE UNIQUE INDEX membership_current ON public.branch_membership_history USING btree (org, person, branch) WHERE (ended_at IS NULL)`

Row policies

- membership_history_read (SELECT) (internal.admin(org) OR ((internal.me()).id = person))

## public.branches

Department within one tenant. Inactivation preserves historical references.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read, insert |
| org | Owning organization | uuid | No |  | read, insert |
| name | Name | text | No |  | read, insert |
| short_name | Short name | text | Yes |  | read, insert |
| description | Description | text | No | ''::text | read, insert |
| color | Color | text | No |  | read, insert |
| active | Active | boolean | No | true | read, insert |
| manager | Manager | uuid | Yes |  | read, insert |
| version | Optimistic concurrency or history version | integer | No | 1 | read, insert |

Constraints and relationships

- `FOREIGN KEY (org, manager) REFERENCES profiles(org, id)`
- `CHECK ((color ~ '^#[0-9A-Fa-f]{6}$'::text))`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `UNIQUE (org, id)`
- `UNIQUE (org, name)`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX branches_org_id_key ON public.branches USING btree (org, id)`
- `CREATE UNIQUE INDEX branches_org_name_key ON public.branches USING btree (org, name)`
- `CREATE UNIQUE INDEX branches_pkey ON public.branches USING btree (id)`

Row policies

- branch_edit (UPDATE) internal.legacy_right_at('branch.manage'::text, org)
- branch_new (INSERT)  WITH CHECK internal.legacy_right_at('branch.manage'::text, org)
- branch_read (SELECT) (org = (internal.me()).org)

## public.event_audience_branches

Explicit event-to-branch visibility membership.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| event_id | Related event identifier | uuid | No |  | read |
| branch | Owning or assigned branch | uuid | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, branch) REFERENCES branches(org, id)`
- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (event_id, branch)`

Indexes

- `CREATE UNIQUE INDEX event_audience_branches_pkey ON public.event_audience_branches USING btree (event_id, branch)`

Row policies

- visible_parent (SELECT) (EXISTS ( SELECT    FROM events e   WHERE (e.id = event_audience_branches.event_id)))

## public.event_audience_users

Explicit event-to-recipient visibility membership.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| event_id | Related event identifier | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (event_id, person)`

Indexes

- `CREATE UNIQUE INDEX event_audience_users_pkey ON public.event_audience_users USING btree (event_id, person)`

Row policies

- visible_parent (SELECT) (EXISTS ( SELECT    FROM events e   WHERE (e.id = event_audience_users.event_id)))

## public.event_lifecycle

Independent current publication, scheduling and completion values, synchronized with the legacy status.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| event_id | Related event identifier | uuid | No |  | read |
| publication | Publication | text | No |  | read |
| scheduling | Scheduling | text | No |  | read |
| completion | Completion | text | No |  | read |

Constraints and relationships

- `CHECK (((publication <> 'Draft'::text) OR (completion = ANY (ARRAY['Unspecified'::text, 'Not started'::text]))))`
- `CHECK (((scheduling <> 'Cancelled'::text) OR (completion <> ALL (ARRAY['In progress'::text, 'Completed'::text]))))`
- `CHECK ((completion = ANY (ARRAY['Unspecified'::text, 'Not started'::text, 'In progress'::text, 'Completed'::text, 'Not completed'::text])))`
- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (event_id)`
- `CHECK ((publication = ANY (ARRAY['Draft'::text, 'Published'::text])))`
- `CHECK ((scheduling = ANY (ARRAY['Unspecified'::text, 'Tentative'::text, 'Confirmed'::text, 'Postponed'::text, 'Cancelled'::text])))`

Indexes

- `CREATE UNIQUE INDEX event_lifecycle_pkey ON public.event_lifecycle USING btree (event_id)`

Row policies

- lifecycle_read (SELECT) (EXISTS ( SELECT    FROM events e   WHERE (e.id = event_lifecycle.event_id)))

## public.event_participants

Attendance association. Carries no viewing or editing grant.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| event_id | Related event identifier | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (event_id, person)`

Indexes

- `CREATE UNIQUE INDEX event_participants_pkey ON public.event_participants USING btree (event_id, person)`

Row policies

- visible_parent (SELECT) (EXISTS ( SELECT    FROM events e   WHERE (e.id = event_participants.event_id)))

## public.event_responsibilities

Delegated responsible owner. Without a row the creator holds responsibility.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| event_id | Related event identifier | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (event_id)`

Indexes

- `CREATE UNIQUE INDEX event_responsibilities_pkey ON public.event_responsibilities USING btree (event_id)`

Row policies

- responsibility_read (SELECT) (EXISTS ( SELECT    FROM events e   WHERE (e.id = event_responsibilities.event_id)))

## public.event_series

Bounded recurrence rule in the original civil timezone. Legacy indicates unverified rule provenance.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read, insert |
| id | Row identifier | uuid | No | gen_random_uuid() | read, insert |
| creator | Original creating profile | uuid | Yes |  | read, insert |
| zone | Zone | text | No |  | read, insert |
| frequency | Frequency | text | No |  | read, insert |
| step | Interval in frequency units | integer | No | 1 | read, insert |
| weekdays | ISO weekday selection for weekly recurrence | integer[] | No | '{}'::integer[] | read, insert |
| maximum | Upper bound on materialized occurrences | integer | Yes |  | read, insert |
| until_day | Inclusive final local date | date | Yes |  | read, insert |

Constraints and relationships

- `CHECK ((frequency = ANY (ARRAY['Legacy'::text, 'Daily'::text, 'Weekly'::text, 'Monthly'::text, 'Yearly'::text])))`
- `CHECK (((maximum >= 1) AND (maximum <= 104)))`
- `FOREIGN KEY (org, creator) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `PRIMARY KEY (org, id)`
- `CHECK (((step >= 1) AND (step <= 52)))`
- `CHECK (((cardinality(weekdays) <= 7) AND (array_position(weekdays, NULL::integer) IS NULL) AND (weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]) AND ((frequency = 'Weekly'::text) OR (cardinality(weekdays) = 0))))`

Indexes

- `CREATE UNIQUE INDEX event_series_pkey ON public.event_series USING btree (org, id)`

Row policies

- create_series (INSERT)  WITH CHECK ((org = (internal.me()).org) AND (creator = (internal.me()).id) AND ((internal.me()).role <> 'viewer'::text) AND (maximum IS NOT NULL) AND (frequency <> 'Legacy'::text) AND (zone = ( SELECT organizations.timezone    FROM organizations   WHERE (organizations.id = event_series.org))))
- series_creator (SELECT) ((org = (internal.me()).org) AND (creator = (internal.me()).id))

## public.events

One durable calendar occurrence, with scheduling, authority, privacy and version information.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read, insert |
| org | Owning organization | uuid | No |  | read, insert |
| branch | Owning or assigned branch | uuid | No |  | read, insert |
| title | Title | text | No |  | read, insert |
| description | Description | text | No | ''::text | read, insert |
| location | Location | text | No | ''::text | read, insert |
| starts | Starts | timestamp with time zone | No |  | read, insert |
| ends | Ends | timestamp with time zone | No |  | read, insert |
| all_day | All day | boolean | No | false | read, insert |
| creator | Original creating profile | uuid | No | auth.uid() | read, insert |
| modified_by | Modified by | uuid | Yes | auth.uid() | read, insert |
| updated | Last update timestamp | timestamp with time zone | No | now() | read, insert |
| version | Optimistic concurrency or history version | integer | No | 1 | read, insert |
| priority | Priority | text | No | 'Normal'::text | read, insert |
| status | Status | text | No | 'Confirmed'::text | read, insert |
| visibility | Visibility | text | No | 'Branch'::text | read, insert |
| audience | Compatibility input for selected user IDs | uuid[] | No | '{}'::uuid[] | read, insert |
| selected_branches | Compatibility input for selected branch IDs | uuid[] | No | '{}'::uuid[] | read, insert |
| reminders | Reminder offsets in minutes before event start | integer[] | No | '{}'::integer[] | read, insert |
| archived | Archived | boolean | No | false | read, insert |
| series_id | Tenant-scoped series identifier | uuid | Yes |  | read, insert |
| offline_allowed | Offline allowed | boolean | No | false | read, insert |
| participants | Compatibility input for attendance IDs | uuid[] | No | '{}'::uuid[] | read, insert |
| publication_state | Projection of legacy event status for compatibility | text | Yes | Generated  CASE     WHEN (status = 'Draft'::text) THEN 'Draft'::text     ELSE 'Published'::text END | read, insert |
| scheduling_state | Projection of legacy event status for compatibility | text | Yes | Generated  CASE status     WHEN 'Forecast'::text THEN 'Tentative'::text     WHEN 'Postponed'::text THEN 'Postponed'::text     WHEN 'Cancelled'::text THEN 'Cancelled'::text     WHEN 'Confirmed'::text THEN 'Confirmed'::text     ELSE 'Unspecified'::text END | read, insert |
| completion_state | Projection of legacy event status for compatibility | text | Yes | Generated  CASE status     WHEN 'Completed'::text THEN 'Completed'::text     WHEN 'In Progress'::text THEN 'In progress'::text     ELSE 'Unspecified'::text END | read, insert |

Constraints and relationships

- `CHECK ((isfinite(starts) AND isfinite(ends))) NOT VALID`
- `CHECK ((ends > starts))`
- `FOREIGN KEY (org, branch) REFERENCES branches(org, id)`
- `FOREIGN KEY (org, creator) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `UNIQUE (org, id)`
- `PRIMARY KEY (id)`
- `CHECK ((priority = ANY (ARRAY['Normal'::text, 'Important'::text, 'Urgent'::text])))`
- `CHECK ((status = ANY (ARRAY['Draft'::text, 'Forecast'::text, 'Confirmed'::text, 'In Progress'::text, 'Completed'::text, 'Postponed'::text, 'Cancelled'::text])))`
- `CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 180)))`
- `CHECK ((visibility = ANY (ARRAY['Organization'::text, 'Branch'::text, 'Selected users'::text, 'Selected branches'::text, 'Private'::text])))`

Indexes

- `CREATE UNIQUE INDEX events_org_id_key ON public.events USING btree (org, id)`
- `CREATE UNIQUE INDEX events_pkey ON public.events USING btree (id)`
- `CREATE INDEX events_range ON public.events USING btree (org, starts, ends)`

Row policies

- event_edit (UPDATE) internal.editable(events.*) WITH CHECK internal.editable(events.*)
- event_new (INSERT)  WITH CHECK ((creator = auth.uid()) AND (org = (internal.me()).org) AND (EXISTS ( SELECT    FROM branches b   WHERE ((b.id = events.branch) AND b.active))) AND (((visibility = 'Private'::text) AND ((internal.me()).role <> 'viewer'::text)) OR internal.right_at('event.create'::text, org, branch)))
- event_read (SELECT) internal.visible(events.*, ( SELECT internal.me() AS me))

## public.events_history

Creator-restricted business revisions for events.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| parent_id | Identifier of the versioned parent | uuid | No |  | read |
| version | Optimistic concurrency or history version | integer | No |  | read |
| actor | Profile responsible for the recorded action when known | uuid | Yes |  | read |
| observed_at | Time the revision was recorded | timestamp with time zone | No | now() | read |
| snapshot | Allowlisted historical business fields | jsonb | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, parent_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (parent_id, version)`

Indexes

- `CREATE UNIQUE INDEX events_history_pkey ON public.events_history USING btree (parent_id, version)`

Row policies

- creator_history (SELECT) (EXISTS ( SELECT    FROM events p   WHERE ((p.id = events_history.parent_id) AND (p.creator = (internal.me()).id))))

## public.membership_permissions

Normalized compatibility grants attached to the primary organizational membership.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |
| permission | Capability catalog key | text | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, person) REFERENCES organization_memberships(org, person) ON DELETE CASCADE`
- `FOREIGN KEY (permission) REFERENCES app_permissions(code)`
- `PRIMARY KEY (org, person, permission)`

Indexes

- `CREATE UNIQUE INDEX membership_permissions_pkey ON public.membership_permissions USING btree (org, person, permission)`

Row policies

- permission_review (SELECT) ((person = (internal.me()).id) OR internal.admin(org))

## public.memberships

Current branch affiliation within a tenant. Changes maintain observed membership periods.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| branch | Owning or assigned branch | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, branch) REFERENCES branches(org, id)`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (branch, person)`

Indexes

- `CREATE UNIQUE INDEX memberships_pkey ON public.memberships USING btree (branch, person)`

Row policies

- memberships_read (SELECT) (org = (internal.me()).org)

## public.notifications

Persistent notification jobs, leases, provider progress and recipient read/acknowledgement state.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read |
| org | Owning organization | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |
| event_id | Related event identifier | uuid | Yes |  | read |
| task_id | Task id | uuid | Yes |  | read |
| kind | Kind | text | No |  | read |
| due | Due | timestamp with time zone | No |  | read |
| dedup | Uniqueness key for reminder scheduling | text | No |  | read |
| state | State | text | No | 'Queued'::text | read |
| attempts | Attempts | integer | No | 0 | read |
| available | Next eligible worker claim time | timestamp with time zone | No |  | read |
| lease | Identifier for the current worker claim | uuid | Yes |  | read |
| read_at | Read at | timestamp with time zone | Yes |  | read |
| acknowledged_at | Acknowledged at | timestamp with time zone | Yes |  | read |

Constraints and relationships

- `UNIQUE (dedup)`
- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org, task_id) REFERENCES tasks(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`

Indexes

- `CREATE INDEX notification_due ON public.notifications USING btree (available) WHERE (state = ANY (ARRAY['Queued'::text, 'Dispatch attempted'::text]))`
- `CREATE UNIQUE INDEX notifications_dedup_key ON public.notifications USING btree (dedup)`
- `CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)`

Row policies

- inbox (SELECT) ((org = (internal.me()).org) AND ((person = auth.uid()) OR internal.admin(org)) AND ((event_id IS NULL) OR (EXISTS ( SELECT    FROM events   WHERE (events.id = notifications.event_id)))) AND ((task_id IS NULL) OR (EXISTS ( SELECT    FROM tasks   WHERE (tasks.id = notifications.task_id)))) AND ((due <= now()) OR internal.admin(org)) AND (state <> 'Superseded'::text))

## public.organization_memberships

Primary organizational affiliation, status, designation and baseline role.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |
| base_role | Primary compatibility role | text | No |  | read |
| active | Active | boolean | No |  | read |
| designation | Organizational position, carrying no application authority | text | Yes |  | read |
| observed_from | Earliest recorded observation | timestamp with time zone | No | now() | read |

Constraints and relationships

- `FOREIGN KEY (base_role) REFERENCES app_roles(code)`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (org, person)`

Indexes

- `CREATE UNIQUE INDEX organization_memberships_pkey ON public.organization_memberships USING btree (org, person)`

Row policies

- organization_roster (SELECT) (org = (internal.me()).org)

## public.organizations

Tenant identity, lifecycle, timezone, branding, privacy, MFA and retention configuration.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read |
| name | Name | text | No |  | read |
| timezone | Timezone | text | No | 'Asia/Dhaka'::text | read |
| color | Color | text | No | '#174e3b'::text | read |
| logo | Logo | text | Yes |  | read |
| default_reminders | Default reminders | integer[] | No | '{15}'::integer[] | read |
| retention_days | Retention days | integer | No | 180 | read |
| offline_minutes | Offline minutes | integer | No | 0 | read |
| cancelled_days | Cancelled days | integer | No | 365 | read |
| task_days | Task days | integer | No | 365 | read |
| audit_days | Audit days | integer | No | 730 | read |
| device_days | Device days | integer | No | 180 | read |
| active | Active | boolean | No | true | read |
| created_at | Created at | timestamp with time zone | No | now() | read |
| default_visibility | Default visibility | text | No | 'Branch'::text | read |
| privileged_mfa_required | Privileged mfa required | boolean | No | false | read |
| version | Optimistic concurrency or history version | integer | No | 1 | read |

Constraints and relationships

- `CHECK ((audit_days >= 30))`
- `CHECK ((cancelled_days >= 7))`
- `CHECK ((color ~ '^#[0-9A-Fa-f]{6}$'::text))`
- `CHECK ((default_visibility = ANY (ARRAY['Branch'::text, 'Organization'::text, 'Private'::text])))`
- `CHECK ((device_days >= 7))`
- `CHECK (((offline_minutes >= 0) AND (offline_minutes <= 1440)))`
- `PRIMARY KEY (id)`
- `CHECK ((retention_days >= 7))`
- `CHECK ((task_days >= 7))`

Indexes

- `CREATE UNIQUE INDEX organizations_pkey ON public.organizations USING btree (id)`

Row policies

- org_edit (UPDATE) internal.admin(id)
- org_read (SELECT) (id = (internal.me()).org)

## public.personal_reminders

Individually scheduled reminders linked to an authorized event.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read, insert |
| org | Owning organization | uuid | No |  | read, insert |
| event_id | Related event identifier | uuid | No |  | read, insert |
| person | Associated profile identity | uuid | No | auth.uid() | read, insert |
| fire_at | Fire at | timestamp with time zone | No |  | read, insert |

Constraints and relationships

- `UNIQUE (event_id, person, fire_at)`
- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX personal_reminders_event_id_person_fire_at_key ON public.personal_reminders USING btree (event_id, person, fire_at)`
- `CREATE UNIQUE INDEX personal_reminders_pkey ON public.personal_reminders USING btree (id)`

Row policies

- personal (ALL) ((org = (internal.me()).org) AND (person = auth.uid()) AND (EXISTS ( SELECT    FROM events   WHERE (events.id = personal_reminders.event_id))))

## public.profiles

Auth-linked identity and compatible primary-membership inputs. Privileged writes project into normalized membership records.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No |  | read |
| org | Owning organization | uuid | No |  | read |
| username | Username | text | No |  | read |
| display_name | Display name | text | No |  | read |
| role | Primary profile role | text | No |  | read |
| active | Active | boolean | No | true | read |
| permissions | Permissions | text[] | No | '{}'::text[] | read |
| push_enabled | Push enabled | boolean | No | true | read, update |
| designation | Organizational position, carrying no application authority | text | Yes |  | read |
| version | Optimistic concurrency or history version | integer | No | 1 | read |

Constraints and relationships

- `CHECK ((array_position(permissions, NULL::text) IS NULL)) NOT VALID`
- `CHECK ((length(designation) <= 120))`
- `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `UNIQUE (org, id)`
- `PRIMARY KEY (id)`
- `CHECK ((role = ANY (ARRAY['super'::text, 'admin'::text, 'editor'::text, 'member'::text, 'viewer'::text])))`
- `CHECK ((username ~ '^[a-z0-9_.-]{3,48}$'::text))`
- `UNIQUE (username)`

Indexes

- `CREATE UNIQUE INDEX profiles_org_id_key ON public.profiles USING btree (org, id)`
- `CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)`
- `CREATE UNIQUE INDEX profiles_username_key ON public.profiles USING btree (username)`

Row policies

- own_preferences (UPDATE) (id = (internal.me()).id) WITH CHECK (id = (internal.me()).id)
- people_read (SELECT) (org = (internal.me()).org)

## public.push_attempts

Per-device provider attempt ledger for retries and duplicate suppression.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | bigint | No | Identity sequence |  |
| notification | Notification | uuid | Yes |  |  |
| device | Device | uuid | Yes |  |  |
| occurred | Occurred | timestamp with time zone | Yes | now() |  |
| result | Result | text | No |  |  |

Constraints and relationships

- `FOREIGN KEY (notification) REFERENCES notifications(id) ON DELETE CASCADE`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX push_attempts_pkey ON public.push_attempts USING btree (id)`

## public.push_devices

Private Web Push subscription registrations.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read, insert |
| org | Owning organization | uuid | No |  | read, insert |
| person | Associated profile identity | uuid | No | auth.uid() | read, insert |
| endpoint | Endpoint | text | No |  | read, insert |
| p256dh | Public key for subscriber payload encryption | text | No |  | read, insert |
| auth | Push subscription authentication material | text | No |  | read, insert |
| updated | Last update timestamp | timestamp with time zone | Yes | now() | read, insert |

Constraints and relationships

- `UNIQUE (endpoint)`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (id)`
- `CHECK (((p256dh ~ '^B[A-Za-z0-9_-]{86}$'::text) AND (auth ~ '^[A-Za-z0-9_-]{22}$'::text))) NOT VALID`

Indexes

- `CREATE UNIQUE INDEX push_devices_endpoint_key ON public.push_devices USING btree (endpoint)`
- `CREATE UNIQUE INDEX push_devices_pkey ON public.push_devices USING btree (id)`

Row policies

- devices (ALL) ((org = (internal.me()).org) AND (person = auth.uid())) WITH CHECK ((org = (internal.me()).org) AND (person = auth.uid()) AND (endpoint ~ '^https://([a-z0-9-]+\.)*(push\.services\.mozilla\.com\|notify\.windows\.com\|push\.apple\.com\|fcm\.googleapis\.com)/'::text) AND (length(endpoint) < 4096))

## public.record_categories

Tenant-defined generic record category and independent-review requirement.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read |
| org | Owning organization | uuid | No |  | read, insert |
| name | Name | text | No |  | read, insert |
| requires_review | Whether publishing requires an independent reviewer | boolean | No | false | read, insert |

Constraints and relationships

- `CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 100)))`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `UNIQUE (org, id)`
- `UNIQUE (org, name)`
- `PRIMARY KEY (id)`

Indexes

- `CREATE UNIQUE INDEX record_categories_org_id_key ON public.record_categories USING btree (org, id)`
- `CREATE UNIQUE INDEX record_categories_org_name_key ON public.record_categories USING btree (org, name)`
- `CREATE UNIQUE INDEX record_categories_pkey ON public.record_categories USING btree (id)`

Row policies

- category_create (INSERT)  WITH CHECK internal.admin(org)
- category_read (SELECT) (internal.right_at('records.write'::text, org) OR internal.right_at('records.review'::text, org))

## public.revisions

Content-free per-organization revision counter for invalidation.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| revision | Revision | bigint | No | 1 | read |

Constraints and relationships

- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `PRIMARY KEY (org)`

Indexes

- `CREATE UNIQUE INDEX revisions_pkey ON public.revisions USING btree (org)`

Row policies

- revisions_read (SELECT) (org = (internal.me()).org)

## public.role_assignments

Dated, revocable supplements to a person?s primary organizational role.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read |
| org | Owning organization | uuid | No |  | read |
| person | Associated profile identity | uuid | No |  | read |
| branch | Owning or assigned branch | uuid | Yes |  | read |
| role_code | Role catalog identifier | text | No |  | read |
| valid_from | Inclusive assignment start | timestamp with time zone | No | now() | read |
| valid_until | Exclusive assignment expiry, open ended when absent | timestamp with time zone | Yes |  | read |
| revoked_at | Explicit revocation timestamp | timestamp with time zone | Yes |  | read |
| assigned_by | Assigned by | uuid | No |  | read |
| created_at | Created at | timestamp with time zone | No | now() | read |

Constraints and relationships

- `CHECK (((valid_until IS NULL) OR (valid_until > valid_from)))`
- `FOREIGN KEY (org, assigned_by) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org, branch) REFERENCES branches(org, id)`
- `FOREIGN KEY (org) REFERENCES organizations(id)`
- `FOREIGN KEY (org, person) REFERENCES profiles(org, id)`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (role_code) REFERENCES app_roles(code)`

Indexes

- `CREATE INDEX assignment_subject ON public.role_assignments USING btree (org, person, role_code) WHERE (revoked_at IS NULL)`
- `CREATE UNIQUE INDEX role_assignments_pkey ON public.role_assignments USING btree (id)`

Row policies

- assignments_read (SELECT) (internal.admin(org) OR ((internal.me()).id = person))

## public.series_occurrences

Stable ordering and membership of materialized occurrences. Moving an appointment preserves its original slot.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| series_id | Tenant-scoped series identifier | uuid | No |  | read |
| event_id | Related event identifier | uuid | No |  | read |
| original_start | Immutable original occurrence slot | timestamp with time zone | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, event_id) REFERENCES events(org, id) ON DELETE CASCADE`
- `FOREIGN KEY (org, series_id) REFERENCES event_series(org, id)`
- `PRIMARY KEY (event_id)`

Indexes

- `CREATE INDEX occurrence_order ON public.series_occurrences USING btree (org, series_id, original_start, event_id)`
- `CREATE UNIQUE INDEX series_occurrences_pkey ON public.series_occurrences USING btree (event_id)`

Row policies

- occurrence_read (SELECT) (EXISTS ( SELECT    FROM events   WHERE (events.id = series_occurrences.event_id)))

## public.tasks

Deadline-driven work with creator, individual or branch assignment and optional event link.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| id | Row identifier | uuid | No | gen_random_uuid() | read, insert |
| org | Owning organization | uuid | No |  | read, insert |
| branch | Owning or assigned branch | uuid | No |  | read, insert |
| creator | Original creating profile | uuid | No | auth.uid() | read, insert |
| title | Title | text | No |  | read, insert |
| description | Description | text | No | ''::text | read, insert |
| assignee | Assignee | uuid | Yes |  | read, insert |
| event_id | Related event identifier | uuid | Yes |  | read, insert |
| starts | Starts | timestamp with time zone | Yes | now() | read, insert |
| due | Due | timestamp with time zone | No |  | read, insert |
| priority | Priority | text | No | 'Normal'::text | read, insert |
| status | Status | text | No | 'Pending'::text | read, insert |
| completed_at | Completed at | timestamp with time zone | Yes |  | read, insert |
| updated | Last update timestamp | timestamp with time zone | No | now() | read, insert |
| reminder_minutes | Reminder minutes | integer | No | 15 | read, insert |
| version | Optimistic concurrency or history version | integer | No | 1 | read, insert |
| personal | Task visible only to its creator | boolean | No | false | read, insert |

Constraints and relationships

- `CHECK (((NOT personal) OR ((assignee IS NOT NULL) AND (assignee = creator))))`
- `CHECK ((isfinite(due) AND ((starts IS NULL) OR isfinite(starts)))) NOT VALID`
- `FOREIGN KEY (org, assignee) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org, branch) REFERENCES branches(org, id)`
- `FOREIGN KEY (org, creator) REFERENCES profiles(org, id)`
- `FOREIGN KEY (org, event_id) REFERENCES events(org, id)`
- `UNIQUE (org, id)`
- `PRIMARY KEY (id)`
- `CHECK ((priority = ANY (ARRAY['Normal'::text, 'Important'::text, 'Urgent'::text])))`
- `CHECK (((reminder_minutes >= 0) AND (reminder_minutes <= 525600)))`
- `CHECK ((status = ANY (ARRAY['Pending'::text, 'In Progress'::text, 'Completed'::text, 'Cancelled'::text])))`
- `CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 180)))`

Indexes

- `CREATE INDEX tasks_due ON public.tasks USING btree (org, due)`
- `CREATE UNIQUE INDEX tasks_org_id_key ON public.tasks USING btree (org, id)`
- `CREATE UNIQUE INDEX tasks_pkey ON public.tasks USING btree (id)`

Row policies

- task_edit (UPDATE) internal.legacy_right_at('task.update'::text, org, branch)
- task_new (INSERT)  WITH CHECK ((creator = (internal.me()).id) AND (org = (internal.me()).org) AND ((personal AND (assignee = creator) AND ((internal.me()).role <> 'viewer'::text) AND (EXISTS ( SELECT    FROM branches b   WHERE ((b.id = tasks.branch) AND b.active)))) OR ((NOT personal) AND internal.right_at('task.create'::text, org, branch) AND ((assignee = creator) OR internal.right_at('task.assign'::text, org, branch)))))
- task_read (SELECT) internal.task_visible(tasks.*, ( SELECT internal.me() AS me))

## public.tasks_history

Creator-restricted business revisions for tasks.

Row-level security enabled.

| Column | Purpose | Type | Nullable | Default or expression | Authenticated |
|---|---|---|---|---|---|
| org | Owning organization | uuid | No |  | read |
| parent_id | Identifier of the versioned parent | uuid | No |  | read |
| version | Optimistic concurrency or history version | integer | No |  | read |
| actor | Profile responsible for the recorded action when known | uuid | Yes |  | read |
| observed_at | Time the revision was recorded | timestamp with time zone | No | now() | read |
| snapshot | Allowlisted historical business fields | jsonb | No |  | read |

Constraints and relationships

- `FOREIGN KEY (org, parent_id) REFERENCES tasks(org, id) ON DELETE CASCADE`
- `PRIMARY KEY (parent_id, version)`

Indexes

- `CREATE UNIQUE INDEX tasks_history_pkey ON public.tasks_history USING btree (parent_id, version)`

Row policies

- creator_history (SELECT) (EXISTS ( SELECT    FROM tasks p   WHERE ((p.id = tasks_history.parent_id) AND (p.creator = (internal.me()).id))))

