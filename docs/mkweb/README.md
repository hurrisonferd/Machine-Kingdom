# Machine Kingdom Web — ChatOS carrier bridge candidate

Machine Kingdom by hurrisonferd (Raven): https://github.com/hurrisonferd/Machine-Kingdom

This chat-first adaptation of the public F-A distribution uses the existing approved public MemberOS projection at f78655fa9645980444c7786f2b448f10d49975a7. It changes presentation and carrier routing, not member canon; member content is CC BY-NC 4.0 https://creativecommons.org/licenses/by-nc/4.0/ and software is Apache-2.0. See the included notices.

## Usage

Select one of the 48 public members in the Nova Rail-inspired horizontal roster. Chat, Social, Create and Work are the four primary destinations. BootOS and the original deterministic authored demo, local memory, artifacts, settings and prior runtime remain available at legacy.html. The new interface deliberately does not replay canned replies as live dialogue. It is an adaptation, not an exact restoration or promotion of the preserved Nova Rail MAX v2.4 executable.

- Manual handoff: prepare and inspect a public-context packet, copy it to a carrier you already use, then paste the actual reply. The reply is labelled as user-imported. No API calls occur.
- Optional OpenRouter: authorize an unfunded account using PKCE, then explicitly submit a message to the free router. No key is stored in local storage, Git, URLs or conversation transcripts. The short-lived verifier is stored only in the tab's session storage; the session key is held only in memory. Use only an account with no billing, auto-recharge, credits or paid plugin defaults. Provider settings can override plugin request filters. Free router, no paid model fallback, zero prompt/completion/request price caps; data collection denied and ZDR requested. Provider unavailability fails closed. No paid add-ons are requested. Live model identity is displayed. No private archive or other local application memory is loaded. This does not connect to existing ChatGPT or Claude chat history. Disconnect clears the local key; provider-side revocation is available from the account page. Physical Android OAuth callback and actual inference are unverified.
- Session chat stays temporary and can be copied/exported. Opening a new tab or refreshing does not automatically restore it. Legacy IndexedDB records remain separate, unchanged.
- Android: Chrome → Add to Home screen, or Install if offered.

## Research references (public)

https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform — ChatGPT and API billing separate.

https://openrouter.ai/docs/guides/routing/routers/free-router — free model router.

https://openrouter.ai/docs/guides/overview/auth/oauth — PKCE authorization.

https://openrouter.ai/docs/guides/routing/provider-selection — data and price filters.

https://openrouter.ai/docs/guides/features/plugins — account defaults and request overrides.

https://webllm.mlc.ai/docs/user/get_started.html — local WebGPU route, not integrated; device compatibility and model download cost in bandwidth/space must be verified.


Release SHA-256: 8fe105dd75cd8ffc6b7db009f60c3993c0b91862019258be6a7469b718f098bb

## Rebuild guidance

When changing a runtime file, regenerate the content-bound service worker before deployment. The worker's first two lines are the release SHA-256 and a JSON map of URL-relative paths to SHA-256 values. Update all changed entries, including the empty path alias for index.html; include new local module dependencies, sort paths lexically, and calculate the release hash over compact JSON + newline + the unchanged worker template (everything after the first two lines). Replace both header constants, then verify each listed file's bytes against its hash. Do not cache external provider requests or add private content to the manifest.
